import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { IncentiveEntry, IncentivePersonTotals, IncentiveProblems, IncentiveRecalculateResult, IncentiveTotals } from '@/types/incentive';

/** The sales incentive ledger. Every amount is paise; ranges up to 366 days. */
export const incentiveApi = {
  mine: (from: string, to: string) => unwrap(apiClient.get<ApiResponse<IncentiveTotals>>('/incentives/me', { params: { from, to } })),
  myEntries: (from: string, to: string, page: number, size: number) =>
    unwrap(apiClient.get<ApiResponse<Page<IncentiveEntry>>>('/incentives/me/entries', { params: { from, to, page, size } })),
  summary: (from: string, to: string) => unwrap(apiClient.get<ApiResponse<IncentivePersonTotals[]>>('/incentives/summary', { params: { from, to } })),
  entries: (employeeId: string, from: string, to: string, page: number, size: number) =>
    unwrap(apiClient.get<ApiResponse<Page<IncentiveEntry>>>(`/incentives/employees/${employeeId}/entries`, { params: { from, to, page, size } })),
  // Administrator only — the server answers 403 to anyone else.
  problems: (from: string, to: string) =>
    unwrap(apiClient.get<ApiResponse<IncentiveProblems>>('/incentives/problems', { params: { from, to } })),
  recalculate: (from: string, to: string) =>
    unwrap(apiClient.post<ApiResponse<IncentiveRecalculateResult>>('/incentives/recalculate', null, { params: { from, to } })),
};
