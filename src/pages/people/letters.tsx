import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { lettersApi } from '@/api/endpoints/letters';
import { useCan } from '@/auth/store';
import type { IssuedLetter, IssueLetterBody, LetterType } from '@/types/employee';
import { fmt, FormDialog, Load, Page, Pager, Table } from '@/ui';
import { money, nice, open, opts, paise, useRun, useStaff } from './shared';

const TYPES = ['OFFER', 'EXPERIENCE', 'RELIEVING'];

export function IssueLetter({ employeeId, onClose }: { employeeId?: string; onClose: () => void }) {
  const staff = useStaff(!employeeId);
  return (
    <FormDialog title="Issue letter" submitLabel="Issue" initial={{ sendEmail: true }}
      fields={[
        { name: 'letterType', label: 'Type', type: 'select', options: opts(TYPES), required: true },
        ...(employeeId ? [] : [{ name: 'employeeId', label: 'Employee (needed for experience / relieving)', type: 'select' as const, options: staff }]),
        { name: 'recipientName', label: 'Recipient name (blank = from record)' },
        { name: 'recipientEmail', label: 'Recipient email', type: 'email' },
        { name: 'designation', label: 'Designation' },
        { name: 'salary', label: 'Annual salary (₹)', type: 'number' },
        { name: 'joiningDate', label: 'Joining date', type: 'date' },
        { name: 'lastWorkingDate', label: 'Last working date', type: 'date' },
        { name: 'sendEmail', label: 'Email it', type: 'checkbox' },
      ]}
      onSubmit={async (v) => {
        const body = { ...v, employeeId: employeeId ?? v.employeeId, salary: v.salary == null ? undefined : paise(v.salary) } as IssueLetterBody;
        if (body.letterType !== 'OFFER' && !body.employeeId) throw new Error('Choose an employee for this letter.');
        await lettersApi.issue(body);
      }}
      onClose={onClose} />
  );
}

export function LetterTable({ rows, paginate = true }: { rows: IssuedLetter[]; paginate?: boolean }) {
  const can = useCan();
  const run = useRun();
  return (
    <Table paginate={paginate} rows={rows} empty="No letters." columns={[
      { head: 'Number', cell: (l) => l.letterNumber },
      { head: 'Type', cell: (l) => nice(l.letterType) },
      { head: 'Recipient', cell: (l) => l.recipientName },
      { head: 'Designation', cell: (l) => fmt(l.designation) },
      { head: 'Salary', cell: (l) => money(l.salary) },
      { head: 'Issued', cell: (l) => <>{fmt(l.issuedAt)} {l.issuedByName}</> },
      { head: 'Email', cell: (l) => (l.emailSent ? 'Sent' : l.emailError ? `Failed: ${l.emailError}` : l.recipientEmail ? 'Not sent' : 'No address') },
      { head: '', cell: (l) => (
        <div className="row">
          <button onClick={() => run.mutate(async () => open(await lettersApi.downloadUrl(l.id)))}>Download</button>
          {can('LETTER.ISSUE') && l.recipientEmail && <button onClick={() => window.confirm(`Email this letter to ${l.recipientEmail}?`) && run.mutate(() => lettersApi.resend(l.id))}>Resend email</button>}
        </div>
      ) },
    ]} />
  );
}

export function Letters() {
  const can = useCan();
  const [term, setTerm] = useState('');
  const [type, setType] = useState('');
  const [email, setEmail] = useState('');
  const [page, setPage] = useState(0);
  const [issuing, setIssuing] = useState(false);
  const q = useQuery({
    queryKey: ['letters', term, type, email, page],
    queryFn: () => lettersApi.list({ term: term || undefined, letterType: (type || undefined) as LetterType | undefined, emailSent: email ? email === 'sent' : undefined, page, size: 20 }),
  });
  return (
    <Page title="Letters" actions={can('LETTER.ISSUE') && <button className="primary" onClick={() => setIssuing(true)}>Issue letter</button>}>
      <div className="row">
        <input placeholder="Number or recipient" value={term} onChange={(e) => (setTerm(e.target.value), setPage(0))} />
        <select aria-label="Type" value={type} onChange={(e) => (setType(e.target.value), setPage(0))}>
          <option value="">All types</option>
          {TYPES.map((t) => <option key={t} value={t}>{nice(t)}</option>)}
        </select>
        <select aria-label="Email" value={email} onChange={(e) => (setEmail(e.target.value), setPage(0))}>
          <option value="">Any email state</option>
          <option value="sent">Sent</option>
          <option value="unsent">Not delivered</option>
        </select>
      </div>
      <Load q={q}>{(d) => (
        <>
          <LetterTable paginate={false} rows={d.content} />
          <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
        </>
      )}</Load>
      {issuing && <IssueLetter onClose={() => setIssuing(false)} />}
    </Page>
  );
}
