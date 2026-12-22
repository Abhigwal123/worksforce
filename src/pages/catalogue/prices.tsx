import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { itemsApi } from '@/api/endpoints/items';
import { useCan } from '@/auth/store';
import { AppError } from '@/types/api';
import { errorText, fmt, Load, Page, Pager, Table, useAction } from '@/ui';
import type { PriceBody, PriceChange, PriceChangeState, PriceView } from '@/types/item';
import { AMOUNTS, rupees, toPaise, type AmountKey } from './money';
import { BulkUpload } from './upload';

type Picked = { id: string; code: string; name: string };

const toLocal = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Items among `ids` with a waiting price inside [from, to): saving cancels it on the server. */
async function scheduledClashes(ids: string[], from: string, to: string, ownId?: string) {
  const start = from ? Date.parse(from) : Date.now();
  const end = to ? Date.parse(to) : Infinity;
  const clashing = new Set<string>();
  for (let page = 0; ; page++) {
    const rows = await itemsApi.scheduledPrices(page, 100);
    for (const p of rows.content) {
      const begins = Date.parse(p.effectiveFrom);
      if (p.id !== ownId && ids.includes(p.itemId) && begins >= start && begins < end) clashing.add(p.itemId);
    }
    if (rows.last) return clashing;
  }
}

/** Set a price on one or many items, or edit one that has not started (`price`). */
export function PriceDialog({ price, item, onClose }: { price?: PriceView; item?: Picked; onClose: () => void }) {
  const can = useCan();
  const amounts = AMOUNTS.filter((a) => can(a.perm));
  const [items, setItems] = useState<Picked[]>(price ? [{ id: price.itemId, code: price.itemCode, name: price.itemName }] : item ? [item] : []);
  const [values, setValues] = useState<Partial<Record<AmountKey, string>>>(() =>
    Object.fromEntries(AMOUNTS.map((a) => [a.key, price?.[a.key] == null ? '' : String(price[a.key]! / 100)])),
  );
  const [scheme, setScheme] = useState(price?.schemeLabel ?? '');
  const [reason, setReason] = useState(price?.reason ?? '');
  const [from, setFrom] = useState(price ? toLocal(price.effectiveFrom) : '');
  const [to, setTo] = useState(price && !price.openEnded ? toLocal(price.effectiveTo) : '');
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [warning, setWarning] = useState<string | null>(null);
  const found = useQuery({ queryKey: ['items', 'pick', search], queryFn: () => itemsApi.list({ term: search, activeOnly: true, size: 10 }), enabled: !!search });
  const pick = (next: Picked[]) => (setItems(next), setWarning(null));

  const save = useAction(
    async () => {
      if (!items.length) throw new Error('Pick at least one item.');
      // MOP is optional: left blank, the item keeps the one it has. A hidden amount is never sent.
      const money: Partial<Record<AmountKey, number>> = {};
      for (const a of amounts) {
        const text = (values[a.key] ?? '').trim();
        if (a.key === 'mopPrice' && !text) continue;
        const p = toPaise(text);
        if (p === null) throw new Error(`Enter a valid amount for ${a.label}.`);
        money[a.key] = p;
      }
      // First press checks what this would end or cancel; a second press saves.
      if (warning === null) {
        const live = price
          ? []
          : await Promise.all(
              items.map((i) =>
                itemsApi.price(i.id).then(
                  () => i.name,
                  (e) => {
                    if (e instanceof AppError && e.status === 404) return null;
                    throw e;
                  },
                ),
              ),
            );
        const scheduled = await scheduledClashes(items.map((i) => i.id), from, to, price?.id);
        const ended = live.filter(Boolean).join(', ');
        const cancelled = items.filter((i) => scheduled.has(i.id)).map((i) => i.name).join(', ');
        const text = [ended && `The live price will be ended for: ${ended}.`, cancelled && `A scheduled price will be cancelled for: ${cancelled}.`].filter(Boolean).join(' ');
        if (text) {
          setWarning(text);
          return null;
        }
      }
      // An untouched date keeps its exact value: the input only holds minutes.
      const when = (value: string, was?: string) => (!value ? undefined : was && value === toLocal(was) ? was : new Date(value).toISOString());
      const body: PriceBody = {
        itemIds: items.map((i) => i.id),
        ...money,
        schemeLabel: scheme.trim() || undefined,
        effectiveFrom: when(from, price?.effectiveFrom),
        effectiveTo: when(to, price && !price.openEnded ? price.effectiveTo : undefined),
        reason: reason.trim() || undefined,
      };
      return price ? itemsApi.updatePrice(price.id, body) : itemsApi.setPrice(body);
    },
    (result) => {
      if (result === null) return;
      // An empty list means the change is waiting for an approver.
      if (!price && Array.isArray(result) && !result.length) window.alert('Sent for approval. Nothing has changed yet.');
      onClose();
    },
  );

  return (
    <div className="overlay">
      <form className="dialog" onSubmit={(e: FormEvent) => (e.preventDefault(), save.mutate())}>
        <h2>{price ? 'Edit scheduled price' : 'Set price'}</h2>
        {items.map((i) => (
          <div key={i.id} className="row">
            <span>{i.name} · {i.code}</span>
            {!price && <button type="button" className="link" onClick={() => pick(items.filter((x) => x.id !== i.id))}>Remove</button>}
          </div>
        ))}
        {!price && (
          <>
            <div className="row">
              <input aria-label="Find item" placeholder="Find item by name or code" value={term} onChange={(e) => setTerm(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), setSearch(term.trim()))} />
              <button type="button" onClick={() => setSearch(term.trim())}>Find</button>
            </div>
            {search && found.error ? <p className="error">{errorText(found.error)}</p> : null}
            {found.data?.content.filter((r) => !items.some((i) => i.id === r.id)).map((r) => (
              <button type="button" key={r.id} className="link" onClick={() => pick([...items, { id: r.id, code: r.itemCode, name: r.itemName }])}>+ {r.itemName} · {r.itemCode}</button>
            ))}
          </>
        )}
        {amounts.map((a) => (
          <label key={a.key}>
            <span>{a.label} (₹){a.key === 'mopPrice' ? '' : ' *'}</span>
            <input inputMode="decimal" value={values[a.key] ?? ''} onChange={(e) => setValues({ ...values, [a.key]: e.target.value })} />
          </label>
        ))}
        <label><span>Scheme</span><input maxLength={120} value={scheme} onChange={(e) => setScheme(e.target.value)} /></label>
        <label><span>Effective from (blank = now)</span><input type="datetime-local" value={from} onChange={(e) => (setFrom(e.target.value), setWarning(null))} /></label>
        <label><span>Effective to (blank = until further notice)</span><input type="datetime-local" value={to} onChange={(e) => (setTo(e.target.value), setWarning(null))} /></label>
        <label><span>Reason</span><input maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        {warning && <p className="error">{warning}</p>}
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : warning ? 'Yes, set it' : 'Save'}</button>
        </div>
      </form>
    </div>
  );
}

