import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { uploadsApi } from '@/api/endpoints/uploads';
import type { UploadPreview, UploadRow, UploadTarget } from '@/types/upload';
import { download, fmt, Load, Pager, Table, useAction } from '@/ui';
import { Modal } from './common';

function Rows({ rows }: { rows: UploadRow[] }) {
  return (
    <Table
      rows={rows}
      columns={[
        { head: 'Row', cell: (r) => r.rowNumber },
        ...Object.keys(rows[0]?.values ?? {}).map((k) => ({ head: k, cell: (r: UploadRow) => fmt(r.values[k]) })),
        { head: 'Result', cell: (r) => (r.rowValid ? (r.existing ? 'Update' : 'New') : <span className="error">{r.errorMessage}</span>) },
      ]}
    />
  );
}

/** Template → upload → preview → confirm or reject, plus past uploads. */
function UploadDialog({ target, title, onClose }: { target: UploadTarget; title: string; onClose: () => void }) {
  const [preview, setPreview] = useState<UploadPreview | null>(null);
  const [done, setDone] = useState('');
  const [page, setPage] = useState(0);
  const history = useQuery({ queryKey: ['co', 'uploads', target, page], queryFn: () => uploadsApi.history(target, page, 10) });
  const upload = useAction((f: File) => uploadsApi.upload(target, f), (p) => (setDone(''), setPreview(p)));
  const confirm = useAction((id: string) => uploadsApi.confirm(id), (b) => {
    setPreview(null);
    setDone(`${b.fileName}: ${b.createdCount ?? 0} added, ${b.updatedCount ?? 0} updated.`);
  });
  const reject = useAction((id: string) => uploadsApi.reject(id), () => (setPreview(null), setDone('Upload discarded.')));
  const busy = upload.isPending || confirm.isPending || reject.isPending;

  return (
    <Modal title={title} onClose={onClose}>
      <div className="row">
        <button onClick={() => download(uploadsApi.templatePath(target), `${target.toLowerCase()}-template.xlsx`)}>Download template</button>
        <input type="file" accept=".xlsx,.xls" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ''; }} />
      </div>
      {busy && <p className="muted">Working… large files take a while.</p>}
      {done && <p>{done}</p>}
      {preview && (
        <>
          <p>{preview.batch.totalRows} rows · {preview.batch.validRows} ready · {preview.batch.invalidRows} with problems</p>
          {preview.batch.failureReason && <p className="error">{preview.batch.failureReason}</p>}
          {preview.errorRows.length > 0 && <><h3>Rows to fix (they are skipped)</h3><Rows rows={preview.errorRows} /></>}
          {preview.sampleValidRows.length > 0 && <><h3>Ready to save (first {preview.sampleValidRows.length})</h3><Rows rows={preview.sampleValidRows} /></>}
          <div className="row">
            <button className="primary" disabled={busy || !preview.batch.canConfirm} onClick={() => confirm.mutate(preview.batch.id)}>Confirm</button>
            <button className="danger" disabled={busy} onClick={() => window.confirm('Discard this upload?') && reject.mutate(preview.batch.id)}>Reject</button>
          </div>
        </>
      )}
      <h3>Past uploads</h3>
      <Load q={history}>
        {(h) => (
          <>
            <Table paginate={false}
              rows={h.content}
              columns={[
                { head: 'File', cell: (b) => b.fileName },
                { head: 'When', cell: (b) => fmt(b.uploadedAt) },
                { head: 'By', cell: (b) => fmt(b.uploadedByName) },
                { head: 'State', cell: (b) => b.failureReason ?? b.uploadState },
                { head: 'Ready / problems', cell: (b) => `${b.validRows} / ${b.invalidRows}` },
              ]}
            />
            <Pager page={page} totalPages={h.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
    </Modal>
  );
}

export function UploadButton(props: { target: UploadTarget; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>{props.label}</button>
      {open && <UploadDialog target={props.target} title={props.label} onClose={() => setOpen(false)} />}
    </>
  );
}
