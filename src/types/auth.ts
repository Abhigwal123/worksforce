export interface Branch {
  id: string;
  branchCode: string;
  branchName: string;
  latitude?: number | null;
  longitude?: number | null;
}

/** Response of POST /auth/login and POST /auth/refresh. */
export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  userId: string;
  fullName: string;
  mobile: string | null;
  roleId: string;
  roleName: string;
  systemRole: boolean;
  permissions: string[];
  branches: Branch[];
  mustChangePassword: boolean;
  /**
   * false = the person must replace a password someone else set (and may have arrived by SMS
   * code, never told it), so they set a new one without a "current" password. Absent on older
   * servers: ask for it, as before.
   */
  currentPasswordRequired?: boolean;
  accessTokenExpiresInSeconds: number;
  inactivityTimeoutSeconds: number;
  /** Present ONLY on first login; null/absent for administrators. */
  deviceId?: string | null;
  /** false = branch/kiosk account with no attendance of its own. Absent on older servers. */
  hasEmployeeRecord?: boolean;
}

/** Response of GET /auth/me. */
export interface CurrentUser {
  userId: string;
  fullName: string;
  mobile: string | null;
  email: string | null;
  roleId: string;
  roleName: string;
  systemRole: boolean;
  permissions: string[];
  branches: Branch[];
  mustChangePassword: boolean;
  currentPasswordRequired?: boolean;
  hasEmployeeRecord?: boolean;
}

/** POST /auth/otp/request — always "sent", whether or not the number has an account. */
export interface OtpStartResponse {
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

/** POST /auth/otp/verify — the device id travels in the X-Device-Id header, not the body. */
export interface OtpVerifyRequest {
  phone: string;
  code: string;
  deviceLabel: string;
  platform: string;
}

/** POST /auth/forgot-password — the SMS code and the new password; answered like a sign-in. */
export interface ForgotPasswordRequest extends OtpVerifyRequest {
  newPassword: string;
}

export interface LoginRequest {
  mobile: string;
  password: string;
  /** Omit entirely on first login — never send null or "". */
  deviceId?: string;
  deviceLabel: string;
  platform: string;
}

/** What's persisted (mmkv) as the session mirror — no tokens beyond accessToken. */
export interface AuthSession {
  userId: string;
  fullName: string;
  mobile: string | null;
  roleId: string;
  roleName: string;
  systemRole: boolean;
  permissions: string[];
  branches: Branch[];
  mustChangePassword: boolean;
  /** Kept with the session so the forced password screen is right after the app was closed mid-way. */
  currentPasswordRequired?: boolean;
  accessToken: string;
  /** Idle sign-out window (web AuthContext). Optional: sessions cached before it was stored lack it. */
  inactivityTimeoutSeconds?: number;
  /** Same optionality: absent on sessions cached before the server sent it (see isTeamOnly). */
  hasEmployeeRecord?: boolean;
}

export function toSession(auth: AuthResponse): AuthSession {
  return {
    userId: auth.userId,
    fullName: auth.fullName,
    mobile: auth.mobile,
    roleId: auth.roleId,
    roleName: auth.roleName,
    systemRole: auth.systemRole,
    permissions: auth.permissions,
    branches: auth.branches,
    mustChangePassword: auth.mustChangePassword,
    currentPasswordRequired: auth.currentPasswordRequired,
    accessToken: auth.accessToken,
    inactivityTimeoutSeconds: auth.inactivityTimeoutSeconds,
    hasEmployeeRecord: auth.hasEmployeeRecord,
  };
}
