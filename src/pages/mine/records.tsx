import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { assetsApi } from '@/api/endpoints/assets';
import { myDocumentsApi } from '@/api/endpoints/documents';
import { incentiveApi } from '@/api/endpoints/incentive';
import { payrollApi } from '@/api/endpoints/payroll';
import { mySlipsApi } from '@/api/endpoints/salarySlips';
import { useSession } from '@/auth/store';
import { hasOwnRecord } from '@/constants/permissions';
import type { MyDocument } from '@/types/documents';
import type { Payslip } from '@/types/employee';
import type { IncentiveEntry } from '@/types/incentive';
import type { MySlip } from '@/types/salarySlips';
import { download, fmt, FormDialog, Load, Page, Pager, Table, thisMonth } from '@/ui';
import { Card, Dialog, MonthPicker, monthRange, rupees, words } from './shared';

/** Slips and papers belong to a person on the staff list. */
export function OwnRecord({ children }: { children: ReactNode }) {
  const s = useSession()!;
  return hasOwnRecord(s.permissions, s.hasEmployeeRecord) ? <>{children}</> : <p className="muted">This account has no employee record.</p>;
}

const safeDecode = (name: string) => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

export function MyIncentive() {
  const [month, setMonth] = useState(thisMonth);
  const [page, setPage] = useState(0);
  const { from, to } = monthRange(month);
  const totals = useQuery({ queryKey: ['incentive', 'me', from, to], queryFn: () => incentiveApi.mine(from, to) });
  const entries = useQuery({ queryKey: ['incentive', 'entries', from, to, page], queryFn: () => incentiveApi.myEntries(from, to, page, 20) });
  return (
    <Page
      title="My incentive"
      actions={
        <MonthPicker
          month={month}
          onChange={(m) => {
            setMonth(m);
            setPage(0);
          }}
        />
      }
    >
      <Load q={totals}>
        {(t) => (
          <div className="cards">
            <Card label="Earned" value={rupees(t.earned)} />
            <Card label="Taken back" value={rupees(t.takenBack)} />
            <Card label="Paid" value={rupees(t.paid)} />
            <Card label="Pending" value={rupees(t.pending)} />
          </div>
        )}
      </Load>
      <Load q={entries}>
        {(d) => (
          <>
            <Table<IncentiveEntry> paginate={false}
              rows={d.content}
              empty="No incentive this month."
              columns={[
                { head: 'Date', cell: (e) => e.entryDate },
                { head: 'Item', cell: (e) => <>{fmt(e.itemName)}<div className="muted">{e.serialNo ? `IMEI ${e.serialNo}` : e.itemCode}</div></> },
                { head: 'Type', cell: (e) => <>{words(e.entryType)}<div className="muted">{e.reason}</div></> },
                { head: 'Invoice', cell: (e) => fmt(e.invoiceNo) },
                { head: 'Qty', cell: (e) => fmt(e.qty) },
                { head: 'Amount', cell: (e) => rupees(e.amount) },
                { head: 'Payslip', cell: (e) => (e.payslipNumber ? `${e.payslipNumber}${e.settled ? '' : ' (draft)'}` : '—') },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
    </Page>
  );
}

function Lines({ title, rows }: { title: string; rows: { componentName: string; amount: number }[] }) {
  return (
    <>
      <h3>{title}</h3>
      <Table rows={rows} empty="None." columns={[{ head: 'Component', cell: (l) => l.componentName }, { head: 'Amount', cell: (l) => rupees(l.amount) }]} />
    </>
  );
}

// PF, ESI and tax are not among the component lines, but the printed slip shows them.
const deductions = (s: Payslip) => [
  ...[
    { componentName: 'Provident fund', amount: s.pfEmployee },
    { componentName: 'ESI', amount: s.esiEmployee },
  ].filter((l) => l.amount > 0),
  ...s.deductions,
  ...(s.tds > 0 ? [{ componentName: 'Income tax (TDS)', amount: s.tds }] : []),
];

function PayrollSlip({ id }: { id: string }) {
  const q = useQuery({ queryKey: ['my-payslip', id], queryFn: () => payrollApi.myPayslip(id) });
  return (
    <Load q={q}>
      {(s) => (
        <>
          <div>{s.employeeName} · {s.employeeCode} · {fmt(s.designation)} · {fmt(s.department)}</div>
          <div>{s.payslipNumber} · days {s.daysInMonth} · paid {s.paidHalfDays / 2} · unpaid {s.lopHalfDays / 2}</div>
          <Lines title="Earnings" rows={s.earnings} />
          <Lines title="Deductions" rows={deductions(s)} />
          <div>Gross {rupees(s.grossEarnings)} · deductions {rupees(s.totalDeductions)}</div>
          <h2>Net pay {rupees(s.netPay)}</h2>
          <div className="muted">Paid by the company (not deducted): PF {rupees(s.pfEmployer)}, ESI {rupees(s.esiEmployer)}</div>
        </>
      )}
    </Load>
  );
}

export function SalarySlips() {
  const [year, setYear] = useState<number>();
  const [open, setOpen] = useState<MySlip | null>(null);
  const q = useQuery({ queryKey: ['my-slips', year], queryFn: () => mySlipsApi.list(year) });
  const save = (s: MySlip) => download(mySlipsApi.filePath(s.source, s.id), s.source === 'UPLOAD' ? safeDecode(s.title) : `${s.title}.pdf`);
  return (
    <Page title="My salary slips">
      <Load q={q}>
        {(d) => (
          <>
            <select aria-label="Year" value={year ?? ''} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : undefined)} style={{ marginBottom: 12 }}>
              <option value="">All years</option>
              {d.years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <Table<MySlip>
              rows={d.slips}
              empty="No salary slips yet."
              columns={[
                { head: 'Month', cell: (s) => new Date(`${s.periodMonth.slice(0, 7)}-01T00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) },
                { head: 'Slip', cell: (s) => safeDecode(s.title) },
                { head: 'Net pay', cell: (s) => rupees(s.netPay) },
                { head: 'Payment', cell: (s) => `${words(s.paymentState)}${s.paidOn ? ` · ${s.paidOn}` : ''}` },
                {
                  head: '',
                  cell: (s) => (
                    <div className="row">
                      <button onClick={() => setOpen(s)}>View</button>
                      <button onClick={() => save(s)}>Download</button>
                    </div>
                  ),
                },
              ]}
            />
          </>
        )}
      </Load>
      {open && (
        <Dialog title="Salary slip" onClose={() => setOpen(null)}>
          {open.source === 'PAYROLL' ? <PayrollSlip id={open.id} /> : <p>{safeDecode(open.title)} is an uploaded PDF. Download it to see the figures.</p>}
          <div>Payment: {words(open.paymentState)} · {open.paidOn ?? 'date not recorded'}</div>
          <button className="primary" onClick={() => save(open)}>Download PDF</button>
        </Dialog>
      )}
    </Page>
  );
}

export function MyDocuments() {
  const q = useQuery({ queryKey: ['my-documents'], queryFn: myDocumentsApi.list });
  const [sending, setSending] = useState<{ documentTypeId: string; replacesId?: string; name: string } | null>(null);
  return (
    <Page title="My documents">
      <Load q={q}>
        {(d) =>
          d.categories.length === 0 ? (
            <p className="muted">No document types yet.</p>
          ) : (
            d.categories.map((c) => (
              <div key={c.documentTypeId} style={{ marginBottom: 16 }}>
                <div className="row" style={{ marginBottom: 6 }}>
                  <h2 style={{ margin: 0 }}>{c.typeName}{c.mandatory ? ' *' : ''}</h2>
                  {c.canUpload && <button onClick={() => setSending({ documentTypeId: c.documentTypeId, name: c.typeName })}>Upload</button>}
                </div>
                {c.request && <p className="error">HR asked for this. {c.request.note}</p>}
                <Table<MyDocument>
                  rows={c.documents}
                  empty="Nothing uploaded."
                  columns={[
                    { head: 'File', cell: (x) => safeDecode(x.fileName) },
                    { head: 'Uploaded', cell: (x) => <>{fmt(x.uploadedAt)}{x.uploadedByMe ? '' : ' (by HR)'}</> },
                    { head: 'Review', cell: (x) => <>{words(x.reviewState)}<div className="error">{x.rejectionReason}</div><div className="muted">{x.hrComment}</div></> },
                    {
                      head: '',
                      cell: (x) => (
                        <div className="row">
                          <button onClick={() => download(myDocumentsApi.filePath(x.id), safeDecode(x.fileName))}>Download</button>
                          {x.canReplace && <button onClick={() => setSending({ documentTypeId: x.documentTypeId, replacesId: x.id, name: c.typeName })}>Replace</button>}
                        </div>
                      ),
                    },
                  ]}
                />
              </div>
            ))
          )
        }
      </Load>
      {sending && (
        <FormDialog
          title={`${sending.replacesId ? 'Replace' : 'Upload'} ${sending.name}`}
          submitLabel="Upload"
          fields={[{ name: 'file', label: 'PDF or image', type: 'file', accept: 'application/pdf,image/*', required: true }]}
          onSubmit={(v) => myDocumentsApi.upload({ documentTypeId: sending.documentTypeId, replacesId: sending.replacesId, file: v.file })}
          onClose={() => setSending(null)}
        />
      )}
    </Page>
  );
}

export function MyAssets() {
  const q = useQuery({ queryKey: ['assets', 'mine'], queryFn: assetsApi.mine });
  return (
    <Page title="My assets">
      <Load q={q}>
        {(rows) => (
          <Table
            rows={rows}
            empty="Nothing is issued to you."
            columns={[
              { head: 'Code', cell: (a) => a.assetCode },
              { head: 'Asset', cell: (a) => a.assetName },
              { head: 'Serial number', cell: (a) => fmt(a.serialNumber) },
              { head: 'State', cell: (a) => <>{words(a.assetState)}{a.serviceDue ? ' · service due' : ''}</> },
              { head: 'With you since', cell: (a) => fmt(a.currentHolder?.since) },
            ]}
          />
        )}
      </Load>
    </Page>
  );
}
