import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { uploadsApi } from '@/api/endpoints/uploads';
import { download, fmt, Load, Page, Pager, Table, useAction } from '@/ui';
import type { UploadBatch, UploadPreview, UploadRow, UploadTarget } from '@/types/upload';
import { AMOUNTS, rupees } from './money';

const fileName = (name: string) => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
};

function changeText(r: UploadRow) {
  return AMOUNTS.filter((a) => r.changes && a.key in r.changes).map((a) => {
    const c = r.changes![a.key]!;
    return <div key={a.key}>{a.label}: {c.old !== c.new && 'old' in c ? `${rupees(c.old)} → ` : ''}{rupees(c.new)}</div>;
  });
}

function Rows({ rows, errors }: { rows: UploadRow[]; errors?: boolean }) {
  const hasChanges = rows.some((r) => r.changes);
  // With a change list the raw amount cells only repeat it.
  const columns = Object.keys(rows[0]?.values ?? {}).filter((c) => !hasChanges || !AMOUNTS.some((a) => a.key === c));
  return (
    <Table
      rows={rows}
      columns={[
        { head: 'Row', cell: (r) => r.rowNumber },
        errors
          ? { head: 'Problem', cell: (r) => <span className="error">{r.errorMessage}</span> }
          : { head: 'Type', cell: (r) => (r.existing ? 'Update' : 'New') },
        ...(hasChanges ? [{ head: 'Price changes', cell: changeText }] : []),
        ...columns.map((c) => ({ head: c, cell: (r: UploadRow) => fmt(r.values[c]) })),
      ]}
    />
  );
}

/** Template → upload → preview → confirm or reject, plus past uploads. */
export function BulkUpload({ target, title, onBack }: { target: UploadTarget; title: string; onBack: () => void }) {
  const [preview, setPreview] = useState<UploadPreview | null>(null);
  const [done, setDone] = useState<UploadBatch | null>(null);
  const [page, setPage] = useState(0);
  const history = useQuery({ queryKey: ['uploads', target, page], queryFn: () => uploadsApi.history(target, page, 10) });
  const upload = useAction((f: File) => uploadsApi.upload(target, f), (p) => (setDone(null), setPreview(p)));
  const confirm = useAction((id: string) => uploadsApi.confirm(id), (b) => (setPreview(null), setDone(b)));
  const reject = useAction((id: string) => uploadsApi.reject(id), () => setPreview(null));
  const busy = upload.isPending || confirm.isPending || reject.isPending;
  const batch = preview?.batch;

  return (
    <Page
      title={title}
      actions={
        <>
          <button onClick={onBack} disabled={busy}>Back</button>
          <button onClick={() => void download(uploadsApi.templatePath(target), `${target.toLowerCase()}-template.xlsx`)}>Download template</button>
        </>
      }
    >
      <p>
        <input type="file" accept=".xlsx,.xls" aria-label="Excel file" disabled={busy} onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload.mutate(f);
          e.target.value = '';
        }} />
      </p>
      <p className="muted">Nothing is saved until you confirm the preview.{target === 'PRICE' ? ' Confirming a new price ends the live one.' : ''}</p>
      {busy && <p className="muted">Working…</p>}
      {done && (
        <p>
          Saved from {fileName(done.fileName)}: {done.createdCount ?? 0} added, {done.updatedCount ?? 0} updated
          {done.pendingApprovalCount ? `, ${done.pendingApprovalCount} sent for approval` : ''}.
        </p>
      )}
      {preview && batch && (
        <div>
          <h2>{fileName(batch.fileName)}: {batch.totalRows} rows, {batch.validRows} ready, {batch.invalidRows} with problems</h2>
          {batch.failureReason && <p className="error">{batch.failureReason}</p>}
          {preview.errorRows.length > 0 && (
            <>
              <h3>Rows to fix (these are skipped)</h3>
              <Rows rows={preview.errorRows} errors />
            </>
          )}
          {preview.sampleValidRows.length > 0 && (
            <>
              <h3>Ready to save ({preview.sampleValidRows.length} of {batch.validRows} shown)</h3>
              <Rows rows={preview.sampleValidRows} />
            </>
          )}
          <p className="row">
            <button className="primary" disabled={busy || !batch.canConfirm} onClick={() => confirm.mutate(batch.id)}>Confirm</button>
            <button className="danger" disabled={busy} onClick={() => window.confirm('Discard this upload?') && reject.mutate(batch.id)}>Reject</button>
          </p>
        </div>
      )}
      <h3>Past uploads</h3>
      <Load q={history}>
        {(d) => (
          <>
            <Table paginate={false}
              rows={d.content}
              empty="No uploads yet."
              columns={[
                { head: 'File', cell: (b) => <>{fileName(b.fileName)}{b.failureReason && <div className="muted">{b.failureReason}</div>}</> },
                { head: 'State', cell: (b) => b.uploadState },
                { head: 'Rows / ready / problems', cell: (b) => `${b.totalRows} / ${b.validRows} / ${b.invalidRows}` },
                { head: 'Added / updated', cell: (b) => (b.createdCount === null && b.updatedCount === null ? '—' : `${b.createdCount ?? 0} / ${b.updatedCount ?? 0}`) },
                { head: 'By', cell: (b) => fmt(b.uploadedByName) },
                { head: 'At', cell: (b) => fmt(b.uploadedAt) },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
    </Page>
  );
}
