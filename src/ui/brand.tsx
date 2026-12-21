import type { ReactNode } from 'react';

/** The Vinit Mobile Limited logo (public/logo.png). */
export function Logo({ height = 40, className = '' }: { height?: number; className?: string }) {
  return <img className={`logo ${className}`} src="/logo.png" alt="Vinit Mobile Limited" style={{ height }} draggable={false} />;
}

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?';

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4 }} aria-hidden>{initials(name)}</span>;
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="spinner-wrap" role="status">
      <span className="spinner" />
      <span className="muted">{label}</span>
    </div>
  );
}

type Tone = 'good' | 'warn' | 'bad' | 'info' | 'mute' | 'violet';

/** Colour for a status code such as PRESENT, HALF_DAY, NOT_MARKED. */
export function toneOf(code: string | null | undefined): Tone {
  const c = (code ?? '').toUpperCase();
  if (/(^|_)(PRESENT|APPROVED|ACTIVE|ACTI|OK|IN)$/.test(c) || c === 'PRESENT') return 'good';
  if (/HALF|PENDING|LATE|REVIEW|WAIT/.test(c)) return 'warn';
  if (/ABSENT|REJECT|BLOCK|FAIL|MISSING|DELE|INAC/.test(c)) return 'bad';
  if (/LEAVE/.test(c)) return 'info';
  if (/HOLIDAY/.test(c)) return 'violet';
  return 'mute';
}

export function Chip({ tone, children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`chip ${tone ?? 'mute'}`}>{children}</span>;
}

const ICONS: Record<string, string> = {
  Home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  Mine: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0z',
  People: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm7 1a3 3 0 1 0 0-6M2 20a7 7 0 0 1 14 0zm15-6a6 6 0 0 1 5 6h-4',
  Catalogue: 'M4 5h16v4H4zm0 6h16v4H4zm0 6h10v3H4z',
  Company: 'M4 21V6l8-3v18m0 0h8V10l-8 2M8 9h.01M8 13h.01M8 17h.01M16 15h.01M16 18h.01',
  Setup: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8-3l-2-.6a6 6 0 0 0-.7-1.6l1-1.8-1.9-1.9-1.8 1a6 6 0 0 0-1.6-.7L12.4 4h-2.7l-.6 2.4a6 6 0 0 0-1.6.7l-1.8-1-1.9 1.9 1 1.8a6 6 0 0 0-.7 1.6L2 12v2.7l2.4.6c.2.6.4 1.1.7 1.6l-1 1.8 1.9 1.9 1.8-1c.5.3 1 .5 1.6.7l.6 2.4h2.7l.6-2.4c.6-.2 1.1-.4 1.6-.7l1.8 1 1.9-1.9-1-1.8c.3-.5.5-1 .7-1.6l2.4-.6z',
  History: 'M12 8v5l3 2M3 12a9 9 0 1 0 3-6.7L3 8m0-4v4h4',
};

export function GroupIcon({ group }: { group: string }) {
  return (
    <svg className="gicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[group] ?? ICONS.Home} />
    </svg>
  );
}
