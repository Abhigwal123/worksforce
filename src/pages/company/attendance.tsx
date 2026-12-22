import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { attendanceApi } from '@/api/endpoints/attendance';
import { leaveApi } from '@/api/endpoints/leave';
import { useCan } from '@/auth/store';
import { PERMISSIONS as P } from '@/constants/permissions';
import type { AttendanceRule, AttendanceRuleInput, FaceFailure } from '@/types/attendance';
import type { LeaveType } from '@/types/leave';
import { fmt, FormDialog, Load, Page, Pager, Table, today, type Field } from '@/ui';
import { Act, active, DAYS, fromPaise, Modal, opts, rupees, simple, status, Tabs, toPaise, useBranches, useDepartments, useEmployees } from './common';

export function Holidays() {
  const can = useCan();
  const [year, setYear] = useState(Number(today().slice(0, 4)));
  const [adding, setAdding] = useState(false);
  const holidays = useQuery({ queryKey: ['co', 'holidays', year], queryFn: () => attendanceApi.holidays({ from: `${year}-01-01`, to: `${year}-12-31` }) });
  const may = can(P.ATTENDANCE_CONFIG);
  return (
    <Page title="Holidays" actions={may && <button className="primary" onClick={() => setAdding(true)}>Add holiday</button>}>
      <div className="row" style={{ marginBottom: 12 }}>
        <button aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button><strong>{year}</strong><button aria-label="Next year" onClick={() => setYear(year + 1)}>›</button>
      </div>
      <Load q={holidays}>
        {(rows) => (
          <Table
            rows={[...rows].sort((a, b) => a.holidayDate.localeCompare(b.holidayDate))}
            empty="No holidays."
            columns={[
              { head: 'Date', cell: (h) => h.holidayDate },
              { head: 'Name', cell: (h) => h.name },
              { head: '', cell: (h) => may && <Act label="Delete" danger ask={`Delete ${h.name} (${h.holidayDate})?`} run={() => attendanceApi.deleteHoliday(h.id)} /> },
            ]}
          />
        )}
      </Load>
      {adding && (
        <FormDialog
          title="Add holiday"
          fields={[{ name: 'holidayDate', label: 'Date', type: 'date', required: true }, { name: 'name', label: 'Name', required: true }]}
          onSubmit={(v) => attendanceApi.createHoliday(v as { holidayDate: string; name: string })}
          onClose={() => setAdding(false)}
        />
      )}
    </Page>
  );
}

