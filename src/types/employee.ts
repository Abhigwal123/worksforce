import type { ReviewState } from '@/types/documents';
import type { PaymentState } from '@/types/salarySlips';

/**
 * One employee record per user — the same person, not a second account.
 * Payroll fields (`panNumber` on down) need EMPLOYEE.VIEW_PAYROLL; without it
 * they arrive as null. Gate on the permission, never on the keys.
 */
export interface DepartmentRef {
  id: string;
  departmentCode: string;
  departmentName: string;
  primary: boolean;
}

export interface Employee {
  id: string;
  userId: string;
  employeeCode: string;
  fullName: string;
  dateOfBirth: string | null;
  weddingAnniversaryDate: string | null;
  gender: string | null;
  designation: string | null;
  reportingManagerId: string | null;
  reportingManagerName: string | null;
  joiningDate: string;
  confirmationDate: string | null;
  probationEndDate: string | null;
  exitDate: string | null;
  exitReason: string | null;
  employmentType: string | null;
  lifecycleStatus: string | null;
  officialEmail: string | null;
  personalEmail: string | null;
  personalMobile: string | null;
  /** What this person signs in with — read-only here, a login change is a user change. */
  loginMobile?: string | null;
  emergencyContactName: string | null;
  emergencyContactNumber: string | null;
  currentAddress: string | null;
  permanentAddress: string | null;
  maritalStatus: string | null;
  bloodGroup: string | null;
  pfApplicable: boolean;
  esiApplicable: boolean;
  panNumber?: string | null;
  uanNumber?: string | null;
  esicNumber?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  bankName?: string | null;
  departments: DepartmentRef[];
  /** Where their login works, primary first. Absent against an older server. */
  branches?: { id: string; branchCode: string; branchName: string }[];
  /** The badge photo — not the kiosk face-enrolment capture. Pre-signed, short-lived; `hasPhoto` is the flag to branch on. */
  hasPhoto: boolean;
  photoUrl: string | null;
  missingDocuments: string[];
  status: string;
}

export interface EmployeeInput {
  userId: string;
  employeeCode: string;
  fullName: string;
  joiningDate: string;
  dateOfBirth?: string;
  weddingAnniversaryDate?: string;
  gender?: string;
  designation?: string;
  reportingManagerId?: string;
  confirmationDate?: string;
  probationEndDate?: string;
  exitDate?: string;
  exitReason?: string;
  employmentType?: string;
  lifecycleStatus?: string;
  officialEmail?: string;
  personalEmail?: string;
  personalMobile?: string;
  emergencyContactName?: string;
  emergencyContactNumber?: string;
  currentAddress?: string;
  permanentAddress?: string;
  maritalStatus?: string;
  bloodGroup?: string;
  pfApplicable?: boolean;
  esiApplicable?: boolean;
  panNumber?: string;
  uanNumber?: string;
  esicNumber?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankName?: string;
  departmentIds?: string[];
  primaryDepartmentId?: string;
}

/** Pre-signed `downloadUrl`, like the punch photos — fetched, never cached. */
export interface EmployeeDocument {
  id: string;
  employeeId: string;
  documentTypeId: string;
  documentTypeName: string;
  fileName: string;
  contentType: string | null;
  sizeBytes: number | null;
  downloadUrl: string | null;
  verified: boolean;
  verifiedByName: string | null;
  verifiedAt: string | null;
  remarks: string | null;
  uploadedByName: string | null;
  uploadedAt: string;
  /** Absent against a server without the document review additions. */
  reviewState?: ReviewState | string;
  rejectionReason?: string | null;
  hrComment?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
}

export type ComponentType = 'EARNING' | 'DEDUCTION';

export interface SalaryComponent {
  id: string;
  componentCode: string;
  componentName: string;
  componentType: ComponentType;
  pfBase: boolean;
  displayOrder: number | null;
  status: string;
}

export interface SalaryComponentInput {
  componentCode: string;
  componentName: string;
  componentType: ComponentType;
  pfBase: boolean;
  displayOrder?: number;
}

