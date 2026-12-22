import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { itemsApi } from '@/api/endpoints/items';
import { ticketsApi } from '@/api/endpoints/tickets';
import { useCan, useSession } from '@/auth/store';
import { AppError } from '@/types/api';
import { TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES, type Ticket, type TicketCategory, type TicketPriority } from '@/types/ticket';
import { errorText, fmt, FormDialog, Load, Page, Pager, Table, today, useAction } from '@/ui';
import { Dialog, words } from './shared';

const people = (list: { id: string; name: string; roleName: string | null }[]) =>
  list.map((p) => ({ value: p.id, label: p.roleName ? `${p.name} · ${p.roleName}` : p.name }));

const useAssignees = (branchId: string) =>
  useQuery({ queryKey: ['tickets', 'assignees', branchId], queryFn: () => ticketsApi.eligibleAssignees(branchId), enabled: !!branchId });

function Raise({ onClose }: { onClose: () => void }) {
  const branches = useSession()!.branches;
  const can = useCan();
  const [v, setV] = useState({
    branchId: branches.length === 1 ? branches[0].id : '',
    assigneeId: '',
    title: '',
    description: '',
    category: 'OTHER' as TicketCategory,
    priority: 'NORMAL' as TicketPriority,
    workDate: today(),
    itemId: '',
  });
  const [term, setTerm] = useState('');
  const set = (patch: Partial<typeof v>) => setV((old) => ({ ...old, ...patch }));
  const who = useAssignees(v.branchId);
  const items = useQuery({ queryKey: ['tickets', 'items', term], queryFn: () => itemsApi.list({ term, size: 8 }), enabled: term.trim().length >= 2 });
  const save = useAction(
    () =>
      ticketsApi.raise({
        branchId: v.branchId,
        assigneeId: v.assigneeId,
        title: v.title.trim(),
        description: v.description.trim() || undefined,
        category: v.category,
        priority: v.priority,
        itemId: v.itemId || undefined,
        workDate: v.category === 'ATTENDANCE' ? v.workDate : undefined,
      }),
    onClose,
  );

  return (
    <div className="overlay">
      <form className="dialog" onSubmit={(e: FormEvent) => (e.preventDefault(), save.mutate())}>
        <h2>Raise a ticket</h2>
        <label>
          <span>Branch *</span>
          <select required value={v.branchId} onChange={(e) => set({ branchId: e.target.value, assigneeId: '' })}>
            <option value="">Select…</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.branchName}</option>)}
          </select>
        </label>
        <label>
          <span>Send to *</span>
          <select required value={v.assigneeId} disabled={!who.data} onChange={(e) => set({ assigneeId: e.target.value })}>
            <option value="">{v.branchId ? 'Select…' : 'Pick a branch first'}</option>
            {people(who.data ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        {who.error && <p className="error">{errorText(who.error)}</p>}
        {who.data?.length === 0 && <p className="error">No one can receive tickets at this branch.</p>}
        <label><span>Title *</span><input required value={v.title} onChange={(e) => set({ title: e.target.value })} /></label>
        <label><span>Details</span><textarea value={v.description} onChange={(e) => set({ description: e.target.value })} /></label>
        <label>
          <span>Category</span>
          <select value={v.category} onChange={(e) => set({ category: e.target.value as TicketCategory })}>
            {TICKET_CATEGORIES.map((c) => <option key={c} value={c}>{words(c)}</option>)}
          </select>
        </label>
        {v.category === 'ATTENDANCE' && (
          <label><span>Which day *</span><input type="date" required max={today()} value={v.workDate} onChange={(e) => set({ workDate: e.target.value })} /></label>
        )}
        <label>
          <span>Priority</span>
          <select value={v.priority} onChange={(e) => set({ priority: e.target.value as TicketPriority })}>
            {TICKET_PRIORITIES.map((p) => <option key={p} value={p}>{words(p)}</option>)}
          </select>
        </label>
        {can('ITEM.VIEW') && (
          <label>
            <span>About an item (optional)</span>
            <input value={term} placeholder="Search items" onChange={(e) => (setTerm(e.target.value), set({ itemId: '' }))} />
            {items.data && (
              <select value={v.itemId} onChange={(e) => set({ itemId: e.target.value })}>
                <option value="">No item</option>
                {items.data.content.map((i) => <option key={i.id} value={i.id}>{i.itemName} · {i.itemCode}</option>)}
              </select>
            )}
          </label>
        )}
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={save.isPending}>Raise</button>
        </div>
      </form>
    </div>
  );
}

