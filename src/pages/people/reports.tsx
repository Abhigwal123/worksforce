import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { hrApi } from '@/api/endpoints/hr';
import { incentiveApi } from '@/api/endpoints/incentive';
import { oversightApi } from '@/api/endpoints/oversight';
import { salesApi } from '@/api/endpoints/sales';
import type { EmployeeRank } from '@/types/oversight';
import { fmt, Load, Page, Pager, Table, today, useAction } from '@/ui';
import { Cards, hours, Modal, money, nice } from './shared';

export function HrOverview() {
  const [page, setPage] = useState(0);
  const q = useQuery({ queryKey: ['hr-dashboard'], queryFn: hrApi.dashboard });
  const activity = useQuery({ queryKey: ['hr-activity', page], queryFn: () => hrApi.activity(page, 20) });
  return (
    <Page title="HR overview">
      <Load q={q}>{(d) => (
        <>
          <Cards items={[
            ['Active employees', d.activeEmployees], ['Exited', d.exitedEmployees], ['Joined this month', d.joinedThisMonth], ['Left this month', d.exitedThisMonth],
            ['Present today', d.presentToday], ['On leave today', d.onLeaveToday], ['Not marked today', d.notMarkedToday], ['Pending leave requests', d.pendingLeaveRequests],
            ['Pending corrections', d.pendingAttendanceCorrections], ['Documents to verify', d.documentsAwaitingVerification], ['Missing mandatory documents', d.missingMandatoryDocuments],
            ...(d.withoutBankDetails != null ? [['Without bank details', d.withoutBankDetails] as [string, number]] : []),
          ]} />
          {!!d.branches?.length && (
            <Table rows={d.branches} columns={[
              { head: 'Branch', cell: (b) => b.branchName },
              { head: 'Employees', cell: (b) => b.employees },
              { head: 'Present today', cell: (b) => b.presentToday },
              { head: 'On leave', cell: (b) => b.onLeaveToday },
            ]} />
          )}
        </>
      )}</Load>
      <h3>Recent activity</h3>
      <Load q={activity}>{(d) => (
        <>
          <Table paginate={false} rows={d.content} columns={[
            { head: 'When', cell: (a) => fmt(a.occurredAt) },
            { head: 'Who', cell: (a) => `${a.actorName ?? '—'}${a.actorRole ? ` (${a.actorRole})` : ''}` },
            { head: 'Action', cell: (a) => nice(a.action) },
            { head: 'Record', cell: (a) => fmt(a.label) },
          ]} />
          <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
        </>
      )}</Load>
    </Page>
  );
}

function useRange() {
  const [from, setFrom] = useState(today().slice(0, 8) + '01');
  const [to, setTo] = useState(today());
  const inputs = (
    <>
      <input type="date" aria-label="From" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
      <input type="date" aria-label="To" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
    </>
  );
  return { from, to, inputs };
}

type Person = { id: string; name: string };

function Invoices({ who, from, to, onClose }: { who: Person; from: string; to: string; onClose: () => void }) {
  const [page, setPage] = useState(0);
  const q = useQuery({ queryKey: ['invoices', who.id, from, to, page], queryFn: () => salesApi.invoices(who.id, from, to, page, 30) });
  return (
    <Modal title={`Invoices: ${who.name}`} onClose={onClose}>
      <Load q={q}>{(d) => (
        <>
          <Table paginate={false} rows={d.content} empty="No invoices." columns={[
            { head: 'Invoice', cell: (i) => i.invoiceNo },
            { head: 'Date', cell: (i) => i.invoiceDate },
            { head: 'Branch', cell: (i) => fmt(i.branchCode) },
            { head: 'Qty', cell: (i) => i.qty },
            { head: 'Value', cell: (i) => money(i.value) },
            { head: 'Kind', cell: (i) => nice(i.kind) },
          ]} />
          <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
        </>
      )}</Load>
    </Modal>
  );
}

