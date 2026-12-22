import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { engagementApi } from '@/api/endpoints/engagement';
import { itemsApi } from '@/api/endpoints/items';
import { useCan } from '@/auth/store';
import { AppError } from '@/types/api';
import { FormDialog, fmt, Load, Page, Pager, Table, useAction, type Column, type Values } from '@/ui';
import type { Item, ItemBody, PriceHistoryEntry, PriceView } from '@/types/item';
import { AMOUNTS, rupees } from './money';
import { PriceDialog, ScheduledActions } from './prices';
import { ItemStockSection } from './stock';
import { BulkUpload } from './upload';

const useBrands = () => useQuery({ queryKey: ['brands'], queryFn: itemsApi.brands });
const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: itemsApi.categories });

/** Columns shared by search, favourites and recent. Price columns exist only if the server sent them. */
function itemColumns(rows: Item[], link: boolean): Column<Item>[] {
  return [
    { head: 'Item', cell: (i) => (link ? <Link to={`/items?id=${i.id}`}>{i.itemName}</Link> : i.itemName) },
    { head: 'Code', cell: (i) => i.itemCode },
    { head: 'Brand', cell: (i) => i.brandName },
    { head: 'Category', cell: (i) => i.categoryName },
    ...(rows.some((i) => 'sellingPrice' in i) ? [{ head: 'Selling price', cell: (i: Item) => rupees(i.sellingPrice) }] : []),
    ...(rows.some((i) => 'staffIncentive' in i) ? [{ head: 'Staff incentive', cell: (i: Item) => rupees(i.staffIncentive) }] : []),
    { head: 'Status', cell: (i) => (i.status === 'ACTI' ? 'Active' : 'Disabled') },
  ];
}

function Engagement({ title, queryKey, list, removable, empty }: { title: string; queryKey: string; list: () => Promise<Item[]>; removable?: boolean; empty: string }) {
  const can = useCan();
  const q = useQuery({ queryKey: [queryKey], queryFn: list });
  const remove = useAction((id: string) => engagementApi.removeFavourite(id));
  return (
    <Page title={title}>
      <Load q={q}>
        {(rows) => (
          <Table
            rows={rows}
            empty={empty}
            columns={[
              ...itemColumns(rows, can('ITEM.VIEW')),
              ...(removable ? [{ head: '', cell: (i: Item) => <button disabled={remove.isPending} onClick={() => remove.mutate(i.id)}>Remove</button> }] : []),
            ]}
          />
        )}
      </Load>
    </Page>
  );
}

export const FavouritesPage = () => <Engagement title="Favourites" queryKey="favourites" list={engagementApi.favourites} removable empty="No favourites yet." />;
export const RecentPage = () => <Engagement title="Recently viewed" queryKey="recent" list={engagementApi.recent} empty="Nothing viewed recently." />;