function Actions({ ticket }: { ticket: Ticket }) {
  const [dialog, setDialog] = useState<'resolve' | 'reopen' | 'reassign' | null>(null);
  const [comment, setComment] = useState('');
  const close = useAction(() => ticketsApi.close(ticket.id));
  const addComment = useAction(() => ticketsApi.comment(ticket.id, comment.trim()), () => setComment(''));
  const who = useAssignees(dialog === 'reassign' ? ticket.branchId : '');
  const done = () => setDialog(null);

  return (
    <>
      <div className="row">
        {ticket.canClose && <button className="primary" disabled={close.isPending} onClick={() => close.mutate()}>Confirm done</button>}
        {ticket.canReopen && <button onClick={() => setDialog('reopen')}>Not fixed</button>}
        {ticket.canResolve && <button className="primary" onClick={() => setDialog('resolve')}>Resolve</button>}
        {ticket.canReassign && <button onClick={() => setDialog('reassign')}>Reassign</button>}
      </div>
      <h3>Comments</h3>
      {ticket.comments.map((c) => (
        <div key={c.id}>
          <span className="muted">{c.authorName ?? '—'} · {fmt(c.createdAt)}</span>
          <div style={{ whiteSpace: 'pre-wrap' }}>{c.body}</div>
        </div>
      ))}
      {ticket.canComment && (
        <>
          <textarea aria-label="Comment" value={comment} onChange={(e) => setComment(e.target.value)} />
          <div className="row end">
            <button disabled={!comment.trim() || addComment.isPending} onClick={() => addComment.mutate()}>Add comment</button>
          </div>
        </>
      )}
      {dialog === 'resolve' && (
        <FormDialog title="Resolve ticket" submitLabel="Resolve" fields={[{ name: 'text', label: 'What was done', type: 'textarea', required: true }]} onSubmit={(v) => ticketsApi.resolve(ticket.id, v.text)} onClose={done} />
      )}
      {dialog === 'reopen' && (
        <FormDialog title="Not fixed" submitLabel="Send back" fields={[{ name: 'text', label: 'Why', type: 'textarea', required: true }]} onSubmit={(v) => ticketsApi.reopen(ticket.id, v.text)} onClose={done} />
      )}
      {dialog === 'reassign' && (
        <FormDialog
          title="Reassign ticket"
          submitLabel="Reassign"
          fields={[
            { name: 'assigneeId', label: 'Send to', type: 'select', required: true, options: people(who.data ?? []) },
            { name: 'reason', label: 'Reason' },
          ]}
          onSubmit={(v) => ticketsApi.reassign(ticket.id, v.assigneeId, v.reason)}
          onClose={done}
        />
      )}
    </>
  );
}

