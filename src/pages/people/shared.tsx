import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { hrApi } from '@/api/endpoints/hr';
import { useCan, useSession } from '@/auth/store';
import { useAction } from '@/ui';

export const nice = (v: string | null | undefined) => (v ? v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ') : '—');
export const opts = (xs: readonly string[]) => xs.map((v) => ({ value: v, label: nice(v) }));
export const money = (paise: number | null | undefined) => (paise == null ? '—' : `₹${(paise / 100).toLocaleString('en-IN')}`);
export const paise = (rupees: number) => Math.round(rupees * 100);
export const hours = (m: number | null | undefined) => (m == null ? '—' : `${Math.floor(m / 60)}h ${m % 60}m`);
export const time = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—');
export const monthStart = (month: string) => `${month}-01`;
export const open = (url: string) => void window.open(url, '_blank', 'noopener');

/** Runs any one-off server call; alerts on failure and refreshes on success. */
export const useRun = () => useAction((f: () => Promise<unknown>) => f());

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="overlay">
      <div className="dialog" style={{ width: 'min(900px,100%)' }}>
        <div className="page-head">
          <h2>{title}</h2>
          <button onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Tabs({ tabs, active, onChange }: { tabs: string[]; active: string; onChange: (t: string) => void }) {
  if (tabs.length < 2) return null;
  return (
    <div className="tabs">
      {tabs.map((t) => <button key={t} className={t === active ? 'active' : ''} onClick={() => onChange(t)}>{t}</button>)}
    </div>
  );
}

export function useTab(tabs: string[]) {
  const [tab, setTab] = useState(tabs[0] ?? '');
  return [tabs.includes(tab) ? tab : tabs[0] ?? '', setTab] as const;
}

export function Cards({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="cards">
      {items.map(([label, value]) => <div className="card" key={label}><span className="muted">{label}</span><b>{value ?? '—'}</b></div>)}
    </div>
  );
}

export function useBranchOptions() {
  const can = useCan();
  const mine = useSession()?.branches ?? [];
  const all = useQuery({ queryKey: ['branches', 'active'], queryFn: () => hrApi.branches(undefined, true), enabled: can('BRANCH.VIEW') });
  return (all.data ?? mine).map((b) => ({ value: b.id, label: b.branchName }));
}

/** Every employee for pickers (the server pages at 200). */
export function useStaff(enabled = true) {
  const q = useQuery({
    queryKey: ['staff-options'],
    enabled,
    queryFn: async () => {
      const first = await hrApi.employees();
      const rest = await Promise.all(Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => hrApi.employees(200, 'ACTIVE', i + 1)));
      return [first, ...rest].flatMap((p) => p.content);
    },
  });
  return (q.data ?? []).map((e) => ({ value: e.id, label: e.employeeCode ? `${e.fullName} (${e.employeeCode})` : e.fullName }));
}
