import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { employeesApi } from '@/api/endpoints/employees';
import { hrApi } from '@/api/endpoints/hr';
import { useAction } from '@/ui';

export const active = (r: { status?: string }) => r.status === 'ACTI';
export const status = (r: { status?: string }) => (active(r) ? 'Active' : 'Inactive');
export const opts = <T,>(rows: T[] | undefined, value: (r: T) => string, label: (r: T) => string) => (rows ?? []).map((r) => ({ value: value(r), label: label(r) }));
export const simple = (...v: string[]) => v.map((x) => ({ value: x, label: x.charAt(0) + x.slice(1).toLowerCase().replace(/_/g, ' ') }));
export const DAYS = simple('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

/** Money travels as whole paise; people type rupees. */
export const rupees = (p?: number | null) => (p == null ? undefined : `₹${(p / 100).toLocaleString('en-IN')}`);
export const fromPaise = (p?: number | null) => (p == null ? undefined : p / 100);
export const toPaise = (v: unknown) => (v === undefined ? undefined : Math.round(Number(v) * 100));

/** A button that runs one server action, optionally after a yes/no. */
export function Act({ label, run, ask, danger, disabled }: { label: string; run: () => Promise<unknown>; ask?: string; danger?: boolean; disabled?: boolean }) {
  const a = useAction(run);
  return (
    <button type="button" className={danger ? 'danger' : undefined} disabled={disabled || a.isPending} onClick={() => (!ask || window.confirm(ask)) && a.mutate()}>
      {label}
    </button>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: [T, string][] }) {
  return (
    <div className="tabs">
      {tabs.map(([k, l]) => (
        <button key={k} className={k === value ? 'active' : undefined} onClick={() => onChange(k)}>{l}</button>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="overlay">
      <div className="dialog" style={{ width: 'min(820px,100%)' }}>
        <h2>{title}</h2>
        {children}
        <div className="row end"><button onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
}

export const useBranches = () => useQuery({ queryKey: ['co', 'branches'], queryFn: () => hrApi.branches() });
export const useDepartments = () => useQuery({ queryKey: ['co', 'departments'], queryFn: () => hrApi.departments() });

/** Every employee for a picker, loading each page. */
export function useEmployees(enabled = true, includeLeft = false) {
  return useQuery({
    queryKey: ['co', 'employees', includeLeft],
    enabled,
    queryFn: async () => {
      const out: { value: string; label: string }[] = [];
      for (let page = 0, total = 1; page < total; page++) {
        const p = await employeesApi.list({ page, size: 200, employment: includeLeft ? undefined : 'ACTIVE' });
        total = p.totalPages;
        out.push(...p.content.map((e) => ({ value: e.id, label: `${e.fullName} (${e.employeeCode})` })));
      }
      return out;
    },
  });
}