/** Edit / cancel, for a price that has not started. Neither is held for approval, so both need PRICE.APPROVE. */
export function ScheduledActions({ price, onEdit }: { price: PriceView; onEdit: () => void }) {
  const can = useCan();
  const cancel = useAction(() => itemsApi.cancelPrice(price.id));
  if (!price.scheduled || !can('PRICE.APPROVE')) return null;
  return (
    <div className="row">
      {can('PRICE.UPDATE') && <button onClick={onEdit}>Edit</button>}
      {can('PRICE.DELETE') && (
        <button className="danger" disabled={cancel.isPending} onClick={() => window.confirm('Cancel this scheduled price?') && cancel.mutate()}>Cancel price</button>
      )}
    </div>
  );
}

export function ScheduledPage() {
  const can = useCan();
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<PriceView | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const q = useQuery({ queryKey: ['prices', 'scheduled', page], queryFn: () => itemsApi.scheduledPrices(page, 20) });
  if (importing) return <BulkUpload target="PRICE" title="Import prices" onBack={() => setImporting(false)} />;

  return (
    <Page
      title="Scheduled prices"
      actions={can('PRICE.CREATE') && (
        <>
          <button onClick={() => setImporting(true)}>Import from Excel</button>
          <button className="primary" onClick={() => setEditing('new')}>Set price</button>
        </>
      )}
    >
      <p className="muted">Prices that have not started. Live prices are on each item.</p>
      <Load q={q}>
        {(d) => (
          <>
            <Table paginate={false}
              rows={d.content}
              empty="No scheduled prices."
              columns={[
                { head: 'Item', cell: (p) => <>{p.itemName}<div className="muted">{p.itemCode}</div></> },
                {
                  head: 'Amounts',
                  cell: (p) => (
                    <>
                      {AMOUNTS.filter((a) => a.key in p && p[a.key] != null).map((a) => <div key={a.key}>{a.label}: {rupees(p[a.key])}</div>)}
                      {'margin' in p && p.margin != null && <div>Margin: {rupees(p.margin)}{'marginPercentOfSellingPrice' in p ? ` (${p.marginPercentOfSellingPrice}%)` : ''}</div>}
                    </>
                  ),
                },
                { head: 'Scheme', cell: (p) => fmt(p.schemeLabel) },
                { head: 'From', cell: (p) => fmt(p.effectiveFrom) },
                { head: 'To', cell: (p) => (p.openEnded ? 'Until further notice' : fmt(p.effectiveTo)) },
                { head: '', cell: (p) => <ScheduledActions price={p} onEdit={() => setEditing(p)} /> },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
      {editing && <PriceDialog price={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </Page>
  );
}

/** What approving would change, one line each. */
function changeLines(p: PriceChange, seesAll: boolean): string[] {
  const lines: string[] = AMOUNTS.filter((a) => a.key in p && p[a.key] != null && p[a.key] !== p[a.current]).map(
    (a) => `${a.label}: ${p[a.current] == null ? '' : `${rupees(p[a.current])} → `}${rupees(p[a.key])}`,
  );
  if ((p.schemeLabel ?? '') !== (p.currentSchemeLabel ?? '')) lines.push(`Scheme: ${p.currentSchemeLabel || '—'} → ${p.schemeLabel || '—'}`);
  const time = (iso?: string) => (iso ? Date.parse(iso) : 0);
  const end = (iso?: string) => (iso ? String(fmt(iso)) : 'until further notice');
  if (time(p.effectiveTo) !== time(p.currentEffectiveTo)) lines.push(`Ends: ${end(p.currentEffectiveTo)} → ${end(p.effectiveTo)}`);
  if (!seesAll) lines.push('Some amounts are hidden from you.');
  else if (!lines.length) lines.push('No change in amounts.');
  return lines;
}

export function ApprovalsPage() {
  const can = useCan();
  const seesAll = AMOUNTS.every((a) => can(a.perm));
  const [state, setState] = useState<PriceChangeState>('PENDING');
  const [page, setPage] = useState(0);
  const q = useQuery({ queryKey: ['prices', 'approvals', state, page], queryFn: () => itemsApi.priceApprovals(state, page, 20) });
  const decide = useAction((v: { ids: string[]; approve: boolean }) => itemsApi.decidePrices(v.ids, v.approve));
  const decidable = (p: PriceChange) => can('PRICE.APPROVE') && p.state === 'PENDING' && !p.own;
  const shown = q.data?.content.filter(decidable) ?? [];

  const send = (rows: PriceChange[], approve: boolean) => {
    const detail = rows.length === 1 ? `\n\n${rows[0]!.itemName}\n${changeLines(rows[0]!, seesAll).join('\n')}` : seesAll ? '' : '\n\nSome amounts are hidden from you.';
    if (window.confirm(`${approve ? 'Approve' : 'Reject'} ${rows.length} price change(s)?${detail}`)) decide.mutate({ ids: rows.map((r) => r.id), approve });
  };

  return (
    <Page
      title="Price approvals"
      actions={shown.length > 1 && (
        <>
          <button className="primary" disabled={decide.isPending} onClick={() => send(shown, true)}>Approve shown ({shown.length})</button>
          <button className="danger" disabled={decide.isPending} onClick={() => send(shown, false)}>Reject shown</button>
        </>
      )}
    >
      <div className="tabs">
        {([['PENDING', 'Waiting'], ['APPROVED', 'Approved'], ['REJECTED', 'Rejected']] as const).map(([v, label]) => (
          <button key={v} className={state === v ? 'active' : ''} onClick={() => (setState(v), setPage(0))}>{label}</button>
        ))}
      </div>
      <Load q={q}>
        {(d) => (
          <>
            <Table paginate={false}
              rows={d.content}
              empty="No price changes."
              columns={[
                { head: 'Item', cell: (p) => <>{p.itemName}<div className="muted">{p.itemCode}</div></> },
                { head: 'Change', cell: (p) => changeLines(p, seesAll).map((l) => <div key={l}>{l}</div>) },
                { head: 'Starts', cell: (p) => fmt(p.effectiveFrom) },
                { head: 'Reason', cell: (p) => fmt(p.reason) },
                { head: 'Requested', cell: (p) => <>{fmt(p.requestedByName)}<div className="muted">{fmt(p.requestedAt)}</div></> },
                {
                  head: '',
                  cell: (p) => decidable(p) && (
                    <div className="row">
                      <button disabled={decide.isPending} onClick={() => send([p], true)}>Approve</button>
                      <button className="danger" disabled={decide.isPending} onClick={() => send([p], false)}>Reject</button>
                    </div>
                  ),
                },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
    </Page>
  );
}
