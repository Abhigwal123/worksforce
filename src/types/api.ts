export interface ApiResponse<T> {
  success: boolean;
  message: string | null;
  data: T;
  errorCode: string | null;
  timestamp: string;
}

export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number; // current page, 0-based
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

/** Known error codes this app branches on. Anything else falls through to `message`. */
export type ApiErrorCode =
  | 'DEVICE_PENDING_APPROVAL'
  | 'DEVICE_LIMIT_REACHED'
  | 'DEVICE_REVOKED'
  | 'DEVICE_ID_REQUIRED'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'ACCESS_DENIED'
  | 'ALREADY_PUNCHED'
  | 'OUTSIDE_GEOFENCE'
  | 'BRANCH_HAS_NO_LOCATION'
  | 'LOCATION_REQUIRED'
  | 'PUNCH_TOO_SOON'
  | 'NETWORK_ERROR'
  | 'SESSION_REFRESH_FAILED'
  | 'LEAVE_OVERLAPS'
  | 'LEAVE_SPANS_YEARS'
  | 'LEAVE_ALREADY_STARTED'
  | 'LEAVE_NOT_APPROVED'
  | 'LEAVE_CANCEL_REASON_REQUIRED'
  | 'REPORT_RANGE'
  | 'NO_APP_FOR_FILE'
  | 'OWN_RECORD'
  | 'NOT_YOUR_BRANCH'
  | 'NOT_IN_YOUR_TEAM'
  | 'NOT_ASSIGNED_TO_BRANCH'
  | 'UPLOAD_NOT_YOURS'
  | 'PRICE_AMOUNT_REQUIRED'
  | 'ROLE_NOT_ALLOWED'
  | 'APX_NOT_SECURE'
  | 'UPLOAD_NOT_ALLOWED'
  | 'FILE_TYPE_NOT_ALLOWED'
  | 'FILE_TOO_LARGE'
  | 'DOCUMENT_LOCKED'
  | 'DOCUMENT_ALREADY_REQUESTED'
  | 'DOCUMENT_REPLACED_ALREADY'
  | 'DOCUMENT_REQUEST_CLOSED'
  | 'SLIP_EXISTS'
  | 'MONTH_IN_FUTURE'
  | 'PAID_DATE_REQUIRED'
  | 'PAYSLIP_NOT_APPROVED'
  | 'PRINT_UNAVAILABLE'
  | 'UNKNOWN'
  | (string & {});

/**
 * The only refresh failure that signs someone out: a 401 (backend contract,
 * 2026-10-03 — usually INVALID_REFRESH_TOKEN). Network errors, timeouts, 5xx
 * and any other 4xx (e.g. 429) keep the session; the next request retries.
 */
export function isDefinitiveAuthFailure(e: unknown): boolean {
  return e instanceof AppError && e.status === 401;
}

export class AppError extends Error {
  errorCode: ApiErrorCode;
  status: number | null;
  /** The error response's `data`, when the server sends one (e.g. DEVICE_PENDING_APPROVAL's deviceId). */
  data: unknown;

  constructor(message: string, errorCode: ApiErrorCode = 'UNKNOWN', status: number | null = null, data: unknown = null) {
    super(message);
    this.name = 'AppError';
    this.errorCode = errorCode;
    this.status = status;
    this.data = data;
  }
}
