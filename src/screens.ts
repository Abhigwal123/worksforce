import type { ReactElement } from 'react';
import { screens as mine } from '@/pages/mine';
import { screens as people } from '@/pages/people';
import { screens as catalogue } from '@/pages/catalogue';
import { screens as company } from '@/pages/company';
import { hasOwnRecord, isKioskAccount, isTeamOnly } from '@/constants/permissions';
import type { AuthSession } from '@/types/auth';

// The person's own attendance and pay: hidden from shop logins with no employee behind them (as the app does).
const OWN_ATTENDANCE = ['/my-attendance', '/corrections', '/week-offs', '/my-incentive', '/shift-rules'];
const OWN_PAPERS = ['/salary-slips', '/my-documents'];

export type Group = 'Home' | 'Mine' | 'People' | 'Catalogue' | 'Company' | 'Setup' | 'History';
export const GROUPS: Group[] = ['Home', 'Mine', 'People', 'Catalogue', 'Company', 'Setup', 'History'];

export type Screen = {
  path: string;
  label: string;
  group: Group;
  /** All of these permission codes are needed. */
  needs?: string[];
  /** At least one of these. */
  anyOf?: string[];
  /** Built-in Administrator only. */
  systemOnly?: boolean;
  element: ReactElement;
};

export const SCREENS: Screen[] = [...mine, ...people, ...catalogue, ...company];

/** The server enforces the same rules; this only decides what to show. */
export function mayOpen(s: Screen, user: AuthSession) {
  const has = (c: string) => user.permissions.includes(c);
  if (isKioskAccount(user.permissions)) return s.path === '/kiosk';
  if (OWN_ATTENDANCE.includes(s.path) && isTeamOnly(user.permissions, user.hasEmployeeRecord)) return false;
  if (OWN_PAPERS.includes(s.path) && !hasOwnRecord(user.permissions, user.hasEmployeeRecord)) return false;
  return (s.needs ?? []).every(has) && (!s.anyOf || s.anyOf.some(has)) && (!s.systemOnly || user.systemRole);
}
