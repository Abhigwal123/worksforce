/** Salary slips, both payroll-made and uploaded. Contract: backend docs/SALARY_SLIPS_AND_DOCUMENTS.md. */
export type SlipSource = 'PAYROLL' | 'UPLOAD';

export type PaymentState = 'PENDING' | 'PAID' | 'FAILED';

/** A row of the signed-in person's own list (`GET /me/salary-slips`). */
export interface MySlip {
  id: string;
  source: SlipSource;
  periodMonth: string;
  /** Payslip number (PAYROLL) or file name (UPLOAD). */
  title: string;
  /** Whole paise; null for an uploaded PDF, which shows no figures. */
  netPay: number | null;
  paymentState: PaymentState | null;
  paidOn: string | null;
}

export interface MySlips {
  years: number[];
  slips: MySlip[];
}

/** One uploaded PDF slip, as payroll sees it. */
export interface SlipFile {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  periodMonth: string;
  fileName: string;
  sizeBytes: number | null;
  uploadedByName: string | null;
  uploadedAt: string;
  state: 'ACTIVE' | 'REPLACED' | 'DELETED' | string;
  removedByName: string | null;
  removedAt: string | null;
  lastDownloadedByEmployeeAt: string | null;
}

export interface BulkSlipResult {
  fileName: string;
  outcome: 'UPLOADED' | 'REPLACED' | 'SKIPPED' | string;
  reason: string | null;
  employeeCode: string | null;
  employeeName: string | null;
}

/** Who can see what for a month (`GET /payroll/slip-access`). */
export interface SlipAccessRow {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  payrollSlipId: string | null;
  payrollState: string | null;
  uploadedSlipId: string | null;
  visibleToEmployee: boolean;
  hasLogin: boolean;
  lastDownloadedAt: string | null;
}
