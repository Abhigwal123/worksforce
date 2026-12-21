export interface LeaveType {
  id: string;
  typeCode: string;
  typeName: string;
  description: string | null;
  annualQuotaHalfDays: number | null; // HALF DAYS — a 12-day quota is stored as 24
  tracksBalance: boolean;
  /** Unpaid (e.g. LWP): every day of it comes off the salary. Absent on an older server — treat as paid. */
  paid?: boolean;
  displayOrder: number | null;
  status: string;
}

export interface LeaveBalance {
  leaveTypeId: string;
  leaveTypeName: string;
  tracksBalance: boolean;
  quotaHalfDays: number | null;
  usedHalfDays: number;
  pendingHalfDays: number;
  remainingHalfDays: number;
  remainingDays: number; // show this — compute with the half-day fields, never re-derive
}

export type HalfDayPart = 'FIRST_HALF' | 'SECOND_HALF';

/**
 * `requestStatus` is read as an opaque string on purpose — the web frontend
 * never hardcodes the full enum either (plan §14.B.7, unconfirmed against
 * the live API: likely PENDING/APPROVED/REJECTED/WITHDRAWN, not verified).
 * Never branch UI on a guessed literal; `statusLabel()` in
 * `constants/leaveStatus.ts` falls back safely for anything unrecognized.
 */
export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string | null;
  leaveTypeId: string;
  leaveTypeName: string | null;
  fromDate: string;
  toDate: string;
  halfDayPart: string | null;
  workingHalfDays: number;
  workingDays: number;
  unpaidHalfDays: number; // exceeds balance — allowed on purpose, shown not blocked
  reason: string;
  backdatedReason: string | null;
  requestStatus: string;
  approverRoleName: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionRemarks: string | null;
  /** Whether the CALLER may approve/reject — drives the decide buttons, never re-derived. */
  canDecide: boolean;
  /** Drive the withdraw button off THIS — never re-derive from requestStatus. */
  canWithdraw: boolean;
  /** Approved, not started, and the caller may call it off. Absent from an older server. */
  canCancel?: boolean;
  cancelReason?: string | null;
  cancelledByName?: string | null;
  appliedAt: string;
}

export interface LeaveApplyBody {
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  /** Only meaningful when fromDate === toDate. */
  halfDayPart?: HalfDayPart;
  reason: string;
  /** Required (client-side too) when fromDate is in the past. */
  backdatedReason?: string;
}