export type PayslipState = 'DRAFT' | 'APPROVED' | 'RELEASED';

/** Web `Payslip`. Money fields are whole paise. */
export interface Payslip {
  id: string;
  payslipNumber: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  designation: string | null;
  periodMonth: string;
  daysInMonth: number;
  /** Rounded, for display only — show the half-day figures instead. */
  paidDays: number;
  lopDays: number;
  paidHalfDays: number;
  lopHalfDays: number;
  grossEarnings: number;
  totalDeductions: number;
  netPay: number;
  pfEmployee: number;
  /** Company cost, never deducted from pay. */
  pfEmployer: number;
  esiEmployee: number;
  esiEmployer: number;
  tds: number;
  payslipStatus: PayslipState | string;
  /** Null on a draft; pre-signed and short-lived once approved — re-fetch, don't keep. */
  downloadUrl: string | null;
  generatedByName: string | null;
  generatedAt: string;
  approvedByName: string | null;
  approvedAt: string | null;
  releasedAt: string | null;
  remarks: string | null;
  earnings: PayLine[];
  deductions: PayLine[];
  /** Absent against a server without the salary slip additions. */
  department?: string | null;
  paymentState?: PaymentState | null;
  paidOn?: string | null;
}

export interface PayslipQuery {
  /** First of the month, "YYYY-MM-01". */
  month?: string;
  state?: PayslipState;
  employeeId?: string;
  page?: number;
  size?: number;
}

/** Produces a draft; running it again replaces the draft. */
export interface GeneratePayslipBody {
  employeeId: string;
  periodMonth: string;
  /** Whole paise, typed by a person. */
  tds?: number;
  remarks?: string;
}

/** One line of a structure, with the component's name copied on. */
export interface PayLine {
  componentId: string;
  componentCode: string;
  componentName: string;
  componentType: ComponentType;
  /** Whole paise. */
  amount: number;
}

/**
 * What somebody is paid, effective-dated like a price. A new structure
 * closes the current one the day before it starts — nothing is edited in
 * place, so a past month's payslip never stops matching what left the bank.
 */
export interface SalaryStructure {
  id: string;
  employeeId: string;
  employeeName: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  current: boolean;
  grossMonthly: number;
  deductionsMonthly: number;
  /** Before PF/ESI/TDS — matches no payslip, never label this "take-home". */
  netMonthly: number;
  components: PayLine[];
  remarks: string | null;
  status: string;
}

export interface SalaryStructureInput {
  /** Must be strictly after the current structure's start — server refuses otherwise. */
  effectiveFrom: string;
  components: { componentId: string; amount: number }[];
  remarks?: string;
}

export type LetterType = 'OFFER' | 'EXPERIENCE' | 'RELIEVING';

export interface LetterQuery {
  /** Letter number or recipient. */
  term?: string;
  letterType?: LetterType;
  /** false = had an address and didn't get there; no-address letters are excluded. */
  emailSent?: boolean;
  page?: number;
  size?: number;
}

/** Blank overrides fall back to the employee record server-side. */
export interface IssueLetterBody {
  letterType: LetterType;
  /** Required for EXPERIENCE/RELIEVING; absent for an offer. */
  employeeId?: string;
  recipientName?: string;
  recipientEmail?: string;
  designation?: string;
  /** Annual, whole paise. */
  salary?: number;
  joiningDate?: string;
  lastWorkingDate?: string;
  sendEmail?: boolean;
}

export interface IssuedLetter {
  id: string;
  letterNumber: string;
  letterType: LetterType | string;
  employeeId: string | null;
  recipientName: string;
  recipientEmail: string | null;
  designation: string | null;
  salary: number | null;
  joiningDate: string | null;
  lastWorkingDate: string | null;
  downloadUrl: string | null;
  issuedByName: string | null;
  issuedAt: string;
  /** A failed send doesn't lose the letter — it's issued and stored either way. */
  emailSent: boolean;
  emailSentAt: string | null;
  emailError: string | null;
  status: string;
}
