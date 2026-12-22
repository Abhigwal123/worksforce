import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { staffDocumentsApi } from '@/api/endpoints/documents';
import { employeesApi } from '@/api/endpoints/employees';
import { hrApi } from '@/api/endpoints/hr';
import { download, fmt, FormDialog, Load, Page, Pager, Table } from '@/ui';
import { nice, opts, Tabs, useRun, useStaff, useTab } from './shared';

const ACCEPT = 'image/*,application/pdf';

type Doc = { id: string; documentTypeName: string; fileName: string; reviewState?: string; verified?: boolean; rejectionReason?: string | null; hrComment?: string | null; uploadedAt: string };
const stateOf = (d: Doc) => d.reviewState ?? (d.verified ? 'VERIFIED' : 'PENDING');

/** Document rows with every HR action. `who` adds the employee column. */
function DocumentTable<T extends Doc>({ rows, who, paginate = true }: { rows: T[]; who?: (d: T) => string; paginate?: boolean }) {
  const run = useRun();
  const [replacing, setReplacing] = useState('');
  return (
    <>
      <Table paginate={paginate} rows={rows} empty="No documents." columns={[
        ...(who ? [{ head: 'Employee', cell: who }] : []),
        { head: 'Type', cell: (d) => d.documentTypeName },
        { head: 'File', cell: (d) => <button className="link" onClick={() => download(staffDocumentsApi.filePath(d.id), d.fileName)}>{d.fileName}</button> },
        { head: 'Uploaded', cell: (d) => fmt(d.uploadedAt) },
        { head: 'Review', cell: (d) => [nice(stateOf(d)), d.rejectionReason, d.hrComment && `Comment: ${d.hrComment}`].filter(Boolean).join(' · ') },
        { head: '', cell: (d) => (
          <div className="row">
            {stateOf(d) !== 'VERIFIED' && <button onClick={() => run.mutate(() => employeesApi.verifyDocument(d.id))}>Verify</button>}
            {stateOf(d) !== 'REJECTED' && (
              <button onClick={() => {
                const reason = window.prompt('Reason for rejecting')?.trim();
                if (reason) run.mutate(() => staffDocumentsApi.reject(d.id, reason));
              }}>Reject</button>
            )}
            <button onClick={() => {
              const comment = window.prompt('Comment (blank clears it)', d.hrComment ?? '');
              if (comment !== null) run.mutate(() => staffDocumentsApi.comment(d.id, comment.trim()));
            }}>Comment</button>
            <button onClick={() => setReplacing(d.id)}>Replace</button>
            <button className="danger" onClick={() => window.confirm(`Delete ${d.fileName}? This cannot be undone.`) && run.mutate(() => employeesApi.deleteDocument(d.id))}>Delete</button>
          </div>
        ) },
      ]} />
      {replacing && (
        <FormDialog title="Replace document" fields={[{ name: 'file', label: 'New file', type: 'file', accept: ACCEPT, required: true }]}
          onSubmit={(v) => staffDocumentsApi.replace(replacing, v.file)} onClose={() => setReplacing('')} />
      )}
    </>
  );
}

function useDocumentTypes() {
  const q = useQuery({ queryKey: ['document-types'], queryFn: () => hrApi.documentTypes(true) });
  return (q.data ?? []).map((t) => ({ value: t.id, label: t.typeName }));
}

function RequestList({ employeeId }: { employeeId?: string }) {
  const q = useQuery({ queryKey: ['document-requests', employeeId], queryFn: () => staffDocumentsApi.requests({ employeeId, state: 'OPEN' }) });
  const run = useRun();
  return (
    <Load q={q}>{(rows) => (
      <Table rows={rows} empty="No open requests." columns={[
        { head: 'Employee', cell: (r) => r.employeeName },
        { head: 'Document', cell: (r) => r.documentTypeName },
        { head: 'Note', cell: (r) => fmt(r.note) },
        { head: 'Requested', cell: (r) => <>{r.requestedByName} {fmt(r.requestedAt)}</> },
        { head: '', cell: (r) => <button onClick={() => window.confirm('Cancel this request?') && run.mutate(() => staffDocumentsApi.cancelRequest(r.id))}>Cancel request</button> },
      ]} />
    )}</Load>
  );
}

