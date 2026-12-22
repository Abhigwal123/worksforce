import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { leaveApi } from '@/api/endpoints/leave';
import { useCan } from '@/auth/store';
import type { LeaveRequest } from '@/types/leave';
import { download, fmt, FormDialog, Load, Page, Pager, Table, today } from '@/ui';
import { Cards, Modal, nice, opts, Tabs, useRun, useTab } from './shared';

function Apply({ onClose }: { onClose: () => void }) {
  const types = useQuery({ queryKey: ['leave-types'], queryFn: leaveApi.listTypes });
  return (
    <FormDialog
      title="Apply for leave"
      submitLabel="Apply"
      fields={[
        { name: 'leaveTypeId', label: 'Leave type', type: 'select', required: true, options: (types.data ?? []).map((t) => ({ value: t.id, label: t.typeName })) },
        { name: 'fromDate', label: 'From', type: 'date', required: true },
        { name: 'toDate', label: 'To', type: 'date', required: true },
        { name: 'halfDayPart', label: 'Half day (single date only)', type: 'select', options: opts(['FIRST_HALF', 'SECOND_HALF']) },
        { name: 'reason', label: 'Reason', type: 'textarea', required: true },
        { name: 'backdatedReason', label: 'Why is it backdated? (needed for past dates)', type: 'textarea' },
      ]}
      onSubmit={async (v) => {
        if (v.toDate < v.fromDate) throw new Error('"To" is before "From".');
        const past = v.fromDate < today();
        if (past && !v.backdatedReason?.trim()) throw new Error('Give a reason for backdated leave.');
        await leaveApi.apply({
          leaveTypeId: v.leaveTypeId, fromDate: v.fromDate, toDate: v.toDate, reason: v.reason,
          halfDayPart: v.fromDate === v.toDate ? v.halfDayPart : undefined,
          backdatedReason: past ? v.backdatedReason : undefined,
        });
      }}
      onClose={onClose}
    />
  );
}

function Requests({ team }: { team: boolean }) {
  const [state, setState] = useState(team ? 'PENDING' : '');
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState('');
  const q = useQuery({
    queryKey: ['leave', team, state, page],
    queryFn: () => (team ? leaveApi.withMe : leaveApi.mine)({ state: state || undefined, page, size: 20 }),
  });
  const detail = useQuery({ queryKey: ['leave-request', openId], queryFn: () => leaveApi.get(openId), enabled: !!openId });
  const run = useRun();

  const actions = (r: LeaveRequest) => (
    <div className="row">
      {r.canDecide && (
        <>
          <button onClick={() => {
            const remarks = window.prompt('Remarks (optional)');
            if (remarks !== null) run.mutate(() => leaveApi.approve(r.id, remarks || undefined));
          }}>Approve</button>
          <button className="danger" onClick={() => {
            const remarks = window.prompt('Reason for rejecting')?.trim();
            if (remarks) run.mutate(() => leaveApi.reject(r.id, remarks));
          }}>Reject</button>
        </>
      )}
      {r.canCancel && (
        <button className="danger" onClick={() => {
          const remarks = window.prompt('Reason for cancelling')?.trim();
          if (remarks) run.mutate(() => leaveApi.cancel(r.id, remarks));
        }}>Cancel leave</button>
      )}
      {r.canWithdraw && <button onClick={() => window.confirm('Withdraw this request?') && run.mutate(() => leaveApi.withdraw(r.id))}>Withdraw</button>}
    </div>
  );

  return (
    <>
      <div className="row">
        <select aria-label="State" value={state} onChange={(e) => (setState(e.target.value), setPage(0))}>
          <option value="">All</option>
          {opts(['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'CANCELLED']).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      <Load q={q}>{(d) => (
        <>
          <Table paginate={false} rows={d.content} empty="No leave requests." columns={[
            ...(team ? [{ head: 'Person', cell: (r: LeaveRequest) => fmt(r.employeeName) }] : []),
            { head: 'Type', cell: (r) => fmt(r.leaveTypeName) },
            { head: 'Dates', cell: (r) => (r.fromDate === r.toDate ? `${r.fromDate}${r.halfDayPart ? ` (${nice(r.halfDayPart)})` : ''}` : `${r.fromDate} to ${r.toDate}`) },
            { head: 'Days', cell: (r) => `${r.workingDays}${r.unpaidHalfDays ? ` (${r.unpaidHalfDays / 2} unpaid)` : ''}` },
            { head: 'Status', cell: (r) => <button className="link" onClick={() => setOpenId(r.id)}>{nice(r.requestStatus)}</button> },
            { head: '', cell: actions },
          ]} />
          <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
        </>
      )}</Load>
      {openId && (
        <Modal title="Leave request" onClose={() => setOpenId('')}>
          <Load q={detail}>{(r) => (
            <>
              <p><b>{r.employeeName}</b> · {r.leaveTypeName} · {r.fromDate} to {r.toDate} · {r.workingDays} day(s) · {nice(r.requestStatus)}</p>
              <p>{r.reason}</p>
              {r.backdatedReason && <p className="muted">Backdated: {r.backdatedReason}</p>}
              <p className="muted">
                Applied {fmt(r.appliedAt)}
                {r.approverRoleName && !r.decidedAt && ` · with ${r.approverRoleName}`}
                {r.decidedByName && ` · decided by ${r.decidedByName} ${r.decisionRemarks ?? ''}`}
                {r.cancelledByName && ` · cancelled by ${r.cancelledByName}: ${r.cancelReason ?? ''}`}
              </p>
              {actions(r)}
            </>
          )}</Load>
        </Modal>
      )}
    </>
  );
}

function Balances() {
  const q = useQuery({ queryKey: ['balances'], queryFn: leaveApi.balances });
  return <Load q={q}>{(rows) => <Cards items={rows.filter((b) => b.tracksBalance).map((b) => [b.leaveTypeName, `${b.remainingDays} days left`])} />}</Load>;
}

export function Leave() {
  const can = useCan();
  const tabs = [...(can('LEAVE.APPROVE') ? ['Team requests'] : []), ...(can('LEAVE.APPLY') ? ['My requests'] : [])];
  const [tab, setTab] = useTab(tabs);
  const [applying, setApplying] = useState(false);
  const [range, setRange] = useState({ from: today().slice(0, 4) + '-01-01', to: today() });
  return (
    <Page title="Leave" actions={
      <>
        {can('LEAVE.APPROVE') && (
          <>
            <input type="date" aria-label="Report from" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
            <input type="date" aria-label="Report to" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
            <button onClick={() => download(leaveApi.reportPath(range.from, range.to), `leave-${range.from}-${range.to}.xlsx`)}>Download report</button>
          </>
        )}
        {can('LEAVE.APPLY') && <button className="primary" onClick={() => setApplying(true)}>Apply for leave</button>}
      </>
    }>
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === 'My requests' && <Balances />}
      <Requests key={tab} team={tab === 'Team requests'} />
      {applying && <Apply onClose={() => setApplying(false)} />}
    </Page>
  );
}
