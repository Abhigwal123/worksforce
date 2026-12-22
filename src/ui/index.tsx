import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { Spinner } from '@/ui/brand';

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const today = () => new Date().toLocaleDateString('en-CA');
export const thisMonth = () => today().slice(0, 7);
export const fmt = (v: unknown): ReactNode =>
  v === null || v === undefined || v === '' ? '—' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? new Date(v).toLocaleString('en-IN') : String(v);

export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <header className="page-head">
        <h1>{title}</h1>
        <div className="row">{actions}</div>
      </header>
      {children}
    </section>
  );
}

/** Loading / error / content for a react-query result. */
export function Load<T>({ q, children }: { q: { data: T | undefined; error: unknown; isPending: boolean; refetch: () => void }; children: (data: T) => ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.error)
    return (
      <p className="error">
        {errorText(q.error)} <button onClick={() => q.refetch()}>Retry</button>
      </p>
    );
  return <Spinner />;
}

export type Column<T> = { head: string; cell: (row: T) => ReactNode };

const PAGE_SIZES = [10, 15, 25, 50, 100];

function pageNumbers(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i);
  const pages: (number | '…')[] = [0];
  const start = Math.max(1, current - 1);
  const end = Math.min(total - 2, current + 1);
  if (start > 1) pages.push('…');
  for (let i = start; i <= end; i++) pages.push(i);
  if (end < total - 2) pages.push('…');
  pages.push(total - 1);
  return pages;
}