function RequestDialog({ employeeId, onClose }: { employeeId?: string; onClose: () => void }) {
  const types = useDocumentTypes();
  const staff = useStaff(!employeeId);
  return (
    <FormDialog title="Request a document" submitLabel="Request"
      fields={[
        ...(employeeId ? [] : [{ name: 'employeeId', label: 'Employee', type: 'select' as const, options: staff, required: true }]),
        { name: 'documentTypeId', label: 'Document type', type: 'select', options: types, required: true },
        { name: 'note', label: 'Note', type: 'textarea' },
      ]}
      onSubmit={(v) => staffDocumentsApi.request(employeeId ?? v.employeeId, { documentTypeId: v.documentTypeId, note: v.note })}
      onClose={onClose} />
  );
}

/** One employee's documents, used inside the employee record (needs EMPLOYEE.DOCUMENTS). */
export function EmployeeDocumentsSection({ employeeId }: { employeeId: string }) {
  const q = useQuery({ queryKey: ['documents', employeeId], queryFn: () => employeesApi.documents(employeeId) });
  const types = useDocumentTypes();
  const [dialog, setDialog] = useState<'' | 'upload' | 'request'>('');
  return (
    <>
      <div className="row">
        <button onClick={() => setDialog('upload')}>Upload document</button>
        <button onClick={() => setDialog('request')}>Request document</button>
      </div>
      <Load q={q}>{(rows) => <DocumentTable rows={rows} />}</Load>
      <h3>Open requests</h3>
      <RequestList employeeId={employeeId} />
      {dialog === 'upload' && (
        <FormDialog title="Upload document" submitLabel="Upload"
          fields={[
            { name: 'type', label: 'Document type', type: 'select', options: types, required: true },
            { name: 'file', label: 'File', type: 'file', accept: ACCEPT, required: true },
          ]}
          onSubmit={(v) => employeesApi.uploadDocument(employeeId, v.type, v.file)} onClose={() => setDialog('')} />
      )}
      {dialog === 'request' && <RequestDialog employeeId={employeeId} onClose={() => setDialog('')} />}
    </>
  );
}

export function EmployeeDocuments() {
  const tabs = ['Documents', 'Open requests'];
  const [tab, setTab] = useTab(tabs);
  const [filter, setFilter] = useState({ state: 'PENDING', typeId: '', employeeId: '' });
  const [page, setPage] = useState(0);
  const [requesting, setRequesting] = useState(false);
  const types = useDocumentTypes();
  const staff = useStaff();
  const q = useQuery({
    queryKey: ['staff-documents', filter, page],
    queryFn: () => staffDocumentsApi.list({
      state: (filter.state || undefined) as 'PENDING' | 'VERIFIED' | 'REJECTED' | undefined,
      documentTypeId: filter.typeId || undefined, employeeId: filter.employeeId || undefined, page, size: 20,
    }),
  });
  const select = (key: keyof typeof filter, all: string, options: { value: string; label: string }[]) => (
    <select aria-label={all} value={filter[key]} onChange={(e) => (setFilter({ ...filter, [key]: e.target.value }), setPage(0))}>
      <option value="">{all}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
  return (
    <Page title="Employee documents" actions={<button className="primary" onClick={() => setRequesting(true)}>Request document</button>}>
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === 'Open requests' ? <RequestList /> : (
        <>
          <div className="row">
            {select('state', 'All states', opts(['PENDING', 'VERIFIED', 'REJECTED']))}
            {select('typeId', 'All types', types)}
            {select('employeeId', 'All employees', staff)}
          </div>
          <Load q={q}>{(d) => (
            <>
              <DocumentTable paginate={false} rows={d.content} who={(x) => `${x.employeeName} (${x.employeeCode})`} />
              <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
            </>
          )}</Load>
        </>
      )}
      {requesting && <RequestDialog onClose={() => setRequesting(false)} />}
    </Page>
  );
}
