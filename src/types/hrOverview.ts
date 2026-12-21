/** GET /hr/dashboard: today's picture of the people the caller looks after. */
export interface HrDashboard {
  activeEmployees: number;
  exitedEmployees: number;
  joinedThisMonth: number;
  exitedThisMonth: number;
  presentToday: number;
  onLeaveToday: number;
  notMarkedToday: number;
  pendingLeaveRequests: number;
  pendingAttendanceCorrections: number;
  documentsAwaitingVerification: number;
  missingMandatoryDocuments: number;
  /** Null for a caller who may not see payroll identifiers. */
  withoutBankDetails?: number | null;
  branches?: { branchId: string; branchName: string; employees: number; presentToday: number; onLeaveToday: number }[];
}

/** GET /hr/activity: one thing somebody did to a person's record. */
export interface HrActivity {
  id: string;
  action: string;
  actorName: string | null;
  actorRole: string | null;
  entityType: string | null;
  entityId: string | null;
  label: string | null;
  occurredAt: string;
}
