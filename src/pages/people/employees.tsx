import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { employeesApi } from '@/api/endpoints/employees';
import { hrApi } from '@/api/endpoints/hr';
import { lettersApi } from '@/api/endpoints/letters';
import { oversightApi } from '@/api/endpoints/oversight';
import { uploadsApi } from '@/api/endpoints/uploads';
import { useCan, useSession } from '@/auth/store';
import type { Employee, EmployeeInput } from '@/types/employee';
import type { UploadPreview, UploadRow } from '@/types/upload';
import { download, fmt, FormDialog, Load, Page, Pager, Table, today, useAction, type Field, type Values } from '@/ui';
import { EmployeeDocumentsSection } from './documents';
import { IssueLetter, LetterTable } from './letters';
import { SalarySection } from './payroll';
import { Cards, hours, Modal, nice, opts, Tabs, useBranchOptions, useRun, useStaff, useTab } from './shared';

const PAYROLL_KEYS = ['panNumber', 'uanNumber', 'esicNumber', 'bankAccountNumber', 'bankIfsc', 'bankName'] as const;
const EXITING = ['RESIGNED', 'EXITED'];

function useDepartments() {
  const can = useCan();
  return useQuery({ queryKey: ['departments'], queryFn: () => hrApi.departments(undefined, true), enabled: can('DEPARTMENT.VIEW') });
}