/** Add / edit. Specifications are typed one "Name: value" per line. */
function ItemDialog({ item, onClose }: { item?: Item; onClose: () => void }) {
  const brands = useBrands();
  const categories = useCategories();
  const save = async (v: Values) => {
    const specifications = Object.fromEntries(
      String(v.specs ?? '')
        .split('\n')
        .filter((l) => l.trim())
        .map((l) => {
          const at = l.indexOf(':');
          if (at < 1) throw new Error(`Write specifications as "Name: value". Check: ${l}`);
          return [l.slice(0, at).trim(), l.slice(at + 1).trim()];
        }),
    );
    const body: ItemBody = {
      itemCode: v.itemCode.trim(),
      itemName: v.itemName.trim(),
      description: v.description?.trim() || undefined,
      specifications,
      brandId: v.brandId,
      categoryId: v.categoryId,
    };
    return item ? itemsApi.update(item.id, body) : itemsApi.create(body);
  };
  // Only active brands and categories, plus the item's own so an edit never blanks it.
  const brandOptions = (brands.data ?? []).filter((b) => b.status === 'ACTI' || b.id === item?.brandId).map((b) => ({ value: b.id, label: b.brandName }));
  const categoryOptions = (categories.data ?? []).filter((c) => c.status === 'ACTI' || c.id === item?.categoryId).map((c) => ({ value: c.id, label: c.categoryName }));
  return (
    <FormDialog
      title={item ? 'Edit item' : 'Add item'}
      fields={[
        { name: 'itemCode', label: 'Item code', required: true },
        { name: 'itemName', label: 'Item name', required: true },
        { name: 'brandId', label: 'Brand', type: 'select', required: true, options: brandOptions },
        { name: 'categoryId', label: 'Category', type: 'select', required: true, options: categoryOptions },
        { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'specs', label: 'Specifications (Name: value, one per line)', type: 'textarea' },
      ]}
      initial={item ? { ...item, description: item.description ?? '', specs: Object.entries(item.specifications ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n') } : {}}
      onSubmit={save}
      onClose={onClose}
    />
  );
}

function ItemActions({ item, onEdit, onDeleted }: { item: Item; onEdit: () => void; onDeleted?: () => void }) {
  const can = useCan();
  const toggle = useAction(() => itemsApi.setEnabled(item.id, item.status !== 'ACTI'));
  const remove = useAction(() => itemsApi.remove(item.id), onDeleted);
  return (
    <div className="row">
      {can('ITEM.UPDATE') && (
        <>
          <button onClick={onEdit}>Edit</button>
          <button disabled={toggle.isPending} onClick={() => toggle.mutate()}>{item.status === 'ACTI' ? 'Disable' : 'Enable'}</button>
        </>
      )}
      {can('ITEM.DELETE') && (
        <button className="danger" disabled={remove.isPending} onClick={() => window.confirm(`Delete ${item.itemName}?`) && remove.mutate()}>Delete</button>
      )}
    </div>
  );
}

export function ItemsPage() {
  const [params, setParams] = useSearchParams();
  const id = params.get('id');
  const can = useCan();
  const brands = useBrands();
  const categories = useCategories();
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState({ term: '', brandId: '', categoryId: '', page: 0 });
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  // Whoever can switch an item off also sees the switched-off ones.
  const q = useQuery({
    queryKey: ['items', filter],
    queryFn: () =>
      itemsApi.list({
        term: filter.term || undefined,
        brandId: filter.brandId || undefined,
        categoryId: filter.categoryId || undefined,
        activeOnly: !can('ITEM.UPDATE'),
        page: filter.page,
        size: 20,
      }),
    enabled: !id,
  });
  if (id) return <ItemDetail key={id} id={id} onBack={() => setParams({})} />;
  if (importing) return <BulkUpload target="ITEM" title="Import items" onBack={() => setImporting(false)} />;

  return (
    <Page
      title="Items"
      actions={can('ITEM.CREATE') && (
        <>
          <button onClick={() => setImporting(true)}>Import from Excel</button>
          <button className="primary" onClick={() => setEditing('new')}>Add item</button>
        </>
      )}
    >
      <form className="row" onSubmit={(e: FormEvent) => (e.preventDefault(), setFilter({ ...filter, term: term.trim(), page: 0 }))}>
        <input aria-label="Search" placeholder="Search name or code" value={term} onChange={(e) => setTerm(e.target.value)} />
        <button>Search</button>
        <select aria-label="Brand" value={filter.brandId} onChange={(e) => setFilter({ ...filter, brandId: e.target.value, page: 0 })}>
          <option value="">All brands</option>
          {brands.data?.map((b) => <option key={b.id} value={b.id}>{b.brandName}</option>)}
        </select>
        <select aria-label="Category" value={filter.categoryId} onChange={(e) => setFilter({ ...filter, categoryId: e.target.value, page: 0 })}>
          <option value="">All categories</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.categoryName}</option>)}
        </select>
      </form>
      <Load q={q}>
        {(d) => (
          <>
            <Table paginate={false}
              rows={d.content}
              empty="No items found."
              columns={[
                ...itemColumns(d.content, true),
                ...(can('ITEM.UPDATE') || can('ITEM.DELETE') ? [{ head: '', cell: (i: Item) => <ItemActions item={i} onEdit={() => setEditing(i)} /> }] : []),
              ]}
            />
            <Pager page={filter.page} totalPages={d.totalPages} onPage={(page) => setFilter({ ...filter, page })} />
          </>
        )}
      </Load>
      {editing && <ItemDialog item={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </Page>
  );
}

function FavouriteButton({ itemId }: { itemId: string }) {
  const q = useQuery({ queryKey: ['favourites'], queryFn: engagementApi.favourites });
  const on = !!q.data?.some((i) => i.id === itemId);
  const toggle = useAction(() => (on ? engagementApi.removeFavourite(itemId) : engagementApi.addFavourite(itemId)));
  return <button disabled={!q.data || toggle.isPending} onClick={() => toggle.mutate()}>{on ? '★ Remove favourite' : '☆ Add to favourites'}</button>;
}

function ItemDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const can = useCan();
  const q = useQuery({ queryKey: ['item', id], queryFn: () => itemsApi.get(id) });
  const [editing, setEditing] = useState(false);

  return (
    <Page
      title={q.data?.itemName ?? 'Item'}
      actions={
        <>
          <button onClick={onBack}>Back to items</button>
          {can('ENGAGEMENT.VIEW') && <FavouriteButton itemId={id} />}
        </>
      }
    >
      <Load q={q}>
        {(item) => (
          <>
            <p className="muted">{item.brandName} · {item.categoryName} · {item.itemCode} · {item.status === 'ACTI' ? 'Active' : 'Disabled'}</p>
            <ItemActions item={item} onEdit={() => setEditing(true)} onDeleted={onBack} />
            <p>{fmt(item.description)}</p>
            <h3>Specifications</h3>
            <Table rows={Object.entries(item.specifications ?? {})} empty="—" columns={[{ head: 'Name', cell: (s) => s[0] }, { head: 'Value', cell: (s) => s[1] }]} />
            {can('PRICE.VIEW') && <PriceSection item={item} />}
            {can('STOCK.VIEW') && <ItemStockSection itemId={id} />}
            {can('PRICE.VIEW') && AMOUNTS.some((a) => can(a.perm)) && <PriceHistory itemId={id} />}
            {editing && <ItemDialog item={item} onClose={() => setEditing(false)} />}
          </>
        )}
      </Load>
    </Page>
  );
}

function PriceSection({ item }: { item: Item }) {
  const can = useCan();
  const [editing, setEditing] = useState<PriceView | 'new' | null>(null);
  // 404 = no live price, which is not an error.
  const q = useQuery({
    queryKey: ['prices', 'item', item.id],
    queryFn: () =>
      itemsApi.price(item.id).catch((e) => {
        if (e instanceof AppError && e.status === 404) return null;
        throw e;
      }),
  });
  return (
    <>
      <div className="row">
        <h3>Price</h3>
        {can('PRICE.CREATE') && <button onClick={() => setEditing('new')}>Set price</button>}
      </div>
      <Load q={q}>
        {(p) => p === null ? <p className="muted">No price set.</p> : (
          <div className="card">
            {p.schemeLabel && <div>Scheme: {p.schemeLabel}</div>}
            {/* MOP is absent both when hidden and when the item has none; only the second shows as "—". */}
            {AMOUNTS.filter((a) => a.key in p || (a.key === 'mopPrice' && can(a.perm))).map((a) => <div key={a.key}>{a.label}: {rupees(p[a.key])}</div>)}
            {'margin' in p && <div>Margin: {rupees(p.margin)}</div>}
            {'marginPercentOfSellingPrice' in p && <div>Margin %: {p.marginPercentOfSellingPrice}%</div>}
            <div>Effective: {fmt(p.effectiveFrom)} → {p.openEnded ? 'until further notice' : fmt(p.effectiveTo)}</div>
            <ScheduledActions price={p} onEdit={() => setEditing(p)} />
          </div>
        )}
      </Load>
      {editing && <PriceDialog price={editing === 'new' ? undefined : editing} item={{ id: item.id, code: item.itemCode, name: item.itemName }} onClose={() => setEditing(null)} />}
    </>
  );
}

const ACTIONS: Record<string, string> = {
  PRICE_SET: 'Price set',
  PRICE_UPDATED: 'Price edited',
  PRICE_CLOSED_EARLY: 'Price ended early',
  PRICE_CANCELLED: 'Price cancelled',
  PRICE_REOPENED: 'Price restored',
};

function PriceHistory({ itemId }: { itemId: string }) {
  const can = useCan();
  const [page, setPage] = useState(0);
  const q = useQuery({ queryKey: ['prices', 'history', itemId, page], queryFn: () => itemsApi.priceHistory(itemId, page, 10) });

  // History rows carry every amount, so each one is gated on its own permission here.
  const changes = (e: PriceHistoryEntry) => {
    const arrow = (o: string, n: string) => (o === '—' ? n : `${o} → ${n}`);
    const date = (iso: string | null) => (!iso ? '—' : iso.startsWith('9999') ? 'until further notice' : String(fmt(iso)));
    const lines: string[] = AMOUNTS.filter((a) => can(a.perm) && (e[a.old] ?? null) !== (e[a.next] ?? null)).map((a) => `${a.label}: ${arrow(rupees(e[a.old]), rupees(e[a.next]))}`);
    if (e.oldEffectiveFrom !== e.newEffectiveFrom) lines.push(`Effective from: ${arrow(date(e.oldEffectiveFrom), date(e.newEffectiveFrom))}`);
    if (e.oldEffectiveTo !== e.newEffectiveTo) lines.push(`Effective to: ${arrow(date(e.oldEffectiveTo), date(e.newEffectiveTo))}`);
    return lines.map((l) => <div key={l}>{l}</div>);
  };

  return (
    <>
      <h3>Price history</h3>
      <Load q={q}>
        {(d) => (
          <>
            <Table paginate={false}
              rows={d.content}
              empty="No price changes."
              columns={[
                { head: 'Change', cell: (e) => ACTIONS[e.action] ?? e.action },
                { head: 'Details', cell: changes },
                { head: 'Reason', cell: (e) => fmt(e.reason) },
                { head: 'By', cell: (e) => fmt(e.changedByName) },
                { head: 'At', cell: (e) => fmt(e.changedAt) },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
    </>
  );
}