export function LeaveTypes() {
  const can = useCan();
  const types = useQuery({ queryKey: ['co', 'leave-types'], queryFn: leaveApi.listAllTypes });
  const [editing, setEditing] = useState<LeaveType | 'new' | null>(null);
  const t = editing === 'new' ? null : editing;
  const may = can(P.LEAVE_CONFIG);
  return (
    <Page title="Leave types" actions={may && <button className="primary" onClick={() => setEditing('new')}>Add leave type</button>}>
      <Load q={types}>
        {(rows) => (
          <Table
            rows={[...rows].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))}
            columns={[
              { head: 'Code', cell: (r) => r.typeCode },
              { head: 'Name', cell: (r) => r.typeName },
              { head: 'Quota', cell: (r) => (r.paid === false ? 'Unpaid' : r.tracksBalance && r.annualQuotaHalfDays != null ? `${r.annualQuotaHalfDays / 2} days a year` : 'No balance') },
              { head: 'Status', cell: status },
              {
                head: '',
                cell: (r) => may && (
                  <div className="row">
                    <button onClick={() => setEditing(r)}>Edit</button>
                    <Act label={active(r) ? 'Disable' : 'Enable'} run={() => leaveApi.setTypeEnabled(r.id, !active(r))} />
                  </div>
                ),
              },
            ]}
          />
        )}
      </Load>
      {editing && (
        <FormDialog
          title={t ? 'Edit leave type' : 'Add leave type'}
          fields={[
            { name: 'typeCode', label: 'Code', required: true },
            { name: 'typeName', label: 'Name', required: true },
            { name: 'paid', label: 'Paid leave', type: 'checkbox' },
            { name: 'tracksBalance', label: 'Tracks a balance (paid only)', type: 'checkbox' },
            { name: 'quota', label: 'Days a year', type: 'number' },
            { name: 'description', label: 'Description' },
            { name: 'displayOrder', label: 'Display order', type: 'number' },
          ]}
          initial={t
            ? { ...t, paid: t.paid ?? true, quota: t.annualQuotaHalfDays == null ? '' : t.annualQuotaHalfDays / 2 }
            : { paid: true, tracksBalance: true }}
          onSubmit={async (v) => {
            const tracks = v.paid && v.tracksBalance;
            if (tracks && v.quota === undefined) throw new Error('Enter the days a year.');
            if (v.quota < 0) throw new Error('Days cannot be negative.');
            const body = {
              typeCode: v.typeCode, typeName: v.typeName, paid: v.paid, tracksBalance: tracks,
              annualQuotaHalfDays: v.paid && v.quota !== undefined ? Math.round(v.quota * 2) : undefined,
              description: v.description, displayOrder: v.displayOrder,
            };
            await (t ? leaveApi.updateType(t.id, body) : leaveApi.createType(body));
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </Page>
  );
}

const appliesTo = (r: AttendanceRule) =>
  r.employeeName ?? (r.branchName ? `Branch: ${r.branchName}` : r.departmentName ? `${r.departmentName}${r.gender ? ` · ${r.gender}` : ''}` : (r.gender ?? 'Everyone'));

export function AttendanceRules() {
  const can = useCan();
  const rules = useQuery({ queryKey: ['co', 'rules'], queryFn: attendanceApi.rules });
  const [editing, setEditing] = useState<AttendanceRule | 'new' | null>(null);
  const [checking, setChecking] = useState(false);
  const may = can(P.ATTENDANCE_RULES);
  return (
    <Page
      title="Attendance rules"
      actions={
        <>
          {can(P.ATTENDANCE_CONFIG) && <button onClick={() => setChecking(true)}>Run exception check</button>}
          {may && <button className="primary" onClick={() => setEditing('new')}>Add rule</button>}
        </>
      }
    >
      <p className="muted">The most specific rule wins field by field: person, then department, then branch, then everyone. Blank fields come from the wider rule.</p>
      <Load q={rules}>
        {(rows) => (
          <Table
            rows={rows}
            empty="No rules."
            columns={[
              { head: 'Rule', cell: (r) => r.ruleName },
              { head: 'Applies to', cell: appliesTo },
              { head: 'Shift start', cell: (r) => fmt(r.shiftStartTime?.slice(0, 5)) },
              { head: 'Target hours', cell: (r) => fmt(r.minProductiveMinutes == null ? null : r.minProductiveMinutes / 60) },
              { head: 'Weekly off', cell: (r) => fmt(r.weeklyOffDays) },
              { head: 'Late fine', cell: (r) => fmt(rupees(r.lateFinePaise)) },
              {
                head: '',
                cell: (r) => may && (
                  <div className="row">
                    <button onClick={() => setEditing(r)}>Edit</button>
                    <Act label="Delete" danger ask={`Delete rule ${r.ruleName}?`} run={() => attendanceApi.deleteRule(r.id)} />
                  </div>
                ),
              },
            ]}
          />
        )}
      </Load>
      {editing && <RuleForm rule={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {checking && (
        <FormDialog
          title="Recalculate late / missing-out flags"
          submitLabel="Run"
          fields={[{ name: 'workDate', label: 'Day', type: 'date', required: true }]}
          initial={{ workDate: new Date(Date.now() - 86400000).toLocaleDateString('en-CA') }}
          onSubmit={(v) => attendanceApi.runExceptionCheck(v.workDate)}
          onClose={() => setChecking(false)}
        />
      )}
    </Page>
  );
}

function RuleForm({ rule, onClose }: { rule?: AttendanceRule; onClose: () => void }) {
  const can = useCan();
  const departments = useDepartments();
  const branches = useBranches();
  const employees = useEmployees(can(P.EMPLOYEE_VIEW));
  const n = (name: string, label: string): Field => ({ name, label, type: 'number' });
  const people = employees.data ?? (rule?.employeeId ? [{ value: rule.employeeId, label: rule.employeeName ?? '—' }] : []);
  return (
    <FormDialog
      title={rule ? 'Edit rule' : 'Add rule'}
      fields={[
        { name: 'ruleName', label: 'Name', required: true },
        { name: 'employeeId', label: 'One person (overrides the three below)', type: 'select', options: people },
        { name: 'departmentId', label: 'Department', type: 'select', options: opts(departments.data, (d) => d.id, (d) => d.departmentName) },
        { name: 'gender', label: 'Gender', type: 'select', options: simple('MALE', 'FEMALE') },
        { name: 'branchId', label: 'Branch (only without person or department)', type: 'select', options: opts(branches.data, (b) => b.id, (b) => b.branchName) },
        { name: 'shiftStartTime', label: 'Shift start', type: 'time' },
        n('targetHours', 'Target hours'), n('presentBufferMinutes', 'Present buffer (min)'), n('halfDayBufferMinutes', 'Half-day buffer (min)'),
        { name: 'weeklyOffDays', label: 'Weekly off', type: 'select', options: DAYS },
        n('weeklyOffCount', 'Week-offs a week'), n('lateFine', 'Late fine (₹)'), n('lunchAllowanceMinutes', 'Lunch allowance (min)'),
        n('lunchFineAfterMinutes', 'Lunch fine after (min)'), n('lunchFine', 'Lunch fine (₹)'),
      ]}
      initial={rule
        ? {
            ...rule,
            shiftStartTime: rule.shiftStartTime?.slice(0, 5),
            targetHours: rule.minProductiveMinutes == null ? '' : rule.minProductiveMinutes / 60,
            lateFine: fromPaise(rule.lateFinePaise),
            lunchFine: fromPaise(rule.lunchFinePaise),
          }
        : {}}
      onSubmit={(v) => {
        const { targetHours, lateFine, lunchFine, ...rest } = v;
        const body = {
          ...rest,
          departmentId: v.employeeId ? undefined : v.departmentId,
          gender: v.employeeId ? undefined : v.gender,
          branchId: v.employeeId || v.departmentId ? undefined : v.branchId,
          minProductiveMinutes: targetHours === undefined ? undefined : Math.round(targetHours * 60),
          lateFinePaise: toPaise(lateFine),
          lunchFinePaise: toPaise(lunchFine),
        } as AttendanceRuleInput;
        return rule ? attendanceApi.updateRule(rule.id, body) : attendanceApi.createRule(body);
      }}
      onClose={onClose}
    />
  );
}

const score = (n: number | null) => (n == null ? '—' : n.toFixed(2));

export function FaceCheck() {
  const [tab, setTab] = useState<'failures' | 'report'>('failures');
  return (
    <Page title="Face check">
      <Tabs value={tab} onChange={setTab} tabs={[['failures', 'Failed matches'], ['report', 'Threshold report']]} />
      {tab === 'failures' ? <Failures /> : <Report />}
    </Page>
  );
}

function Failures() {
  const [branchId, setBranchId] = useState('');
  const [days, setDays] = useState(14);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<FaceFailure | null>(null);
  const branches = useBranches();
  const q = useQuery({ queryKey: ['co', 'face-failures', branchId, days, page], queryFn: () => attendanceApi.faceFailures({ branchId: branchId || undefined, days, page, size: 25 }) });
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <select aria-label="Branch" value={branchId} onChange={(e) => (setBranchId(e.target.value), setPage(0))}>
          <option value="">All branches</option>
          {branches.data?.map((b) => <option key={b.id} value={b.id}>{b.branchName}</option>)}
        </select>
        <select aria-label="Days" value={days} onChange={(e) => (setDays(Number(e.target.value)), setPage(0))}>
          {[7, 14, 30].map((d) => <option key={d} value={d}>Last {d} days</option>)}
        </select>
      </div>
      <Load q={q}>
        {(d) => (
          <>
            <Table paginate={false}
              rows={d.content}
              empty="No failed matches."
              columns={[
                { head: 'Photo', cell: (f) => (f.photoUrl ? <img src={f.photoUrl} alt="punch" width={48} height={48} style={{ objectFit: 'cover' }} /> : '—') },
                { head: 'When', cell: (f) => fmt(f.occurredAt) },
                { head: 'Branch', cell: (f) => fmt(f.branchName) },
                { head: 'Reason', cell: (f) => f.reason.replace(/_/g, ' ').toLowerCase() },
                { head: 'Closest', cell: (f) => (f.bestUserName ? `${f.bestUserName} (${score(f.bestScore)})` : '—') },
                { head: '', cell: (f) => <button onClick={() => setOpen(f)}>Details</button> },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
      {open && (
        <Modal title={open.reason.replace(/_/g, ' ')} onClose={() => setOpen(null)}>
          {open.photoUrl ? <img src={open.photoUrl} alt="punch" style={{ maxWidth: '100%', maxHeight: '50vh', objectFit: 'contain' }} /> : <p className="muted">The photo is no longer kept.</p>}
          <p>
            {fmt(open.occurredAt)} · {fmt(open.branchName)}<br />
            Closest: {fmt(open.bestUserName)} ({score(open.bestScore)})<br />
            Runner-up: {fmt(open.runnerUpUserName)} ({score(open.runnerUpScore)})<br />
            Threshold / margin then: {score(open.threshold)} / {score(open.margin)}<br />
            Light: {open.brightness == null ? '—' : Math.round(open.brightness)} · Sharpness: {open.sharpness == null ? '—' : Math.round(open.sharpness)}
          </p>
          <p className="muted">If one person keeps failing, enrol their face again.</p>
        </Modal>
      )}
    </>
  );
}

function Report() {
  const q = useQuery({ queryKey: ['co', 'face-report'], queryFn: attendanceApi.faceReport, staleTime: 5 * 60_000 });
  return (
    <Load q={q}>
      {({ result: r, names, vectorsAwaitingRebuild }) => {
        if (!r.tested) return <p className="muted">No enrolled faces to test yet.</p>;
        const safe = r.sweep.filter((s) => s.wrong === 0).map((s) => s.threshold);
        return (
          <>
            {vectorsAwaitingRebuild > 0 && <p className="error">{vectorsAwaitingRebuild} photos are still being rebuilt.</p>}
            <p>{r.people} people, {r.tested} photos tested. Current threshold {r.current.threshold.toFixed(2)}: {r.current.correct} right, {r.current.wrong} wrong, {r.current.refused} refused.</p>
            <Table
              rows={r.sweep}
              columns={[
                { head: 'Threshold', cell: (s) => s.threshold.toFixed(2) },
                { head: 'Right', cell: (s) => s.correct },
                { head: 'Wrong name', cell: (s) => <span className={s.wrong ? 'error' : undefined}>{s.wrong}</span> },
                { head: 'Refused', cell: (s) => s.refused },
              ]}
            />
            <p className="muted">{safe.length ? `Lowest threshold with no wrong names: ${Math.min(...safe).toFixed(2)}` : 'No threshold is free of wrong names.'}</p>
            <h3>Look-alikes</h3>
            <Table
              rows={r.lookAlikes}
              empty="None."
              columns={[
                { head: 'Person', cell: (p) => names[p.userId] ?? '—' },
                { head: 'Looks like', cell: (p) => names[p.otherUserId] ?? '—' },
                { head: 'Similarity', cell: (p) => <span className={p.similarity >= r.current.threshold ? 'error' : undefined}>{p.similarity.toFixed(2)}</span> },
              ]}
            />
          </>
        );
      }}
    </Load>
  );
}