function EmployeeForm({ employee, onClose }: { employee?: Employee; onClose: () => void }) {
  const can = useCan();
  const payroll = can('EMPLOYEE.VIEW_PAYROLL');
  const departments = useDepartments();
  const users = useQuery({
    queryKey: ['users-without-record'],
    enabled: !employee && can('USER.VIEW'),
    queryFn: async () => {
      const first = await hrApi.searchUsers({ activeOnly: true, size: 200 });
      const rest = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => hrApi.searchUsers({ activeOnly: true, size: 200, page: i + 1 })));
      return [first, ...rest].flatMap((p) => p.content).filter((u) => !u.employeeId);
    },
  });
  const next = useQuery({ queryKey: ['next-code'], queryFn: employeesApi.nextCode, enabled: !employee, gcTime: 0 });
  const managers = useStaff().filter((m) => m.value !== employee?.id);

  // The form keeps its first values, so wait for the suggested code.
  if (!employee && next.isPending) return <Modal title="New employee" onClose={onClose}><p className="muted">Loading…</p></Modal>;

  const initial: Values = employee
    ? { ...employee, departmentIds: employee.departments.map((d) => d.id), primaryDepartmentId: employee.departments.find((d) => d.primary)?.id }
    : { employeeCode: next.data?.code, pfApplicable: true, esiApplicable: true };

  const departmentOptions = (departments.data ?? []).map((d) => ({ value: d.id, label: d.departmentName }));
  const t = (name: string, label: string, type?: Field['type']): Field => ({ name, label, type });
  const fields: Field[] = [
    ...(employee ? [] : [{ name: 'userId', label: 'User account', type: 'select' as const, required: true, options: (users.data ?? []).map((u) => ({ value: u.id, label: `${u.fullName} (${u.mobile})` })) }]),
    { name: 'employeeCode', label: 'Employee code', required: true },
    { name: 'fullName', label: 'Full name', required: true },
    { name: 'joiningDate', label: 'Joining date', type: 'date', required: true },
    t('designation', 'Designation'),
    { name: 'gender', label: 'Gender', type: 'select', options: opts(['MALE', 'FEMALE', 'OTHER']) },
    t('dateOfBirth', 'Date of birth', 'date'),
    t('weddingAnniversaryDate', 'Wedding anniversary', 'date'),
    { name: 'maritalStatus', label: 'Marital status', type: 'select', options: opts(['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED']) },
    t('bloodGroup', 'Blood group'),
    t('personalMobile', 'Personal mobile'),
    t('officialEmail', 'Official email', 'email'),
    t('personalEmail', 'Personal email', 'email'),
    t('emergencyContactName', 'Emergency contact name'),
    t('emergencyContactNumber', 'Emergency contact number'),
    t('currentAddress', 'Current address', 'textarea'),
    t('permanentAddress', 'Permanent address', 'textarea'),
    { name: 'lifecycleStatus', label: 'Lifecycle status', type: 'select', options: opts(['ACTIVE', 'PROBATION', 'CONFIRMED', ...EXITING]) },
    { name: 'employmentType', label: 'Employment type', type: 'select', options: opts(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN']) },
    t('probationEndDate', 'Probation ends', 'date'),
    t('confirmationDate', 'Confirmed on', 'date'),
    t('exitDate', 'Exit date (needed when resigned / exited)', 'date'),
    t('exitReason', 'Exit reason'),
    { name: 'reportingManagerId', label: 'Reporting manager', type: 'select', options: managers },
    ...(departments.data
      ? [
          { name: 'departmentIds', label: 'Departments', type: 'multiselect' as const, options: departmentOptions },
          { name: 'primaryDepartmentId', label: 'Primary department', type: 'select' as const, options: departmentOptions },
        ]
      : []),
    t('pfApplicable', 'PF applicable', 'checkbox'),
    t('esiApplicable', 'ESI applicable', 'checkbox'),
    ...(payroll ? [t('panNumber', 'PAN'), t('uanNumber', 'UAN'), t('esicNumber', 'ESIC number'), t('bankAccountNumber', 'Bank account'), t('bankIfsc', 'IFSC'), t('bankName', 'Bank name')] : []),
  ];

  return (
    <FormDialog title={employee ? `Edit ${employee.fullName}` : 'New employee'} fields={fields} initial={initial}
      onSubmit={async (v) => {
        if (EXITING.includes(v.lifecycleStatus) && !v.exitDate) throw new Error('Enter the exit date.');
        const body = {
          ...v,
          userId: employee?.userId ?? v.userId,
          // Department list hidden from this account: send back what they had.
          ...(departments.data ? {} : { departmentIds: initial.departmentIds, primaryDepartmentId: initial.primaryDepartmentId }),
        } as EmployeeInput;
        if (body.departmentIds?.length) {
          if (!body.primaryDepartmentId || !body.departmentIds.includes(body.primaryDepartmentId)) body.primaryDepartmentId = body.departmentIds[0];
        } else delete body.primaryDepartmentId;
        if (!payroll) PAYROLL_KEYS.forEach((k) => delete body[k]);
        await (employee ? employeesApi.update(employee.id, body) : employeesApi.create(body));
      }}
      onClose={onClose} />
  );
}

function Transfer({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const branches = useBranchOptions();
  return (
    <FormDialog title={`Transfer ${employee.fullName}`} submitLabel="Transfer"
      initial={{ primary: employee.branches?.[0]?.id, others: employee.branches?.slice(1).map((b) => b.id) }}
      fields={[
        { name: 'primary', label: 'Primary branch', type: 'select', options: branches, required: true },
        { name: 'others', label: 'Other branches', type: 'multiselect', options: branches },
      ]}
      onSubmit={(v) => employeesApi.transfer(employee.id, [v.primary, ...(v.others as string[]).filter((id) => id !== v.primary)])}
      onClose={onClose} />
  );
}

function EmployeeLetters({ employeeId }: { employeeId: string }) {
  const can = useCan();
  const q = useQuery({ queryKey: ['letters', 'employee', employeeId], queryFn: () => lettersApi.forEmployee(employeeId) });
  const [issuing, setIssuing] = useState(false);
  return (
    <>
      {can('LETTER.ISSUE') && <div className="row"><button onClick={() => setIssuing(true)}>Issue letter</button></div>}
      <Load q={q}>{(rows) => <LetterTable rows={rows} />}</Load>
      {issuing && <IssueLetter employeeId={employeeId} onClose={() => setIssuing(false)} />}
    </>
  );
}

function Details({ e }: { e: Employee }) {
  const can = useCan();
  const session = useSession();
  const [dialog, setDialog] = useState<'' | 'edit' | 'transfer' | 'photo'>('');
  const run = useRun();
  const own = e.userId === session?.userId;
  const disabled = e.status !== 'ACTI';
  const mayToggle = !own && (disabled ? can('EMPLOYEE.UPDATE') : can('EMPLOYEE.DELETE'));
  const rows: [string, unknown][] = [
    ['Code', e.employeeCode], ['Designation', e.designation], ['Status', disabled ? 'Disabled' : 'Enabled'], ['Lifecycle', e.lifecycleStatus && nice(e.lifecycleStatus)],
    ['Employment', e.employmentType && nice(e.employmentType)], ['Joined', e.joiningDate], ['Probation ends', e.probationEndDate], ['Confirmed', e.confirmationDate],
    ['Exit date', e.exitDate], ['Exit reason', e.exitReason], ['Manager', e.reportingManagerName],
    ['Departments', e.departments.map((d) => d.departmentName).join(', ')], ['Branches', e.branches?.map((b) => b.branchName).join(', ')],
    ['Login mobile', e.loginMobile], ['Personal mobile', e.personalMobile], ['Official email', e.officialEmail], ['Personal email', e.personalEmail],
    ['Date of birth', e.dateOfBirth], ['Anniversary', e.weddingAnniversaryDate], ['Gender', e.gender && nice(e.gender)], ['Marital status', e.maritalStatus && nice(e.maritalStatus)],
    ['Blood group', e.bloodGroup], ['Emergency contact', [e.emergencyContactName, e.emergencyContactNumber].filter(Boolean).join(' ')],
    ['Current address', e.currentAddress], ['Permanent address', e.permanentAddress], ['PF applicable', e.pfApplicable], ['ESI applicable', e.esiApplicable],
    ...(can('EMPLOYEE.VIEW_PAYROLL')
      ? ([['PAN', e.panNumber], ['UAN', e.uanNumber], ['ESIC', e.esicNumber], ['Bank account', e.bankAccountNumber], ['IFSC', e.bankIfsc], ['Bank', e.bankName]] as [string, unknown][])
      : []),
    ['Missing documents', e.missingDocuments.join(', ')],
  ];
  return (
    <>
      <div className="row">
        {e.hasPhoto && e.photoUrl && <img src={e.photoUrl} alt={e.fullName} width={96} height={96} style={{ objectFit: 'cover', borderRadius: 8 }} />}
        {can('EMPLOYEE.UPDATE') && (
          <>
            <button onClick={() => setDialog('edit')}>Edit</button>
            <button onClick={() => setDialog('photo')}>{e.hasPhoto ? 'Change photo' : 'Add photo'}</button>
            {e.hasPhoto && <button className="danger" onClick={() => window.confirm('Remove the photo?') && run.mutate(() => employeesApi.deletePhoto(e.id))}>Remove photo</button>}
          </>
        )}
        {can('EMPLOYEE.VIEW') && e.hasPhoto && <button onClick={() => void download(employeesApi.idCardPath(e.id), `id-card-${e.employeeCode}.pdf`)}>ID card (PDF)</button>}
        {!own && !!e.branches && can('EMPLOYEE.UPDATE') && can('EMPLOYEE.TRANSFER') && <button onClick={() => setDialog('transfer')}>Transfer</button>}
        {mayToggle && (
          <button className={disabled ? undefined : 'danger'} onClick={() => window.confirm(`${disabled ? 'Enable' : 'Disable'} ${e.fullName}'s record?`) && run.mutate(() => employeesApi.setEnabled(e.id, disabled))}>
            {disabled ? 'Enable' : 'Disable'}
          </button>
        )}
      </div>
      <table>
        <tbody>{rows.map(([k, v]) => <tr key={k}><th>{k}</th><td>{fmt(v)}</td></tr>)}</tbody>
      </table>
      {dialog === 'edit' && <EmployeeForm employee={e} onClose={() => setDialog('')} />}
      {dialog === 'transfer' && <Transfer employee={e} onClose={() => setDialog('')} />}
      {dialog === 'photo' && (
        <FormDialog title="Employee photo" submitLabel="Upload" fields={[{ name: 'file', label: 'Photo', type: 'file', accept: 'image/*', required: true }]}
          onSubmit={(v) => employeesApi.uploadPhoto(e.id, v.file)} onClose={() => setDialog('')} />
      )}
    </>
  );
}

function EmployeeAnalyticsTab({ employeeId }: { employeeId: string }) {
  const [from, setFrom] = useState(today().slice(0, 8) + '01');
  const [to, setTo] = useState(today());
  const q = useQuery({ queryKey: ['analytics', 'employee', employeeId, from, to], queryFn: () => oversightApi.employeeAnalytics(employeeId, from, to) });
  const pct = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)}%`);
  const round = (v: number | null) => (v == null ? '—' : Math.round(v));
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <input type="date" aria-label="From" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        <input type="date" aria-label="To" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
      </div>
      <Load q={q}>{(d) => (
        <Cards items={[
          ['Attendance rate', pct(d.attendanceRate)],
          ['Present days', d.presentDays],
          ['Half days', d.halfDays],
          ['Absent days', d.absentDays],
          ['Leave days', d.onLeaveDays],
          ['Week offs', d.weeklyOffDays],
          ['Holidays', d.holidayDays],
          ['Late days', d.lateDays],
          ['Average late (min)', round(d.averageLateMinutes)],
          ['Average productive', hours(d.averageProductiveMinutes == null ? null : Math.round(d.averageProductiveMinutes))],
          ['Leave requests', d.leaveRequests],
          ['Leave days taken', d.leaveDaysTaken],
          ['Tickets raised', d.ticketsRaised],
          ['Tickets resolved', d.ticketsResolved],
        ]} />
      )}</Load>
    </>
  );
}

function EmployeeRecord({ id, onClose }: { id: string; onClose: () => void }) {
  const can = useCan();
  const q = useQuery({ queryKey: ['employee', id], queryFn: () => employeesApi.get(id) });
  const tabs = ['Details', ...(can('EMPLOYEE.DOCUMENTS') ? ['Documents'] : []), ...(can('PAYROLL.VIEW') ? ['Salary'] : []), ...(can('LETTER.VIEW') ? ['Letters'] : []), ...(can('ANALYTICS.VIEW') ? ['Analytics'] : [])];
  const [tab, setTab] = useTab(tabs);
  return (
    <Modal title={q.data?.fullName ?? 'Employee'} onClose={onClose}>
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === 'Documents' ? <EmployeeDocumentsSection employeeId={id} />
        : tab === 'Salary' ? <SalarySection employeeId={id} />
        : tab === 'Letters' ? <EmployeeLetters employeeId={id} />
        : tab === 'Analytics' ? <EmployeeAnalyticsTab employeeId={id} />
        : <Load q={q}>{(e) => <Details e={e} />}</Load>}
    </Modal>
  );
}

const rowText = (r: UploadRow) => Object.entries(r.values).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(', ');

function BulkEmployees({ onClose }: { onClose: () => void }) {
  const [preview, setPreview] = useState<UploadPreview | null>(null);
  const [page, setPage] = useState(0);
  const history = useQuery({ queryKey: ['uploads', 'EMPLOYEE', page], queryFn: () => uploadsApi.history('EMPLOYEE', page, 10) });
  const upload = useAction((f: File) => uploadsApi.upload('EMPLOYEE', f), setPreview);
  const confirm = useAction((id: string) => uploadsApi.confirm(id), (b) => {
    window.alert(`Created ${b.createdCount ?? 0}, updated ${b.updatedCount ?? 0}.`);
    setPreview(null);
  });
  const reject = useAction((id: string) => uploadsApi.reject(id), () => setPreview(null));
  const busy = upload.isPending || confirm.isPending || reject.isPending;
  const b = preview?.batch;
  return (
    <Modal title="Bulk upload employees" onClose={onClose}>
      <div className="row">
        <button onClick={() => download(uploadsApi.templatePath('EMPLOYEE'), 'employees-template.xlsx')}>Download template</button>
        <input type="file" accept=".xlsx" disabled={busy} onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload.mutate(f);
          e.target.value = '';
        }} />
        {busy && <span className="muted">Working…</span>}
      </div>
      {preview && b && (
        <>
          <p>{b.fileName}: {b.totalRows} rows, {b.validRows} valid, {b.invalidRows} with errors.</p>
          {b.failureReason && <p className="error">{b.failureReason}</p>}
          {!!preview.errorRows.length && <Table rows={preview.errorRows} columns={[{ head: 'Row', cell: (r) => r.rowNumber }, { head: 'Error', cell: (r) => r.errorMessage }]} />}
          {!!preview.sampleValidRows.length && (
            <>
              <h3>Preview of valid rows</h3>
              <Table rows={preview.sampleValidRows} columns={[
                { head: 'Row', cell: (r) => r.rowNumber },
                { head: 'Change', cell: (r) => (r.existing ? 'Update' : 'New') },
                { head: 'Values', cell: rowText },
              ]} />
            </>
          )}
          {b.canConfirm && (
            <div className="row end">
              <button disabled={busy} onClick={() => reject.mutate(b.id)}>Discard</button>
              <button className="primary" disabled={busy} onClick={() => confirm.mutate(b.id)}>Apply {b.validRows} row(s)</button>
            </div>
          )}
        </>
      )}
      <h3>Past uploads</h3>
      <Load q={history}>{(d) => (
        <>
          <Table paginate={false} rows={d.content} empty="No uploads yet." columns={[
            { head: 'File', cell: (x) => x.fileName },
            { head: 'By', cell: (x) => <>{x.uploadedByName} {fmt(x.uploadedAt)}</> },
            { head: 'State', cell: (x) => `${nice(x.uploadState)}${x.failureReason ? `: ${x.failureReason}` : ''}` },
            { head: 'Valid rows', cell: (x) => `${x.validRows}/${x.totalRows}` },
          ]} />
          <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
        </>
      )}</Load>
    </Modal>
  );
}

export function Employees() {
  const can = useCan();
  const [term, setTerm] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [employment, setEmployment] = useState<'ACTIVE' | 'LEFT'>('ACTIVE');
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState('');
  const [dialog, setDialog] = useState<'' | 'new' | 'bulk'>('');
  const departments = useDepartments();
  const filter = { term: term || undefined, departmentId: departmentId || undefined, employment };
  const q = useQuery({ queryKey: ['employees', filter, page], queryFn: () => employeesApi.list({ ...filter, page, size: 20 }) });
  return (
    <Page title="Employees" actions={
      <>
        {can('EMPLOYEE.VIEW') && can('EMPLOYEE.EXPORT') && <button onClick={() => download(employeesApi.exportPath(filter), 'employees.xlsx')}>Export</button>}
        {can('EMPLOYEE.CREATE') && <button onClick={() => setDialog('bulk')}>Bulk upload</button>}
        {can('EMPLOYEE.CREATE') && <button className="primary" onClick={() => setDialog('new')}>Add employee</button>}
      </>
    }>
      <div className="row">
        <input placeholder="Search name or code" value={term} onChange={(e) => (setTerm(e.target.value), setPage(0))} />
        {departments.data && (
          <select aria-label="Department" value={departmentId} onChange={(e) => (setDepartmentId(e.target.value), setPage(0))}>
            <option value="">All departments</option>
            {departments.data.map((d) => <option key={d.id} value={d.id}>{d.departmentName}</option>)}
          </select>
        )}
        <select aria-label="Employment" value={employment} onChange={(e) => (setEmployment(e.target.value as 'ACTIVE' | 'LEFT'), setPage(0))}>
          <option value="ACTIVE">Working</option>
          <option value="LEFT">Left</option>
        </select>
      </div>
      <Load q={q}>{(d) => (
        <>
          <Table paginate={false} rows={d.content} empty="No employees found." columns={[
            { head: 'Code', cell: (e) => e.employeeCode },
            { head: 'Name', cell: (e) => <button className="link" onClick={() => setOpenId(e.id)}>{e.fullName}</button> },
            { head: 'Designation', cell: (e) => fmt(e.designation) },
            { head: 'Departments', cell: (e) => fmt(e.departments.map((x) => x.departmentName).join(', ')) },
            { head: 'Branches', cell: (e) => fmt(e.branches?.map((x) => x.branchName).join(', ')) },
            { head: 'Status', cell: (e) => (EXITING.includes(e.lifecycleStatus ?? '') ? nice(e.lifecycleStatus) : e.status === 'ACTI' ? 'Enabled' : 'Disabled') },
          ]} />
          <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
        </>
      )}</Load>
      {openId && <EmployeeRecord id={openId} onClose={() => setOpenId('')} />}
      {dialog === 'new' && <EmployeeForm onClose={() => setDialog('')} />}
      {dialog === 'bulk' && <BulkEmployees onClose={() => setDialog('')} />}
    </Page>
  );
}
