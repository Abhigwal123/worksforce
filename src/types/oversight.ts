/** Web types for the oversight screens: admin dashboard, analytics, reports, audit. */

/** The report endpoint still names these "model"; the rows are items. */
export interface TopModel {
  modelId: string;
  modelName: string;
  brandName: string | null;
  searchCount: number;
}

export interface ActivityEntry {
  action: string;
  entityType: string;
  label: string | null;
  actorName: string | null;
  occurredAt: string;
}

/** GET /reports/dashboard. Counts are absent when the caller can't see them. */
export interface AdminDashboard {
  totalActiveModels?: number;
  activeUsers?: number;
  lastUploadFileName: string | null;
  lastUploadAt: string | null;
  lastUploadBy: string | null;
  topSearchedModels: TopModel[];
  recentActivities: ActivityEntry[];
  activitySeries: number[];
  /** Weekday names ("Mon") parallel to `activitySeries`. */
  activityLabels: string[];
}

export interface LoginActivity {
  userId: string | null;
  identifier: string | null;
  role: string | null;
  eventType: string;
  ipAddress: string | null;
  detail: string | null;
  occurredAt: string;
}

export interface InactiveUser {
  userId: string;
  fullName: string;
  role: string;
  lastLoginAt: string | null;
  daysSinceLastLogin: number | null;
}

export interface AuditLog {
  id: string;
  actorName: string | null;
  action: string;
  entityType: string;
  entityLabel: string | null;
  oldValue: string | null;
  newValue: string | null;
  occurredAt: string;
}

export interface EmployeeRank {
  employeeId: string;
  name: string;
  employeeCode: string;
  absentDays: number;
  lateDays: number;
}

/** GET /analytics/company. Rates/averages are null when there's nothing to divide by. */
export interface CompanyAnalytics {
  fromDate: string;
  toDate: string;
  wholeCompany: boolean;
  headcount: number;
  joiners: number;
  leavers: number;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  onLeaveDays: number;
  weeklyOffDays: number;
  holidayDays: number;
  attendanceRate: number | null;
  lateRate: number | null;
  averageLateMinutes: number | null;
  averageProductiveMinutes: number | null;
  leaveRequests: number;
  leaveApproved: number;
  leaveRejected: number;
  leavePending: number;
  leaveDaysTaken: number;
  ticketsRaised: number;
  ticketsResolved: number;
  ticketsOpen: number;
  byBranch: { branchId: string; branchName: string; totalDays: number; presentDays: number; absentDays: number; averageLateMinutes: number | null }[];
  byDepartment: { departmentId: string; departmentName: string; headcount: number }[];
  mostAbsent: EmployeeRank[];
  mostLate: EmployeeRank[];
}

/** GET /analytics/employee/{employeeId}. */
export interface EmployeeAnalytics {
  employeeId: string;
  userId: string | null;
  name: string;
  employeeCode: string;
  designation: string | null;
  department: string | null;
  fromDate: string;
  toDate: string;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  onLeaveDays: number;
  weeklyOffDays: number;
  holidayDays: number;
  attendanceRate: number | null;
  lateDays: number;
  totalLateMinutes: number;
  averageLateMinutes: number | null;
  totalProductiveMinutes: number;
  averageProductiveMinutes: number | null;
  leaveRequests: number;
  leaveDaysTaken: number;
  ticketsRaised: number;
  ticketsResolved: number;
}

/** GET /reports/staff-activity. */
export interface StaffActivityBranchRow {
  branchCode: string | null;
  branchName: string;
  activeEmployees: number;
  neverSignedIn: number;
  signedInLast7Days: number;
  phonesWaitingForApproval: number;
}

export interface StaffActivitySummary {
  totalEmployees: number;
  activeEmployees: number;
  leftEmployees: number;
  neverSignedIn: number;
  signedInLast7Days: number;
  notSignedInFor30Days: number;
  blockedAccounts: number;
  approvedPhones: number;
  phonesWaitingForApproval: number;
  failedSignInsLast7Days: number;
  documentsWaitingForReview: number;
  openDocumentRequests: number;
  appVersions: Record<string, number>;
  branches: StaffActivityBranchRow[];
}
