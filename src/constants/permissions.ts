/**
 * Permission codes this app gates client-side (plan §5) — named here once
 * so a typo in the raw string can't silently hide a feature. Never branch
 * on a role name; always these codes from `session.permissions`.
 *
 * Price fields (`PRICE.VIEW_SELLING` etc.) are deliberately NOT here — they
 * aren't checked against this array anywhere. The server gates them by
 * simply omitting the field from the JSON, and the UI follows that with
 * `'field' in price`, never a client-side permission-code check (plan
 * §3.3/§5 — see the Items module rules in CLAUDE.md).
 */
export const PERMISSIONS = {
  INCENTIVE_MODULE: 'INCENTIVE.MODULE',
  INCENTIVE_VIEW: 'INCENTIVE.VIEW',
  ITEM_VIEW: 'ITEM.VIEW',
  SETTINGS_UPDATE: 'SETTINGS.UPDATE',
  ASSET_CREATE: 'ASSET.CREATE',
  ASSET_UPDATE: 'ASSET.UPDATE',
  ASSET_ASSIGN: 'ASSET.ASSIGN',
  ITEM_CREATE: 'ITEM.CREATE',
  ITEM_UPDATE: 'ITEM.UPDATE',
  ITEM_DELETE: 'ITEM.DELETE',
  PRICE_VIEW: 'PRICE.VIEW',
  PRICE_CREATE: 'PRICE.CREATE',
  PRICE_UPDATE: 'PRICE.UPDATE',
  PRICE_DELETE: 'PRICE.DELETE',
  PRICE_APPROVE: 'PRICE.APPROVE',
  BRAND_CREATE: 'BRAND.CREATE',
  BRAND_UPDATE: 'BRAND.UPDATE',
  CATEGORY_CREATE: 'CATEGORY.CREATE',
  CATEGORY_UPDATE: 'CATEGORY.UPDATE',
  LEAVE_APPLY: 'LEAVE.APPLY',
  LEAVE_APPROVE: 'LEAVE.APPROVE',
  ENGAGEMENT_VIEW: 'ENGAGEMENT.VIEW',
  ATTENDANCE_MODULE: 'ATTENDANCE.MODULE',
  ATTENDANCE_VIEW: 'ATTENDANCE.VIEW',
  ATTENDANCE_OVERRIDE: 'ATTENDANCE.OVERRIDE',
  ATTENDANCE_CONFIG: 'ATTENDANCE.CONFIG',
  ATTENDANCE_RULES: 'ATTENDANCE.RULES',
  ATTENDANCE_ENROL: 'ATTENDANCE.ENROL',
  ATTENDANCE_BRANCH_WIDE: 'ATTENDANCE.BRANCH_WIDE',
  ATTENDANCE_KIOSK: 'ATTENDANCE.KIOSK',
  LEAVE_CONFIG: 'LEAVE.CONFIG',
  BRANCH_VIEW: 'BRANCH.VIEW',
  BRANCH_CREATE: 'BRANCH.CREATE',
  BRANCH_UPDATE: 'BRANCH.UPDATE',
  DEPARTMENT_VIEW: 'DEPARTMENT.VIEW',
  DEPARTMENT_CREATE: 'DEPARTMENT.CREATE',
  DEPARTMENT_UPDATE: 'DEPARTMENT.UPDATE',
  EMPLOYEE_VIEW: 'EMPLOYEE.VIEW',
  EMPLOYEE_CREATE: 'EMPLOYEE.CREATE',
  EMPLOYEE_UPDATE: 'EMPLOYEE.UPDATE',
  EMPLOYEE_TRANSFER: 'EMPLOYEE.TRANSFER',
  EMPLOYEE_DELETE: 'EMPLOYEE.DELETE',
  EMPLOYEE_EXPORT: 'EMPLOYEE.EXPORT',
  EMPLOYEE_VIEW_PAYROLL: 'EMPLOYEE.VIEW_PAYROLL',
  EMPLOYEE_DOCUMENTS: 'EMPLOYEE.DOCUMENTS',
  PAYROLL_VIEW: 'PAYROLL.VIEW',
  PAYROLL_CONFIG: 'PAYROLL.CONFIG',
  PAYROLL_GENERATE: 'PAYROLL.GENERATE',
  PAYROLL_APPROVE: 'PAYROLL.APPROVE',
  LETTER_VIEW: 'LETTER.VIEW',
  LETTER_ISSUE: 'LETTER.ISSUE',
  DEVICE_VIEW: 'DEVICE.VIEW',
  DEVICE_UPDATE: 'DEVICE.UPDATE',
  USER_VIEW: 'USER.VIEW',
  USER_CREATE: 'USER.CREATE',
  USER_UPDATE: 'USER.UPDATE',
  ROLE_VIEW: 'ROLE.VIEW',
  ROLE_CREATE: 'ROLE.CREATE',
  ROLE_UPDATE: 'ROLE.UPDATE',
  ROLE_ASSIGN_PERMISSIONS: 'ROLE.ASSIGN_PERMISSIONS',
} as const;

