import { apiClient, unwrapNullable, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { WeekOffSelection } from '@/types/attendance';
import type { LeaveApplyBody, LeaveBalance, LeaveRequest, LeaveType } from '@/types/leave';

export interface LeaveTypeInput {
  typeCode: string;
  typeName: string;
  /** Half days — a 12-day quota is sent as 24. Omit when tracksBalance is false. */
  annualQuotaHalfDays?: number;
  tracksBalance?: boolean;
  /** false = unpaid: it comes off the salary, and the server refuses it with a balance to track. */
  paid?: boolean;
  /** Sent back on edit: the server replaces both with what arrives, so leaving them out erases them. */
  description?: string;
  displayOrder?: number;
}

export const leaveApi = {
  listTypes: () => unwrap(apiClient.get<ApiResponse<LeaveType[]>>('/leave/types', { params: { activeOnly: true } })),

  /** LEAVE.CONFIG admin list — includes disabled types, unlike listTypes(). */
  listAllTypes: () => unwrap(apiClient.get<ApiResponse<LeaveType[]>>('/leave/types', { params: { activeOnly: false } })),

  createType: (body: LeaveTypeInput) => unwrap(apiClient.post<ApiResponse<LeaveType>>('/leave/types', body)),
  updateType: (id: string, body: LeaveTypeInput) => unwrap(apiClient.put<ApiResponse<LeaveType>>(`/leave/types/${id}`, body)),
  setTypeEnabled: (id: string, enabled: boolean) => unwrap(apiClient.patch<ApiResponse<LeaveType>>(`/leave/types/${id}/${enabled ? 'enable' : 'disable'}`)),

  /** `[]` if the caller has no employee record — server may answer `null`, normalise here (plan §3.5). */
  balances: async () => (await unwrapNullable(apiClient.get<ApiResponse<LeaveBalance[] | null>>('/leave/balances'))) ?? [],

  apply: (body: LeaveApplyBody) => unwrap(apiClient.post<ApiResponse<LeaveRequest>>('/leave/requests', body)),

  mine: (query: { state?: string; page?: number; size?: number } = {}) =>
    unwrap(apiClient.get<ApiResponse<Page<LeaveRequest>>>('/leave/requests/mine', { params: query })),

  /** Everything the caller may decide on — server scopes it by hierarchy. */
  withMe: (query: { state?: string; page?: number; size?: number } = {}) =>
    unwrap(apiClient.get<ApiResponse<Page<LeaveRequest>>>('/leave/requests', { params: query })),

  /** Gate on `canDecide`. Remarks optional to approve, required to reject (web rule). */
  approve: (id: string, remarks?: string) =>
    unwrap(apiClient.patch<ApiResponse<LeaveRequest>>(`/leave/requests/${id}/approve`, { remarks })),
  reject: (id: string, remarks: string) =>
    unwrap(apiClient.patch<ApiResponse<LeaveRequest>>(`/leave/requests/${id}/reject`, { remarks })),

  get: (id: string) => unwrap(apiClient.get<ApiResponse<LeaveRequest>>(`/leave/requests/${id}`)),

  /** Gate the withdraw action on `canWithdraw`, not on `requestStatus === "PENDING"` (plan §3.5). */
  withdraw: (id: string) => unwrap(apiClient.patch<ApiResponse<LeaveRequest>>(`/leave/requests/${id}/withdraw`)),

  /** Approved leave that has not started; gate on `canCancel`. The reason is required. */
  cancel: (id: string, remarks: string) =>
    unwrap(apiClient.patch<ApiResponse<LeaveRequest>>(`/leave/requests/${id}/cancel`, { remarks })),

  /** LEAVE.APPROVE — xlsx, a year at most; fetched by `openFile`, not through axios. */
  reportPath: (from: string, to: string) => `/leave/report?from=${from}&to=${to}`,

  /** `null` when the caller has no employee record yet — normalise, don't treat as an error. */
  weekOffs: (month: string) =>
    unwrapNullable(apiClient.get<ApiResponse<WeekOffSelection | null>>('/leave/week-offs', { params: { month } })),

  /** Replaces the WHOLE month's selection — not additive. */
  setWeekOffs: (month: string, dates: string[]) =>
    unwrap(apiClient.post<ApiResponse<WeekOffSelection>>('/leave/week-offs', { month, dates })),
};
