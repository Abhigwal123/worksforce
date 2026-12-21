import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse } from '@/types/api';
import type { AuthResponse, CurrentUser, ForgotPasswordRequest, LoginRequest, OtpStartResponse, OtpVerifyRequest } from '@/types/auth';

export const authApi = {
  login: (body: LoginRequest) => unwrap(apiClient.post<ApiResponse<AuthResponse>>('/auth/login', body)),

  otpRequest: (phone: string) => unwrap(apiClient.post<ApiResponse<OtpStartResponse>>('/auth/otp/request', { phone })),

  /** Same response as login. Device id as a header (backend contract), sent only when we have one. */
  otpVerify: (body: OtpVerifyRequest, deviceId: string | null) =>
    unwrap(apiClient.post<ApiResponse<AuthResponse>>('/auth/otp/verify', body, deviceId ? { headers: { 'X-Device-Id': deviceId } } : undefined)),

  /** "Forgot password": the SMS code proves the phone; the server sets the new password and signs the person in. */
  forgotPassword: (body: ForgotPasswordRequest, deviceId: string | null) =>
    unwrap(apiClient.post<ApiResponse<AuthResponse>>('/auth/forgot-password', body, deviceId ? { headers: { 'X-Device-Id': deviceId } } : undefined)),

  refresh: (refreshToken: string) =>
    unwrap(apiClient.post<ApiResponse<AuthResponse>>('/auth/refresh', { refreshToken })),

  logout: (refreshToken: string | null) =>
    // Fire-and-forget by contract (server answers 200 even for an unknown/expired
    // token) — caller doesn't need to await success, just not crash on failure.
    apiClient.post('/auth/logout', refreshToken ? { refreshToken } : {}).catch(() => undefined),

  me: () => unwrap(apiClient.get<ApiResponse<CurrentUser>>('/auth/me')),

  /**
   * `currentPassword` is left out when the server says `currentPasswordRequired: false`: someone else
   * set the password (an upload, an administrator), or the person signs in by SMS code and has none.
   */
  changePassword: (currentPassword: string | undefined, newPassword: string) =>
    apiClient.post<ApiResponse<null>>('/auth/change-password', currentPassword ? { currentPassword, newPassword } : { newPassword }),
};
