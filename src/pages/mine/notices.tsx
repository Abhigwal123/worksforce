import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { noticesApi } from '@/api/endpoints/notices';
import { useCan } from '@/auth/store';
import type { Notice, NoticeBody } from '@/types/engagementFeed';
import { errorText, fmt, FormDialog, Load, Page, Pager, Table, useAction, type Field } from '@/ui';
import { Dialog, words } from './shared';

const FIELDS: Field[] = [
  { name: 'title', label: 'Title', required: true },
  { name: 'body', label: 'Message', type: 'textarea', required: true },
  { name: 'pinned', label: 'Pinned', type: 'checkbox' },
  { name: 'publishFrom', label: 'Show from (blank = now)', type: 'date' },
  { name: 'expiresOn', label: 'Expires on (blank = until removed)', type: 'date' },
];

function NoticeDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const can = useCan();
  const manage = can('NOTICE.CREATE') || can('NOTICE.UPDATE');
  const qc = useQueryClient();
  // Opening a notice marks it read.
  const q = useQuery({
    queryKey: ['notices', 'detail', id],
    queryFn: async () => {
      const n = await noticesApi.get(id);
      if (!n.read) {
        await noticesApi.markRead(id).catch(() => undefined);
        void qc.invalidateQueries({ queryKey: ['notices', 'unread'] });
        void qc.invalidateQueries({ queryKey: ['notices', 'list'] });
      }
      return n;
    },
  });
  const attach = useAction((file: File) => {
    if (file.size > 10 * 1024 * 1024) return Promise.reject(new Error('Files must be 10 MB or smaller.'));
    return noticesApi.attach(id, file);
  });
  const detach = useAction((attachmentId: string) => noticesApi.detach(attachmentId));

  // Attachment links expire, so read a fresh one. The tab is opened before the wait or the browser blocks it.
  const open = async (attachmentId: string) => {
    const tab = window.open('', '_blank');
    try {
      const url = (await noticesApi.get(id)).attachments.find((a) => a.id === attachmentId)?.downloadUrl;
      if (!url) throw new Error('The file link is not available.');
      if (tab) tab.location.href = url;
    } catch (e) {
      tab?.close();
      window.alert(errorText(e));
    }
  };

  return (
    <Dialog title="Notice" onClose={onClose}>
      <Load q={q}>
        {(n) => (
          <>
            <h2>{n.title}</h2>
            <span className="muted">{n.publishedByName ?? '—'} · {fmt(n.publishedAt)}</span>
            <div style={{ whiteSpace: 'pre-wrap' }}>{n.body}</div>
            {n.attachments.map((a) => (
              <div key={a.id} className="row">
                <button className="link" onClick={() => open(a.id)}>{a.fileName}</button>
                {manage && <button className="danger" disabled={detach.isPending} onClick={() => window.confirm('Delete this file?') && detach.mutate(a.id)}>Delete file</button>}
              </div>
            ))}
            {manage && (
              <label>
                <span>{attach.isPending ? 'Uploading…' : 'Attach a PDF or image (10 MB)'}</span>
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  disabled={attach.isPending}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) attach.mutate(file);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
            {manage && n.readCount !== null && (
              <span className="muted">Read by {n.readCount}{n.readBy.length ? `: ${n.readBy.map((r) => r.userName ?? '—').join(', ')}` : ''}</span>
            )}
          </>
        )}
      </Load>
    </Dialog>
  );
}

export function Notices() {
  const can = useCan();
  const manage = can('NOTICE.CREATE') || can('NOTICE.UPDATE') || can('NOTICE.DELETE');
  const [all, setAll] = useState(false);
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Notice | 'new' | null>(null);
  const q = useQuery({ queryKey: ['notices', 'list', all, page], queryFn: () => (all ? noticesApi.all : noticesApi.board)(page, 20) });
  const unread = useQuery({ queryKey: ['notices', 'unread'], queryFn: noticesApi.unreadCount }).data;
  const remove = useAction((id: string) => noticesApi.remove(id));

  return (
    <Page
      title="Notice board"
      actions={
        <>
          {!!unread && <span className="muted">{unread} unread</span>}
          {can('NOTICE.CREATE') && <button className="primary" onClick={() => setEditing('new')}>New notice</button>}
        </>
      }
    >
      {manage && (
        <div className="tabs">
          <button className={all ? '' : 'active'} onClick={() => (setAll(false), setPage(0))}>Board</button>
          <button className={all ? 'active' : ''} onClick={() => (setAll(true), setPage(0))}>Everything</button>
        </div>
      )}
      <Load q={q}>
        {(d) => (
          <>
            <Table<Notice> paginate={false}
              rows={d.content}
              empty="No notices."
              columns={[
                {
                  head: 'Notice',
                  cell: (n) => (
                    <button className="link" onClick={() => setOpenId(n.id)}>
                      {n.pinned ? '📌 ' : ''}{n.read ? n.title : <b>● {n.title}</b>}{n.attachments.length ? ` (${n.attachments.length} file)` : ''}
                    </button>
                  ),
                },
                { head: 'Published', cell: (n) => fmt(n.publishedAt) },
                { head: 'By', cell: (n) => fmt(n.publishedByName) },
                ...(all ? [{ head: 'State', cell: (n: Notice) => words(n.visibility) }] : []),
                {
                  head: '',
                  cell: (n) => (
                    <div className="row">
                      {can('NOTICE.UPDATE') && <button onClick={() => setEditing(n)}>Edit</button>}
                      {can('NOTICE.DELETE') && <button className="danger" onClick={() => window.confirm(`Take down "${n.title}"?`) && remove.mutate(n.id)}>Delete</button>}
                    </div>
                  ),
                },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
      {editing && (
        <FormDialog
          title={editing === 'new' ? 'New notice' : 'Edit notice'}
          fields={FIELDS}
          initial={
            editing === 'new'
              ? {}
              : { title: editing.title, body: editing.body, pinned: editing.pinned, publishFrom: editing.publishFrom?.slice(0, 10), expiresOn: editing.expiresOn?.slice(0, 10) }
          }
          onSubmit={async (v) => {
            if (editing === 'new') {
              const made = await noticesApi.create(v as NoticeBody);
              setOpenId(made.id); // files can be attached now
            } else await noticesApi.update(editing.id, v as NoticeBody);
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {openId && <NoticeDetail id={openId} onClose={() => setOpenId(null)} />}
    </Page>
  );
}