/** Grants that don't make an account a person's app — web's MOBILE_ONLY set minus its staff-screen grants. */
const KIOSK_COMPATIBLE = new Set([
  'ATTENDANCE.MODULE',
  'ENGAGEMENT.MANAGE',
  'PRICE.VIEW_SELLING',
  'PRICE.VIEW_INCENTIVE',
  'PRICE.VIEW_DP',
  'PRICE.VIEW_MOP',
  'PRICE.VIEW_NLC',
  'ATTENDANCE.KIOSK',
]);

/**
 * A branch tablet: holds ATTENDANCE.MODULE and nothing that opens a screen
 * (web `HomeRedirect`: not the panel, no staff grant → /kiosk). Such an
 * account gets the kiosk only — no tabs, no one's attendance history.
 */
export function isKioskAccount(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.ATTENDANCE_MODULE) && permissions.every((p) => KIOSK_COMPATIBLE.has(p));
}

const BRANCH_COMPATIBLE = new Set([...KIOSK_COMPATIBLE, 'ATTENDANCE.VIEW', 'ATTENDANCE.OVERRIDE', 'ATTENDANCE.ENROL', 'ATTENDANCE.BRANCH_WIDE']);

/**
 * Permission guess for "a shop account, not a person": MODULE + VIEW and only
 * attendance-desk grants. Only the fallback now — the server says it
 * outright with `hasEmployeeRecord` (see isTeamOnly); sessions cached before
 * that field existed still need the guess.
 */
export function isBranchAccount(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.ATTENDANCE_MODULE) && permissions.includes(PERMISSIONS.ATTENDANCE_VIEW) && permissions.every((p) => BRANCH_COMPATIBLE.has(p));
}

/**
 * Is there a person's employee record behind this login? The server says
 * (`hasEmployeeRecord`); sessions cached before the flag get the branch guess.
 */
export function hasOwnRecord(permissions: string[], hasEmployeeRecord?: boolean | null): boolean {
  return hasEmployeeRecord ?? !isBranchAccount(permissions);
}

/**
 * Attendance tab lands on Team attendance and My attendance / week-offs /
 * shift rules are hidden: the account has no attendance of its own
 * (`hasEmployeeRecord === false`, or the permission guess when the session
 * predates the flag) AND can open Team attendance. Decided 2026-09-30,
 * diverges from web, which shows every account My attendance.
 */
export function isTeamOnly(permissions: string[], hasEmployeeRecord?: boolean | null): boolean {
  const ownAttendance = hasOwnRecord(permissions, hasEmployeeRecord);
  return !ownAttendance && permissions.includes(PERMISSIONS.ATTENDANCE_MODULE) && permissions.includes(PERMISSIONS.ATTENDANCE_VIEW);
}

/**
 * May this account run the shop tablet screen? The server asks for
 * ATTENDANCE.KIOSK. BRANCH_WIDE is accepted here too, so kiosk logins keep the
 * button when the app is updated before the server.
 */
export function canRunKiosk(permissions: string[]): boolean {
  return permissions.includes(PERMISSIONS.ATTENDANCE_KIOSK) || permissions.includes(PERMISSIONS.ATTENDANCE_BRANCH_WIDE);
}
