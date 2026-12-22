import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { stockApi } from '@/api/endpoints/stock';
import { auth, useCan, useSession } from '@/auth/store';
import { fmt, Load, Page, Pager, Table } from '@/ui';
import type { StockStatus } from '@/types/stock';

const qty = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 3 });

export function ItemStockSection({ itemId }: { itemId: string }) {
  const q = useQuery({ queryKey: ['stock', 'item', itemId], queryFn: () => stockApi.item(itemId) });
  return (
    <>
      <h3>Stock</h3>
      <Load q={q}>
        {(d) => (
          <>
            <Table
              rows={d.branches}
              empty="No branch stock to show."
              columns={[
                { head: 'Branch', cell: (b) => fmt(b.branchName ?? b.branchCode) },
                { head: 'Saleable', cell: (b) => (b.saleable > 0 ? qty(b.saleable) : <span className="error">Out of stock</span>) },
                { head: 'In transit', cell: (b) => qty(b.inTransit) },
                { head: 'Days in stock', cell: (b) => fmt(b.daysInStock) },
                { head: 'Out since', cell: (b) => fmt(b.outOfStockSince) },
              ]}
            />
            {d.syncedAt && <p className="muted">Updated {fmt(d.syncedAt)}</p>}
          </>
        )}
      </Load>
    </>
  );
}

export function BranchStockPage() {
  const can = useCan();
  const user = useSession();
  const list = useQuery({ queryKey: ['stock', 'branches'], queryFn: stockApi.branches });
  const [picked, setPicked] = useState('');
  const [status, setStatus] = useState<StockStatus>('IN_STOCK');
  const [term, setTerm] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const options = list.data ?? [];
  const branchId =
    [picked, auth.workingBranch(), user?.branches[0]?.id].find((id) => id && options.some((b) => b.id === id)) ?? (options.length === 1 ? options[0]!.id : undefined);
  const q = useQuery({
    queryKey: ['stock', 'branch', branchId, status, search, page],
    queryFn: () => stockApi.branch({ branchId: branchId!, status, search: search || undefined, sort: status === 'OUT' ? 'name' : 'days', page, size: 25 }),
    enabled: !!branchId,
  });

  return (
    <Page title="Branch stock">
      <Load q={list}>
        {(branches) => branches.length === 0 ? <p className="muted">No branch stock to show.</p> : (
          <>
            <form className="row" onSubmit={(e: FormEvent) => (e.preventDefault(), setSearch(term.trim()), setPage(0))}>
              <select aria-label="Branch" value={branchId ?? ''} onChange={(e) => (setPicked(e.target.value), setPage(0))}>
                <option value="" disabled>Pick a branch…</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.branchName} ({b.branchCode})</option>)}
              </select>
              <input aria-label="Search" placeholder="Item name or code" value={term} onChange={(e) => setTerm(e.target.value)} />
              <button>Search</button>
            </form>
            <div className="tabs">
              {([['IN_STOCK', 'In stock'], ['LOW', 'Low'], ['OUT', 'Sold out'], ['ALL', 'All']] as const).map(([v, label]) => (
                <button key={v} className={status === v ? 'active' : ''} onClick={() => (setStatus(v), setPage(0))}>{label}</button>
              ))}
            </div>
            {branchId && (
              <Load q={q}>
                {(d) => (
                  <>
                    <p className="muted">{d.inStockItems} items in stock, {d.outOfStockItems} sold out{d.syncedAt ? <> · updated {fmt(d.syncedAt)}</> : null}</p>
                    <Table paginate={false}
                      rows={d.items}
                      empty="No items."
                      columns={[
                        { head: 'Item', cell: (r) => (can('ITEM.VIEW') ? <Link to={`/items?id=${r.itemId}`}>{r.itemName}</Link> : r.itemName) },
                        { head: 'Code', cell: (r) => r.itemCode },
                        { head: 'Saleable', cell: (r) => (r.saleable > 0 ? qty(r.saleable) : <span className="error">0</span>) },
                        { head: 'In transit', cell: (r) => qty(r.inTransit) },
                        { head: 'Days in stock', cell: (r) => fmt(r.daysInStock) },
                        { head: 'Out since', cell: (r) => fmt(r.outOfStockSince) },
                      ]}
                    />
                    <Pager page={page} totalPages={Math.ceil(d.total / d.size)} onPage={setPage} />
                  </>
                )}
              </Load>
            )}
          </>
        )}
      </Load>
    </Page>
  );
}
