export type DayStatus = 'PRESENT' | 'HALF_DAY' | 'ABSENT' | 'WEEKLY_OFF' | 'HOLIDAY' | 'ON_LEAVE';
// NOTE: there is no "NOT_MARKED" value here — a day with nothing recorded
// simply has no row. "Attendance Not Marked" is derived client-side: today's
// date not present among the returned rows. See utils/attendance.ts.

export type PunchType = 'IN' | 'OUT';
export type BreakReason = 'LUNCH' | 'PERSONAL' | 'OFFICIAL'; // only OFFICIAL counts as work

export interface PunchDetail {
  id: string;
  punchType: PunchType;
  punchedAt: string;
  sequenceNo: number; // tie-break only — sort by punchedAt (sortedPunches); two punches can share a second
  breakReason: BreakReason | null; // absent = went home
  method: string; // "KIOSK" | "SELF" | "OVERRIDE"
  photoUrl: string | null; // pre-signed, ~15 min TTL — never cache, re-fetch on open
  distanceMetres: number | null;
  /** Where the phone said it was (self punches only). Absent from a server that predates this. */
  latitude?: number | null;
  longitude?: number | null;
  gpsAccuracyMetres?: number | null;
  /** Why this punch deserves a second look: OUTSIDE_GEOFENCE and/or LOCATION_JUMP, comma separated. Absent on an older server. */
  reviewFlag?: string | null;
  matchSimilarity: number | null;
  overriddenByName: string | null;
  overrideReason: string | null;
}

export interface AttendanceDay {
  id: string;
  userId: string;
  userName: string | null;
  workDate: string;
  branchId: string | null;
  branchName: string | null;
  dayStatus: DayStatus;
  firstIn: string | null;
  lastOut: string | null;
  lateMinutes: number | null;
  workedMinutes: number | null; // raw span
  missingOut: boolean; // punched in, never out — never invent an OUT time
  productiveMinutes: number | null; // workedMinutes minus non-OFFICIAL breaks
  breakMinutes: number | null;
  officialBreakMinutes: number | null;
  requiredMinutes: number | null;
  openBreak: boolean; // stepped out, not back — never invent a return
  exceptionTicketId: string | null;
  lunchMinutes: number | null;
  lateFinePaise: number;
  lunchFinePaise: number;
  finesPaise: number; // what's actually payable, post-waiver
  fineWaived: boolean;
  fineWaivedReason: string | null;
  fineWaivedByName: string | null;
  fineWaivedAt: string | null;
  fineWaivedPaise: number | null;
  remarks: string | null;
  /** Minutes worked beyond the day's target, once the day has ended. Absent on an older server. */
  overtimeMinutes?: number;
  /** How far short of the target a finished day fell. Absent on an older server. */
  earlyDepartureMinutes?: number;
  /** At least one punch on the day carries a review flag. Absent on an older server. */
  needsReview?: boolean;
  punches: PunchDetail[];
}

export interface PunchResult {
  punchId: string;
  userId: string;
  userName: string | null;
  workDate: string;
  punchType: PunchType;
  punchedAt: string;
  dayStatus: DayStatus;
  branchName: string | null;
  lateMinutes: number | null;
  distanceMetres: number | null;
  matchSimilarity: number | null;
  method: string;
  breakReason: BreakReason | null;
  productiveMinutes: number | null;
  /** Set when the punch was kept but marked for a manager to review. Absent on an older server. */
  reviewFlag?: string | null;
  message: string | null; // already worded for display
}

/** GET /attendance/summary — one day, everyone the caller can see, bucketed per branch. */
export interface DayCounts {
  headcount: number;
  present: number;
  halfDay: number;
  absent: number;
  weeklyOff: number;
  holiday: number;
  onLeave: number;
  notMarked: number;
  /**
   * The questions a manager asks while the day runs. They cut across the buckets
   * (someone can be present, late and on a break at once), so they do not add up
   * to the headcount. All absent on an older server.
   */
  late?: number;
  working?: number;
  onBreak?: number;
  notCheckedOut?: number;
  flagged?: number;
}

export interface DayPerson {
  userId: string;
  name: string;
  bucket: DayStatus | 'NOT_MARKED'; // NOT_MARKED is a real server value here, unlike AttendanceDay
  firstIn: string | null;
  lastOut: string | null;
  late?: boolean;
  lateMinutes?: number;
  working?: boolean;
  onBreak?: boolean;
  flagged?: boolean;
}

/** Everyone on the roll lands in exactly one bucket at one branch, so buckets add up to headcount. */
export interface BranchDaySummary extends DayCounts {
  branchId: string;
  branchCode: string;
  branchName: string;
  people: DayPerson[];
}

/** One department's day: the same figures as a branch. `departmentId`/`departmentName` are null for people with no department. */
export interface DepartmentDaySummary extends DayCounts {
  departmentId: string | null;
  departmentName: string | null;
}

export interface AttendanceSummary {
  date: string;
  totals: DayCounts;
  branches: BranchDaySummary[];
  /** Absent on an older server. */
  departments?: DepartmentDaySummary[];
}

export type CorrectionState = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

