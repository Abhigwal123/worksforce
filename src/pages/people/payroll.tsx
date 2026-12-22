import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { payrollApi } from '@/api/endpoints/payroll';
import { slipFilesApi } from '@/api/endpoints/salarySlips';
import { useCan } from '@/auth/store';
import type { Payslip, PayslipState, SalaryStructure } from '@/types/employee';
import type { BulkSlipResult, PaymentState } from '@/types/salarySlips';
import { download, fmt, FormDialog, Load, Page, Pager, Table, thisMonth, today, useAction } from '@/ui';
import { Modal, money, monthStart, nice, open, opts, paise, Tabs, useRun, useStaff, useTab } from './shared';

function Generate({ month, onClose }: { month: string; onClose: () => void }) {
  const staff = useStaff();
  return (
    <FormDialog title="Generate payslip" submitLabel="Generate draft" initial={{ month }}
      fields={[
        { name: 'employeeId', label: 'Employee', type: 'select', options: staff, required: true },
        { name: 'month', label: 'Month', type: 'month', required: true },
        { name: 'tds', label: 'TDS (₹)', type: 'number' },
        { name: 'remarks', label: 'Remarks' },
      ]}
      onSubmit={(v) => payrollApi.generatePayslip({ employeeId: v.employeeId, periodMonth: monthStart(v.month), tds: v.tds == null ? undefined : paise(v.tds), remarks: v.remarks })}
      onClose={onClose} />
  );
}

function PayslipDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['payslip', id], queryFn: () => payrollApi.payslip(id) });
  return (
    <Modal title="Payslip" onClose={onClose}>
      <Load q={q}>{(s) => (
        <>
          <p><b>{s.employeeName}</b> ({s.employeeCode}) · {s.payslipNumber} · {s.periodMonth.slice(0, 7)} · {nice(s.payslipStatus)}</p>
          <p className="muted">Paid {s.paidHalfDays / 2} of {s.daysInMonth} days, unpaid {s.lopHalfDays / 2}</p>
          <Table rows={[...s.earnings, ...s.deductions]} columns={[
            { head: 'Component', cell: (l) => l.componentName },
            { head: 'Type', cell: (l) => nice(l.componentType) },
            { head: 'Amount', cell: (l) => money(l.amount) },
          ]} />
          <p>Gross {money(s.grossEarnings)} · Deductions {money(s.totalDeductions)} · <b>Net {money(s.netPay)}</b></p>
          <p className="muted">PF {money(s.pfEmployee)} (employer {money(s.pfEmployer)}) · ESI {money(s.esiEmployee)} (employer {money(s.esiEmployer)}) · TDS {money(s.tds)}</p>
          {s.paymentState && <p>Payment: {nice(s.paymentState)} {s.paidOn}</p>}
          {s.remarks && <p>{s.remarks}</p>}
          {s.downloadUrl ? <button onClick={() => open(s.downloadUrl!)}>Download PDF</button> : <p className="muted">A draft has no PDF.</p>}
        </>
      )}</Load>
    </Modal>
  );
}

