import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { Asset, AssetAssignBody, AssetBody, AssetCategory, AssetCategoryBody, AssetQuery, AssetReturnBody } from '@/types/asset';
import type { MyAsset } from '@/types/engagementFeed';

/**
 * Web api/assets.ts. Assignments are windows: issuing closes whatever holds
 * the asset and opens a new row, so there is no move endpoint — issuing again
 * is the move.
 */
export const assetsApi = {
  /** What this person holds (ASSET.VIEW_OWN). */
  mine: () => unwrap(apiClient.get<ApiResponse<MyAsset[]>>('/assets/mine')),

  list: (query: AssetQuery) => unwrap(apiClient.get<ApiResponse<Page<Asset>>>('/assets', { params: query })),
  /** The single read is the one that carries `history`. */
  get: (id: string) => unwrap(apiClient.get<ApiResponse<Asset>>(`/assets/${id}`)),
  create: (body: AssetBody) => unwrap(apiClient.post<ApiResponse<Asset>>('/assets', body)),
  update: (id: string, body: AssetBody) => unwrap(apiClient.put<ApiResponse<Asset>>(`/assets/${id}`, body)),
  assign: (id: string, body: AssetAssignBody) => unwrap(apiClient.post<ApiResponse<Asset>>(`/assets/${id}/assign`, body)),
  takeBack: (id: string, body: AssetReturnBody) => unwrap(apiClient.post<ApiResponse<Asset>>(`/assets/${id}/return`, body)),
  retire: (id: string, state: string, reason?: string) => unwrap(apiClient.post<ApiResponse<Asset>>(`/assets/${id}/retire`, null, { params: { state, reason } })),

  categories: (activeOnly: boolean) => unwrap(apiClient.get<ApiResponse<AssetCategory[]>>('/asset-categories', { params: { activeOnly } })),
  createCategory: (body: AssetCategoryBody) => unwrap(apiClient.post<ApiResponse<AssetCategory>>('/asset-categories', body)),
  updateCategory: (id: string, body: AssetCategoryBody) => unwrap(apiClient.put<ApiResponse<AssetCategory>>(`/asset-categories/${id}`, body)),
  setCategoryEnabled: (id: string, enabled: boolean) =>
    unwrap(apiClient.patch<ApiResponse<AssetCategory>>(`/asset-categories/${id}/${enabled ? 'enable' : 'disable'}`)),
};
