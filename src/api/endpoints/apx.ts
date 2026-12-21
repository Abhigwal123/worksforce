import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { ApxSyncRun } from '@/types/apx';

export type SyncKind = 'prices' | 'stock' | 'sales';

/** Manual APX syncs — APX.SYNC_PRICE / APX.SYNC_STOCK, plus sales (Administrator only). */
export const apxApi = {
  latest: (kind: SyncKind) =>
    unwrap(apiClient.get<ApiResponse<Page<ApxSyncRun>>>(`/apx/${kind}/runs`, { params: { page: 0, size: 1 } })).then((p) => p.content[0] ?? null),
  // The server always writes for non-administrators; apply=true makes the Administrator's tap write too.
  sync: (kind: SyncKind, range?: { from?: string; to?: string }) =>
    unwrap(
      apiClient.post<ApiResponse<ApxSyncRun>>(`/apx/${kind}/sync`, null, {
        params: kind === 'prices' ? { apply: true } : kind === 'sales' ? range : undefined,
      }),
    ),
};
