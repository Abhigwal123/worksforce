import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { AdminDashboard, AuditLog, CompanyAnalytics, EmployeeAnalytics, InactiveUser, LoginActivity, StaffActivitySummary, TopModel } from '@/types/oversight';

/** Web api/admin.ts reports + audit, api/analytics.ts company figures. */
export const oversightApi = {
  dashboard: () => unwrap(apiClient.get<ApiResponse<AdminDashboard>>('/reports/dashboard')),
  topModels: (days: number, limit: number) => unwrap(apiClient.get<ApiResponse<TopModel[]>>('/reports/top-models', { params: { days, limit } })),
  loginActivity: (page: number, size: number) => unwrap(apiClient.get<ApiResponse<Page<LoginActivity>>>('/reports/login-activity', { params: { page, size } })),
  inactiveUsers: (inactiveDays: number, page: number, size: number) =>
    unwrap(apiClient.get<ApiResponse<Page<InactiveUser>>>('/reports/inactive-users', { params: { inactiveDays, page, size } })),
  staffActivity: () => unwrap(apiClient.get<ApiResponse<StaffActivitySummary>>('/reports/staff-activity')),
  staffActivityExportPath: '/reports/staff-activity/export',
  audit: (entityType: string | undefined, page: number, size: number) => unwrap(apiClient.get<ApiResponse<Page<AuditLog>>>('/audit', { params: { entityType, page, size } })),
  /** 400 RANGE_TOO_LONG past the server's limit. */
  analytics: (from: string, to: string) => unwrap(apiClient.get<ApiResponse<CompanyAnalytics>>('/analytics/company', { params: { from, to, topN: 5 } })),
  employeeAnalytics: (employeeId: string, from: string, to: string) =>
    unwrap(apiClient.get<ApiResponse<EmployeeAnalytics>>(`/analytics/employee/${employeeId}`, { params: { from, to } })),
};
