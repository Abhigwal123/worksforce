import { useSyncExternalStore } from 'react';
import { toSession, type AuthResponse, type AuthSession } from '@/types/auth';

// sessionStorage: a closed tab signs out, which suits a shared office computer.
const KEY = 'vw.session';
const REFRESH = 'vw.refresh';
const listeners = new Set<() => void>();
let session: AuthSession | null = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');

function set(next: AuthSession | null) {
  session = next;
  if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
  else {
    sessionStorage.removeItem(KEY);
    sessionStorage.removeItem(REFRESH);
  }
  listeners.forEach((l) => l());
}

export const auth = {
  session: () => session,
  refreshToken: () => sessionStorage.getItem(REFRESH),
  signIn(res: AuthResponse) {
    sessionStorage.setItem(REFRESH, res.refreshToken);
    if (res.deviceId) localStorage.setItem('vw.device', res.deviceId);
    set(toSession(res));
  },
  signOut: () => set(null),
  patch: (p: Partial<AuthSession>) => session && set({ ...session, ...p }),
  deviceId: () => localStorage.getItem('vw.device'),
  workingBranch: () => localStorage.getItem('vw.branch'),
  setWorkingBranch: (id: string) => (localStorage.setItem('vw.branch', id), listeners.forEach((l) => l())),
};

export function useSession() {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => session);
}

/** True when the signed-in account holds the permission code. */
export function useCan() {
  const s = useSession();
  return (code: string) => !!s?.permissions.includes(code);
}