function Detail({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['tickets', 'one', id], queryFn: () => ticketsApi.get(id) });
  return (
    <Dialog title="Ticket" onClose={onClose}>
      {q.error instanceof AppError && q.error.status === 404 ? (
        <p className="error">Ticket not found.</p>
      ) : (
        <Load q={q}>
          {(t) => (
            <>
              <h2>{t.ticketNumber} · {t.title}</h2>
              <span className="muted">{words(t.ticketStatus)} · {words(t.priority)} · {words(t.category)}</span>
              {t.description && <div style={{ whiteSpace: 'pre-wrap' }}>{t.description}</div>}
              <div>
                <div>Raised by {t.raisedByName ?? 'System'} · {fmt(t.raisedAt)}</div>
                <div>Branch: {fmt(t.branchName)}</div>
                {t.itemName && <div>Item: {t.itemName} ({t.itemCode})</div>}
                {t.attendanceWorkDate && <div>About: {t.attendanceUserName ?? '—'} · {t.attendanceWorkDate}</div>}
                <div>With: {t.assignees.map((a) => a.name).join(', ') || 'No one'}</div>
                <div>
                  Escalation level: {t.escalationLevel}
                  {!t.escalationEnded && t.escalatesAt && t.ticketStatus !== 'CLOSED' ? <> · escalates {fmt(t.escalatesAt)}</> : null}
                </div>
                {t.resolution && (
                  <div>
                    Resolution: {t.resolution} <span className="muted">{t.resolvedByName} {t.resolvedAt ? fmt(t.resolvedAt) : null}</span>
                  </div>
                )}
              </div>
              <Actions ticket={t} />
              <h3>History</h3>
              {t.events.map((e, i) => (
                <div key={i} className="muted">{fmt(e.occurredAt)} · {words(e.type)}{e.actorName ? ` · ${e.actorName}` : ''}{e.detail ? ` · ${e.detail}` : ''}</div>
              ))}
            </>
          )}
        </Load>
      )}
    </Dialog>
  );
}

export function Tickets() {
  const can = useCan();
  const userId = useSession()!.userId;
  const [params, setParams] = useSearchParams();
  const openId = params.get('id');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [view, setView] = useState<'all' | 'mine' | 'assigned'>('all');
  const [page, setPage] = useState(0);
  const [raising, setRaising] = useState(false);
  const q = useQuery({
    queryKey: ['tickets', 'list', status, category, page],
    queryFn: () => ticketsApi.list({ status: status || undefined, category: category || undefined, page, size: 20 }),
  });

  return (
    <Page title="Tickets" actions={can('TICKET.CREATE') && <button className="primary" onClick={() => setRaising(true)}>Raise ticket</button>}>
      <div className="tabs">
        {([['all', 'All'], ['mine', 'Raised by me'], ['assigned', 'With me']] as const).map(([k, label]) => (
          <button key={k} className={view === k ? 'active' : ''} onClick={() => setView(k)}>{label}</button>
        ))}
        <select aria-label="Status" value={status} onChange={(e) => (setStatus(e.target.value), setPage(0))}>
          <option value="">All statuses</option>
          {TICKET_STATUSES.map((s) => <option key={s} value={s}>{words(s)}</option>)}
        </select>
        <select aria-label="Category" value={category} onChange={(e) => (setCategory(e.target.value), setPage(0))}>
          <option value="">All categories</option>
          {TICKET_CATEGORIES.map((s) => <option key={s} value={s}>{words(s)}</option>)}
        </select>
      </div>
      <Load q={q}>
        {(d) => {
          let rows = d.content.filter((t) => (view === 'mine' ? t.raisedById === userId : view === 'assigned' ? t.assignees.some((a) => a.id === userId) : true));
          if (view === 'assigned') rows = [...rows].sort((a, b) => (a.escalatesAt ?? '9999').localeCompare(b.escalatesAt ?? '9999'));
          const waiting = d.content.filter((t) => t.ticketStatus === 'RESOLVED' && t.raisedById === userId).length;
          return (
            <>
              {waiting > 0 && <p>{waiting} resolved ticket(s) waiting for your confirmation.</p>}
              <Table<Ticket> paginate={false}
                rows={rows}
                empty="No tickets."
                columns={[
                  { head: 'Ticket', cell: (t) => <button className="link" onClick={() => setParams({ id: t.id })}>{t.ticketNumber} · {t.title}</button> },
                  { head: 'Status', cell: (t) => words(t.ticketStatus) },
                  { head: 'Priority', cell: (t) => words(t.priority) },
                  { head: 'Category', cell: (t) => words(t.category) },
                  { head: 'Branch', cell: (t) => fmt(t.branchName) },
                  { head: 'With', cell: (t) => t.assignees.map((a) => a.name).join(', ') || 'No one' },
                  { head: 'Raised', cell: (t) => fmt(t.raisedAt) },
                ]}
              />
              <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
            </>
          );
        }}
      </Load>
      {raising && <Raise onClose={() => setRaising(false)} />}
      {openId && <Detail id={openId} onClose={() => setParams({})} />}
    </Page>
  );
}