export function Sales() {
  const r = useRange();
  const [who, setWho] = useState<Person | null>(null);
  const q = useQuery({ queryKey: ['sales', r.from, r.to], queryFn: () => salesApi.summary(r.from, r.to) });
  return (
    <Page title="Sales" actions={r.inputs}>
      <Load q={q}>{(d) => (
        <>
          <Cards items={[
            ['Invoices', d.invoices], ['Value', money(d.value)], ['Gift invoices', `${d.giftInvoices} · ${money(d.giftValue)}`], ['Exchange invoices', `${d.exchangeInvoices} · ${money(d.exchangeValue)}`],
            ...(d.notMapped ? [['Not credited to anyone', `${d.notMapped.invoices} · ${money(d.notMapped.value)}`] as [string, string]] : []),
          ]} />
          <Table rows={d.people} empty="No sales in this period." columns={[
            { head: 'Person', cell: (p) => (p.employeeId ? <button className="link" onClick={() => setWho({ id: p.employeeId!, name: p.name ?? '' })}>{p.name}</button> : fmt(p.name)) },
            { head: 'Code', cell: (p) => fmt(p.employeeCode) },
            { head: 'Designation', cell: (p) => fmt(p.designation) },
            { head: 'Invoices', cell: (p) => p.invoices },
            { head: 'Qty', cell: (p) => p.qty },
            { head: 'Value', cell: (p) => money(p.value) },
            { head: 'Gift', cell: (p) => p.giftInvoices },
            { head: 'Exchange', cell: (p) => p.exchangeInvoices },
          ]} />
        </>
      )}</Load>
      {who && <Invoices who={who} from={r.from} to={r.to} onClose={() => setWho(null)} />}
    </Page>
  );
}

function Entries({ who, from, to, onClose }: { who: Person; from: string; to: string; onClose: () => void }) {
  const [page, setPage] = useState(0);
  const q = useQuery({ queryKey: ['incentive-entries', who.id, from, to, page], queryFn: () => incentiveApi.entries(who.id, from, to, page, 30) });
  return (
    <Modal title={`Incentive: ${who.name}`} onClose={onClose}>
      <Load q={q}>{(d) => (
        <>
          <Table paginate={false} rows={d.content} empty="No entries." columns={[
            { head: 'Date', cell: (e) => e.entryDate },
            { head: 'Type', cell: (e) => nice(e.entryType) },
            { head: 'Invoice', cell: (e) => fmt(e.invoiceNo) },
            { head: 'Item', cell: (e) => fmt(e.itemName ?? e.itemCode ?? e.reason) },
            { head: 'Qty', cell: (e) => fmt(e.qty) },
            { head: 'Amount', cell: (e) => money(e.amount) },
            { head: 'Payslip', cell: (e) => (e.payslipNumber ? `${e.payslipNumber}${e.settled ? '' : ' (draft)'}` : '—') },
          ]} />
          <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
        </>
      )}</Load>
    </Modal>
  );
}

export function IncentiveSummary() {
  const r = useRange();
  const [who, setWho] = useState<Person | null>(null);
  const q = useQuery({ queryKey: ['incentive-summary', r.from, r.to], queryFn: () => incentiveApi.summary(r.from, r.to) });
  return (
    <Page title="Incentive summary" actions={r.inputs}>
      <Load q={q}>{(rows) => (
        <Table rows={rows} empty="No incentive in this period." columns={[
          { head: 'Person', cell: (p) => <button className="link" onClick={() => setWho({ id: p.employeeId, name: p.name })}>{p.name}</button> },
          { head: 'Code', cell: (p) => fmt(p.employeeCode) },
          { head: 'Earned', cell: (p) => money(p.totals.earned) },
          { head: 'Taken back', cell: (p) => money(p.totals.takenBack) },
          { head: 'Paid', cell: (p) => money(p.totals.paid) },
          { head: 'Pending', cell: (p) => money(p.totals.pending) },
        ]} />
      )}</Load>
      {who && <Entries who={who} from={r.from} to={r.to} onClose={() => setWho(null)} />}
    </Page>
  );
}