export function Payslips() {
  const can = useCan();
  const staff = useStaff();
  const [month, setMonth] = useState(thisMonth());
  const [state, setState] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [page, setPage] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [viewing, setViewing] = useState('');
  const [paying, setPaying] = useState<Payslip | null>(null);
  const q = useQuery({
    queryKey: ['payslips', month, state, employeeId, page],
    queryFn: () => payrollApi.payslips({ month: month ? monthStart(month) : undefined, state: (state || undefined) as PayslipState | undefined, employeeId: employeeId || undefined, page, size: 20 }),
  });
  const run = useRun();
  const act = (question: string, f: () => Promise<unknown>) => window.confirm(question) && run.mutate(f);
  return (
    <Page title="Payslips" actions={can('PAYROLL.GENERATE') && <button className="primary" onClick={() => setGenerating(true)}>Generate payslip</button>}>
      <div className="row">
        <input type="month" aria-label="Month" value={month} onChange={(e) => (setMonth(e.target.value), setPage(0))} />
        <select aria-label="State" value={state} onChange={(e) => (setState(e.target.value), setPage(0))}>
          <option value="">All states</option>
          {opts(['DRAFT', 'APPROVED', 'RELEASED']).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <select aria-label="Employee" value={employeeId} onChange={(e) => (setEmployeeId(e.target.value), setPage(0))}>
          <option value="">All employees</option>
          {staff.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>
      <Load q={q}>{(d) => (
        <>
          <Table paginate={false} rows={d.content} empty="No payslips." columns={[
            { head: 'Employee', cell: (s) => `${s.employeeName} (${s.employeeCode})` },
            { head: 'Month', cell: (s) => s.periodMonth.slice(0, 7) },
            { head: 'Net pay', cell: (s) => money(s.netPay) },
            { head: 'State', cell: (s) => nice(s.payslipStatus) },
            { head: 'Payment', cell: (s) => nice(s.paymentState) },
            { head: '', cell: (s) => (
              <div className="row">
                <button onClick={() => setViewing(s.id)}>View</button>
                {can('PAYROLL.APPROVE') && s.payslipStatus === 'DRAFT' && <button onClick={() => act(`Approve ${s.employeeName}'s payslip?`, () => payrollApi.approvePayslip(s.id))}>Approve</button>}
                {can('PAYROLL.APPROVE') && s.payslipStatus === 'APPROVED' && <button onClick={() => act(`Release ${s.employeeName}'s payslip to them?`, () => payrollApi.releasePayslip(s.id))}>Release</button>}
                {can('PAYROLL.APPROVE') && s.payslipStatus !== 'DRAFT' && <button onClick={() => setPaying(s)}>Record payment</button>}
                {can('PAYROLL.GENERATE') && s.payslipStatus === 'DRAFT' && <button className="danger" onClick={() => act('Discard this draft?', () => payrollApi.discardPayslip(s.id))}>Discard</button>}
              </div>
            ) },
          ]} />
          <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
        </>
      )}</Load>
      {generating && <Generate month={month || thisMonth()} onClose={() => setGenerating(false)} />}
      {viewing && <PayslipDetail id={viewing} onClose={() => setViewing('')} />}
      {paying && (
        <FormDialog title={`Payment: ${paying.employeeName}`} initial={{ paymentState: paying.paymentState ?? 'PAID', paidOn: paying.paidOn ?? today() }}
          fields={[
            { name: 'paymentState', label: 'Payment state', type: 'select', options: opts(['PENDING', 'PAID', 'FAILED']), required: true },
            { name: 'paidOn', label: 'Paid on (when paid)', type: 'date' },
          ]}
          onSubmit={(v) => payrollApi.setPayment(paying.id, { paymentState: v.paymentState as PaymentState, paidOn: v.paymentState === 'PAID' ? v.paidOn : undefined })}
          onClose={() => setPaying(null)} />
      )}
    </Page>
  );
}

function SetSalary({ employeeId, current, onClose }: { employeeId: string; current?: SalaryStructure; onClose: () => void }) {
  const q = useQuery({ queryKey: ['components', 'active'], queryFn: payrollApi.activeComponents });
  if (!q.data) return <Modal title="Set salary" onClose={onClose}><Load q={q}>{() => null}</Load></Modal>;
  const components = q.data;
  return (
    <FormDialog title="Set salary (₹ per month)"
      initial={Object.fromEntries((current?.components ?? []).map((c) => [c.componentId, c.amount / 100]))}
      fields={[
        { name: 'effectiveFrom', label: 'Effective from', type: 'date', required: true },
        ...components.map((c) => ({ name: c.id, label: `${c.componentName} (${nice(c.componentType)})`, type: 'number' as const })),
        { name: 'remarks', label: 'Remarks' },
      ]}
      onSubmit={(v) => payrollApi.setSalary(employeeId, {
        effectiveFrom: v.effectiveFrom,
        remarks: v.remarks,
        components: components.filter((c) => v[c.id]).map((c) => ({ componentId: c.id, amount: paise(v[c.id]) })),
      })}
      onClose={onClose} />
  );
}

/** Salary history inside the employee record (PAYROLL.VIEW). */
export function SalarySection({ employeeId }: { employeeId: string }) {
  const can = useCan();
  const q = useQuery({ queryKey: ['salary', employeeId], queryFn: () => payrollApi.salaryHistory(employeeId) });
  const [setting, setSetting] = useState(false);
  return (
    <Load q={q}>{(rows) => (
      <>
        {can('PAYROLL.CONFIG') && <div className="row"><button onClick={() => setSetting(true)}>Set salary</button></div>}
        <Table rows={rows} empty="No salary set." columns={[
          { head: 'From', cell: (s) => s.effectiveFrom },
          { head: 'To', cell: (s) => (s.current ? 'Current' : fmt(s.effectiveTo)) },
          { head: 'Components', cell: (s) => s.components.map((c) => `${c.componentName} ${money(c.amount)}`).join(', ') },
          { head: 'Gross', cell: (s) => money(s.grossMonthly) },
          { head: 'Net before PF/ESI/TDS', cell: (s) => money(s.netMonthly) },
        ]} />
        {setting && <SetSalary employeeId={employeeId} current={rows.find((s) => s.current)} onClose={() => setSetting(false)} />}
      </>
    )}</Load>
  );
}

function SlipUpload({ month, canReplace, onClose }: { month: string; canReplace: boolean; onClose: () => void }) {
  const staff = useStaff();
  return (
    <FormDialog title="Upload salary slip" submitLabel="Upload" initial={{ month }}
      fields={[
        { name: 'employeeId', label: 'Employee', type: 'select', options: staff, required: true },
        { name: 'month', label: 'Month', type: 'month', required: true },
        { name: 'file', label: 'PDF', type: 'file', accept: 'application/pdf', required: true },
        ...(canReplace ? [{ name: 'replace', label: 'Replace an existing slip', type: 'checkbox' as const }] : []),
      ]}
      onSubmit={(v) => slipFilesApi.upload({ employeeId: v.employeeId, month: monthStart(v.month), file: v.file, replace: !!v.replace })}
      onClose={onClose} />
  );
}

function BulkSlips({ month, canReplace, onClose }: { month: string; canReplace: boolean; onClose: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [replace, setReplace] = useState(false);
  const [results, setResults] = useState<BulkSlipResult[] | null>(null);
  const save = useAction(async () => {
    // One request is capped at 20 MB, so large sets go in batches.
    let batch: File[] = [];
    let size = 0;
    const all: BulkSlipResult[] = [];
    const send = async () => {
      all.push(...(await slipFilesApi.bulk({ month: monthStart(month), files: batch, replace })).results);
      setResults([...all]);
      batch = [];
      size = 0;
    };
    for (const f of files) {
      if (batch.length && size + f.size > 19_000_000) await send();
      batch.push(f);
      size += f.size;
    }
    await send();
  });
  return (
    <Modal title={`Bulk upload for ${month}`} onClose={onClose}>
      <p className="muted">Name each PDF with the employee code.</p>
      <input type="file" accept="application/pdf" multiple onChange={(e) => (setFiles([...(e.target.files ?? [])]), setResults(null))} />
      {canReplace && <label><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} /> Replace existing slips</label>}
      <div className="row end">
        <button className="primary" disabled={!files.length || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Uploading…' : `Upload ${files.length} file(s)`}</button>
      </div>
      {results && (
        <Table rows={results} columns={[
          { head: 'File', cell: (r) => r.fileName },
          { head: 'Employee', cell: (r) => fmt(r.employeeName) },
          { head: 'Result', cell: (r) => `${nice(r.outcome)}${r.reason ? `: ${r.reason}` : ''}` },
        ]} />
      )}
    </Modal>
  );
}

export function SlipUploads() {
  const can = useCan();
  const tabs = ['Uploads', 'Access report'];
  const [tab, setTab] = useTab(tabs);
  const [month, setMonth] = useState(thisMonth());
  const [history, setHistory] = useState(false);
  const [dialog, setDialog] = useState<'' | 'one' | 'bulk'>('');
  const files = useQuery({ queryKey: ['slip-files', month, history], queryFn: () => slipFilesApi.list({ month: monthStart(month), history }), enabled: tab === 'Uploads' });
  const access = useQuery({ queryKey: ['slip-access', month], queryFn: () => slipFilesApi.access(monthStart(month)), enabled: tab === 'Access report' });
  const run = useRun();
  const canReplace = can('PAYROLL.GENERATE') && can('PAYROLL.APPROVE');
  return (
    <Page title="Salary slip uploads" actions={can('PAYROLL.GENERATE') && (
      <>
        <button onClick={() => setDialog('bulk')}>Bulk upload</button>
        <button className="primary" onClick={() => setDialog('one')}>Upload slip</button>
      </>
    )}>
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      <div className="row">
        <input type="month" aria-label="Month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        {tab === 'Uploads' && <label><input type="checkbox" checked={history} onChange={(e) => setHistory(e.target.checked)} /> Show replaced and deleted</label>}
      </div>
      {tab === 'Uploads' ? (
        <Load q={files}>{(rows) => (
          <Table rows={rows} empty="No uploaded slips." columns={[
            { head: 'Employee', cell: (s) => `${s.employeeName} (${s.employeeCode})` },
            { head: 'File', cell: (s) => <button className="link" onClick={() => download(slipFilesApi.filePath(s.id), s.fileName)}>{s.fileName}</button> },
            { head: 'Uploaded', cell: (s) => <>{fmt(s.uploadedAt)} {s.uploadedByName}</> },
            { head: 'State', cell: (s) => `${nice(s.state)}${s.removedByName ? ` by ${s.removedByName}` : ''}` },
            { head: 'Last downloaded', cell: (s) => fmt(s.lastDownloadedByEmployeeAt) },
            { head: '', cell: (s) => s.state === 'ACTIVE' && can('PAYROLL.APPROVE') && <button className="danger" onClick={() => window.confirm(`Delete ${s.fileName}?`) && run.mutate(() => slipFilesApi.remove(s.id))}>Delete</button> },
          ]} />
        )}</Load>
      ) : (
        <Load q={access}>{(rows) => (
          <Table rows={rows} columns={[
            { head: 'Employee', cell: (r) => `${r.employeeName} (${r.employeeCode})` },
            { head: 'Payroll slip', cell: (r) => nice(r.payrollState) },
            { head: 'Uploaded slip', cell: (r) => fmt(!!r.uploadedSlipId) },
            { head: 'Visible to employee', cell: (r) => fmt(r.visibleToEmployee) },
            { head: 'Has login', cell: (r) => fmt(r.hasLogin) },
            { head: 'Last downloaded', cell: (r) => fmt(r.lastDownloadedAt) },
          ]} />
        )}</Load>
      )}
      {dialog === 'one' && <SlipUpload month={month} canReplace={canReplace} onClose={() => setDialog('')} />}
      {dialog === 'bulk' && <BulkSlips month={month} canReplace={canReplace} onClose={() => setDialog('')} />}
    </Page>
  );
}