export function Table<T>({
  rows,
  columns,
  empty = 'Nothing here yet.',
  paginate = true,
  pageSize: initialSize = 10,
}: {
  rows: T[];
  columns: Column<T>[];
  empty?: string;
  paginate?: boolean;
  pageSize?: number;
}) {
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(initialSize);
  if (!rows.length) return <p className="muted">{empty}</p>;
  const activePagination = paginate && rows.length > PAGE_SIZES[0];
  const totalPages = activePagination ? Math.max(1, Math.ceil(rows.length / pageSize)) : 1;
  const safePage = Math.min(page, totalPages - 1);
  const visible = activePagination ? rows.slice(safePage * pageSize, safePage * pageSize + pageSize) : rows;
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>{columns.map((c, i) => <th key={i}>{c.head}</th>)}</tr>
          </thead>
          <tbody>
            {visible.map((r, i) => (
              <tr key={(r as { id?: string }).id ?? `${safePage}-${i}`}>{columns.map((c, j) => <td key={j}>{c.cell(r)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {activePagination && (
        <Pager
          page={safePage}
          totalPages={totalPages}
          totalItems={rows.length}
          pageSize={pageSize}
          onPageSize={(s) => {
            setPageSize(s);
            setPage(0);
          }}
          onPage={setPage}
        />
      )}
    </>
  );
}

export function Pager({
  page,
  totalPages,
  onPage,
  totalItems,
  pageSize,
  onPageSize,
}: {
  page: number;
  totalPages: number;
  onPage: (p: number) => void;
  totalItems?: number;
  pageSize?: number;
  onPageSize?: (size: number) => void;
}) {
  if (totalPages <= 1 && !onPageSize) return null;
  const from = totalItems != null && pageSize ? page * pageSize + 1 : null;
  const to = totalItems != null && pageSize ? Math.min(totalItems, (page + 1) * pageSize) : null;
  return (
    <div className="pager-bar">
      <div className="pager-info">
        {from != null && to != null && totalItems != null
          ? <>Showing <b>{from}–{to}</b> of <b>{totalItems}</b></>
          : <>Page <b>{page + 1}</b> of <b>{Math.max(1, totalPages)}</b></>}
        {onPageSize && pageSize && (
          <label className="pager-size">
            <span>Rows</span>
            <select value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} aria-label="Rows per page">
              {PAGE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        )}
      </div>
      {totalPages > 1 && (
        <div className="pager-btns" role="navigation" aria-label="Pagination">
          <button type="button" disabled={page <= 0} onClick={() => onPage(0)} aria-label="First page">«</button>
          <button type="button" disabled={page <= 0} onClick={() => onPage(page - 1)}>Prev</button>
          {pageNumbers(page, totalPages).map((n, idx) =>
            n === '…' ? (
              <span key={`e-${idx}`} className="pager-gap">…</span>
            ) : (
              <button
                key={n}
                type="button"
                className={n === page ? 'pager-page active' : 'pager-page'}
                aria-current={n === page ? 'page' : undefined}
                onClick={() => onPage(n)}
              >
                {n + 1}
              </button>
            ),
          )}
          <button type="button" disabled={page >= totalPages - 1} onClick={() => onPage(page + 1)}>Next</button>
          <button type="button" disabled={page >= totalPages - 1} onClick={() => onPage(totalPages - 1)} aria-label="Last page">»</button>
        </div>
      )}
    </div>
  );
}

/** A mutation that refreshes every query when it succeeds and alerts on failure. */
export function useAction<V = void, R = unknown>(fn: (v: V) => Promise<R>, onDone?: (r: R) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      void qc.invalidateQueries();
      onDone?.(r);
    },
    onError: (e) => window.alert(errorText(e)),
  });
}

export type Field = {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'month' | 'time' | 'datetime-local' | 'password' | 'email' | 'textarea' | 'checkbox' | 'select' | 'multiselect' | 'file';
  options?: { value: string; label: string }[];
  required?: boolean;
  accept?: string;
};

export type Values = Record<string, any>;

/** Form in a dialog. Empty optional values are left out of what `onSubmit` receives. */
export function FormDialog({ title, fields, initial = {}, submitLabel = 'Save', onSubmit, onClose }: {
  title: string; fields: Field[]; initial?: Values; submitLabel?: string; onSubmit: (values: Values) => Promise<unknown>; onClose: () => void;
}) {
  const [values, setValues] = useState<Values>(initial);
  const save = useAction(async () => {
    const out: Values = {};
    for (const f of fields) {
      const v = values[f.name];
      if (f.type === 'checkbox') out[f.name] = !!v;
      else if (f.type === 'multiselect') out[f.name] = v ?? [];
      else if (v !== undefined && v !== null && v !== '') out[f.name] = f.type === 'number' ? Number(v) : v;
    }
    await onSubmit(out);
  }, onClose);
  const put = (name: string, v: unknown) => setValues((old) => ({ ...old, [name]: v }));

  return (
    <div className="overlay">
      <form className="dialog" onSubmit={(e: FormEvent) => (e.preventDefault(), save.mutate())}>
        <h2>{title}</h2>
        {fields.map((f) => (
          <label key={f.name} className={f.type === 'checkbox' ? 'check' : undefined}>
            <span>{f.label}{f.required ? ' *' : ''}</span>
            {f.type === 'textarea' ? (
              <textarea required={f.required} value={values[f.name] ?? ''} onChange={(e) => put(f.name, e.target.value)} />
            ) : f.type === 'select' ? (
              <select required={f.required} value={values[f.name] ?? ''} onChange={(e) => put(f.name, e.target.value)}>
                <option value="">Select…</option>
                {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : f.type === 'multiselect' ? (
              <select multiple required={f.required} size={Math.min(8, f.options?.length || 3)} value={values[f.name] ?? []} onChange={(e) => put(f.name, [...e.target.selectedOptions].map((o) => o.value))}>
                {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : f.type === 'checkbox' ? (
              <input type="checkbox" checked={!!values[f.name]} onChange={(e) => put(f.name, e.target.checked)} />
            ) : f.type === 'file' ? (
              <input type="file" accept={f.accept} required={f.required} onChange={(e) => put(f.name, e.target.files?.[0])} />
            ) : (
              <input type={f.type ?? 'text'} step={f.type === 'number' ? 'any' : undefined} required={f.required} value={values[f.name] ?? ''} onChange={(e) => put(f.name, e.target.value)} />
            )}
          </label>
        ))}
        <div className="row end">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : submitLabel}</button>
        </div>
      </form>
    </div>
  );
}

/** Fetch a protected file (export, slip, document) with the sign-in token and save it. */
export async function download(path: string, filename: string) {
  try {
    const res = await apiClient.get<Blob>(path, { responseType: 'blob', timeout: 120_000 });
    const url = URL.createObjectURL(res.data);
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    window.alert(errorText(e));
  }
}