export function IncentiveProblems() {
  const r = useRange();
  const [notice, setNotice] = useState('');
  const q = useQuery({ queryKey: ['incentive-problems', r.from, r.to], queryFn: () => incentiveApi.problems(r.from, r.to) });
  const days = Math.floor((Date.parse(r.to) - Date.parse(r.from)) / 86_400_000) + 1;
  const recalc = useAction(
    () => incentiveApi.recalculate(r.from, r.to),
    (res) => setNotice(`Checked ${res.invoices} invoice(s), wrote ${res.entriesWritten} ledger row(s).`),
  );
  return (
    <Page
      title="Incentive problems"
      actions={
        <>
          {r.inputs}
          <button
            className="primary"
            disabled={recalc.isPending || days > 31}
            title={days > 31 ? 'Select 31 days or fewer to recalculate' : undefined}
            onClick={() => window.confirm(`Recalculate incentive ledger for ${r.from} to ${r.to}?`) && recalc.mutate()}
          >
            {recalc.isPending ? 'Recalculating…' : 'Recalculate'}
          </button>
        </>
      }
    >
      <p className="muted">Lines that earned nothing, invoices without a credited employee, and people blocked from payout. Recalculate covers up to 31 days at a time and never calls APX.</p>
      {notice && <p>{notice}</p>}
      <Load q={q}>{(d) => (
        <>
          <Cards items={[
            ['Problem lines', d.lines.length],
            ['Uncredited invoices', d.notCreditedInvoices],
            ['People blocked from payout', d.people.length],
          ]} />
          <h3>Invoice lines earning nothing</h3>
          <Table rows={d.lines} empty="No problem lines in this period." columns={[
            { head: 'Date', cell: (l) => fmt(l.invoiceDate) },
            { head: 'Invoice', cell: (l) => fmt(l.invoiceNo) },
            { head: 'Branch', cell: (l) => fmt(l.branchCode) },
            { head: 'Item code', cell: (l) => fmt(l.itemCode) },
            { head: 'Item', cell: (l) => fmt(l.itemName) },
            { head: 'Problem', cell: (l) => nice(l.problem) },
          ]} />
          <h3>People with unpaid incentive who cannot get a payslip</h3>
          <Table rows={d.people} empty="No one blocked from payout." columns={[
            { head: 'Employee', cell: (p) => p.name },
            { head: 'Pending', cell: (p) => money(p.pending) },
            { head: 'Reason', cell: (p) => (p.reason === 'NO_SALARY' ? 'No salary structure' : nice(p.reason)) },
          ]} />
        </>
      )}</Load>
    </Page>
  );
}

const pct = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)}%`);
const round = (v: number | null) => (v == null ? null : Math.round(v));

function Rank({ title, rows, pick }: { title: string; rows: EmployeeRank[]; pick: (r: EmployeeRank) => number }) {
  return (
    <>
      <h3>{title}</h3>
      <Table rows={rows} columns={[
        { head: 'Name', cell: (r) => `${r.name} (${r.employeeCode})` },
        { head: 'Days', cell: pick },
      ]} />
    </>
  );
}

export function Analytics() {
  const r = useRange();
  const q = useQuery({ queryKey: ['analytics', r.from, r.to], queryFn: () => oversightApi.analytics(r.from, r.to) });
  return (
    <Page title="Analytics" actions={r.inputs}>
      <Load q={q}>{(d) => (
        <>
          <Cards items={[
            ['Headcount', d.headcount], ['Joiners', d.joiners], ['Leavers', d.leavers], ['Attendance rate', pct(d.attendanceRate)], ['Late rate', pct(d.lateRate)],
            ['Average late (min)', round(d.averageLateMinutes) ?? '—'], ['Average productive', hours(round(d.averageProductiveMinutes))],
            ['Present days', d.presentDays], ['Half days', d.halfDays], ['Absent days', d.absentDays], ['Leave days', d.onLeaveDays], ['Week offs', d.weeklyOffDays], ['Holidays', d.holidayDays],
            ['Leave requests', `${d.leaveRequests} (${d.leaveApproved} approved, ${d.leaveRejected} rejected, ${d.leavePending} pending)`],
            ['Leave days taken', d.leaveDaysTaken], ['Tickets', `${d.ticketsRaised} raised, ${d.ticketsResolved} resolved, ${d.ticketsOpen} open`],
          ]} />
          <h3>By branch</h3>
          <Table rows={d.byBranch} columns={[
            { head: 'Branch', cell: (b) => b.branchName },
            { head: 'Days', cell: (b) => b.totalDays },
            { head: 'Present', cell: (b) => b.presentDays },
            { head: 'Absent', cell: (b) => b.absentDays },
            { head: 'Average late (min)', cell: (b) => round(b.averageLateMinutes) ?? '—' },
          ]} />
          <h3>By department</h3>
          <Table rows={d.byDepartment} columns={[
            { head: 'Department', cell: (x) => x.departmentName },
            { head: 'Headcount', cell: (x) => x.headcount },
          ]} />
          <Rank title="Most absent" rows={d.mostAbsent} pick={(x) => x.absentDays} />
          <Rank title="Most late" rows={d.mostLate} pick={(x) => x.lateDays} />
        </>
      )}</Load>
    </Page>
  );
}