/** A request to add a forgotten punch to a day — the person who asked, or the approver, sees the same row. */
export interface Correction {
  id: string;
  userId: string;
  userName: string | null;
  branchId: string;
  branchName: string | null;
  workDate: string;
  punchType: PunchType;
  punchedAt: string;
  breakReason: BreakReason | null;
  reason: string;
  state: CorrectionState | string;
  requestedAt: string;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  /** The punch an approval recorded. */
  appliedPunchId: string | null;
  /** The caller may approve or reject it now. */
  canDecide: boolean;
  /** The caller asked for it and it is still waiting, so they may take it back. */
  canCancel: boolean;
}

export interface CorrectionInput {
  branchId: string;
  workDate: string;
  punchType: PunchType;
  /** ISO instant, on `workDate` in shop time. */
  punchedAt: string;
  /** Only meaningful on an OUT that is a break. */
  breakReason?: BreakReason;
  reason: string;
}

export interface EffectiveRules {
  lateFinePaise: number | null;
  lunchAllowanceMinutes: number | null;
  lunchFineAfterMinutes: number | null;
  lunchFinePaise: number | null;
  userId: string;
  shiftStartTime: string | null; // "10:00"
  presentBufferMinutes: number | null; // late-but-present window
  halfDayBufferMinutes: number | null; // beyond present buffer, before this = half day
  weeklyOffDays: string | null; // comma-joined, e.g. "SUNDAY" — NOT an array
  weeklyOffCount: number | null;
  minProductiveMinutes: number | null;
  appliedRuleName: string | null; // which rule resolved (person/dept/global) — display only
}

export interface Holiday {
  id: string;
  holidayDate: string;
  name: string;
  status?: string;
}

/**
 * Rules stack rather than replace (web scoping): the most specific wins
 * field by field — one person, then a department (+gender), then a branch,
 * then everyone. `employeeId`/`departmentId`/`gender`/`branchId` are
 * mutually exclusive in the form (never send more than one target).
 */
export interface AttendanceRule {
  id: string;
  ruleName: string;
  employeeId: string | null;
  employeeName: string | null;
  departmentId: string | null;
  departmentName: string | null;
  gender: string | null;
  branchId: string | null;
  branchName: string | null;
  shiftStartTime: string | null; // "HH:MM"
  presentBufferMinutes: number | null;
  halfDayBufferMinutes: number | null;
  minProductiveMinutes: number | null;
  weeklyOffDays: string | null; // one day, e.g. "SUNDAY"
  weeklyOffCount: number | null;
  lateFinePaise: number | null;
  lunchAllowanceMinutes: number | null;
  lunchFineAfterMinutes: number | null;
  lunchFinePaise: number | null;
  status: string;
}

/** Body for create/update — blank/undefined fields are left for the rule below to answer (never sent as 0). */
export interface AttendanceRuleInput {
  ruleName: string;
  employeeId?: string;
  departmentId?: string;
  gender?: string;
  branchId?: string;
  shiftStartTime?: string;
  presentBufferMinutes?: number;
  halfDayBufferMinutes?: number;
  minProductiveMinutes?: number;
  weeklyOffDays?: string;
  weeklyOffCount?: number;
  lateFinePaise?: number;
  lunchAllowanceMinutes?: number;
  lunchFineAfterMinutes?: number;
  lunchFinePaise?: number;
}

/** POST /attendance/enrol/{userId} response. `matchableBranchNames` absent = older server, says nothing either way. */
export interface Enrolment {
  id?: string;
  userId?: string;
  userName?: string;
  photoCount?: number;
  enrolledAt?: string | null;
  enrolled?: boolean;
  /** Photos the server refused (dark, blurry, no face, crowded) — `index` into the uploaded order, `reason` server-worded. */
  rejectedPhotos?: { index: number; code: string; reason: string }[];
  matchableBranchNames?: string[] | null;
  /** One kept photo matched against the rest, scored like a punch. Absent on older servers. */
  testMatch?: { passed: boolean; score: number; threshold: number } | null;
}

export interface WeekOffSelection {
  employeeId: string;
  monthStart: string;
  monthEnd: string;
  allowedPerWeek: number;
  allowedThisMonth: number;
  dates: string[]; // what's currently picked
  fallbackDays: string | null; // used when dates is empty — show it, don't silently apply it
}

/** GET /attendance/face-failures row: one kiosk punch that matched nobody, with its scores. */
export interface FaceFailure {
  id: string;
  occurredAt: string;
  branchId: string | null;
  branchName: string | null;
  /** The error code the kiosk got (FACE_NOT_RECOGNISED, FACE_AMBIGUOUS, …). */
  reason: string;
  /** Closest face — null when no face was read. */
  bestUserId: string | null;
  bestUserName: string | null;
  bestScore: number | null;
  runnerUpUserName: string | null;
  runnerUpScore: number | null;
  threshold: number | null;
  margin: number | null;
  brightness: number | null;
  sharpness: number | null;
  /** Short-lived link; null once retention removed the photo. */
  photoUrl: string | null;
}

export interface FaceReportRow {
  threshold: number;
  correct: number;
  wrong: number;
  refused: number;
}

/** GET /attendance/face-report: every enrolled photo tried as a punch, at thresholds 0.30–0.70. */
export interface FaceReport {
  model: string;
  vectorsAwaitingRebuild: number;
  margin: number;
  result: {
    people: number;
    vectors: number;
    tested: number;
    current: FaceReportRow;
    sweep: FaceReportRow[];
    lookAlikes: { userId: string; otherUserId: string; similarity: number }[];
  };
  /** userId → full name, for lookAlikes. */
  names: Record<string, string>;
}
