import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse } from '@/types/api';
import type { StaffDashboard } from '@/types/dashboard';

export const dashboardApi = {
  /** Engagement numbers — only called when ENGAGEMENT.VIEW is held (plan §11 DashboardScreen). */
  get: () => unwrap(apiClient.get<ApiResponse<StaffDashboard>>('/me/dashboard')),
};
