import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse } from '@/types/api';
import type { BranchStockPage, ItemStock, StockBranch, StockStatus } from '@/types/stock';

/** Branch stock, read from APX by the backend every hour. */
export const stockApi = {
  /** The picker's list — STOCK.VIEW only, no BRANCH.VIEW needed. Sorted by name. */
  branches: () => unwrap(apiClient.get<ApiResponse<StockBranch[]>>('/stock/branches')),
  item: (itemId: string) => unwrap(apiClient.get<ApiResponse<ItemStock>>(`/stock/items/${itemId}`)),
  branch: (q: { branchId?: string; status: StockStatus; search?: string; sort: string; page: number; size: number }) =>
    unwrap(apiClient.get<ApiResponse<BranchStockPage>>('/stock/branch', { params: q })),
};
