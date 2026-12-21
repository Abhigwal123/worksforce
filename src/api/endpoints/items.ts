import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type {
  Brand,
  BrandInput,
  Category,
  CategoryInput,
  Item,
  ItemBody,
  ItemSearchQuery,
  PriceBody,
  PriceChange,
  PriceChangeState,
  PriceHistoryEntry,
  PriceView,
} from '@/types/item';

const onOff = (enabled: boolean) => (enabled ? 'enable' : 'disable');

export const itemsApi = {
  list: (query: ItemSearchQuery = {}) => unwrap(apiClient.get<ApiResponse<Page<Item>>>('/items', { params: query })),

  get: (id: string) => unwrap(apiClient.get<ApiResponse<Item>>(`/items/${id}`)),
  create: (body: ItemBody) => unwrap(apiClient.post<ApiResponse<Item>>('/items', body)),
  update: (id: string, body: ItemBody) => unwrap(apiClient.put<ApiResponse<Item>>(`/items/${id}`, body)),
  setEnabled: (id: string, enabled: boolean) => unwrap(apiClient.patch<ApiResponse<Item>>(`/items/${id}/${onOff(enabled)}`)),
  remove: async (id: string) => {
    await apiClient.delete(`/items/${id}`);
  },

  /**
   * 404 when the item has no live price right now — the caller treats that
   * as an empty "no price set" state, never a generic error toast (plan §3.3).
   */
  price: (itemId: string) => unwrap(apiClient.get<ApiResponse<PriceView>>(`/prices/item/${itemId}`)),
  priceHistory: (itemId: string, page: number, size: number) =>
    unwrap(apiClient.get<ApiResponse<Page<PriceHistoryEntry>>>(`/prices/item/${itemId}/history`, { params: { page, size } })),
  /** Prices that haven't started — the only ones that can still be edited or cancelled. */
  scheduledPrices: (page: number, size: number) => unwrap(apiClient.get<ApiResponse<Page<PriceView>>>('/prices/scheduled', { params: { page, size } })),
  priceApprovals: (state: PriceChangeState, page: number, size: number) =>
    unwrap(apiClient.get<ApiResponse<Page<PriceChange>>>('/prices/approvals', { params: { state, page, size } })),
  decidePrices: (ids: string[], approve: boolean) =>
    unwrap(apiClient.post<ApiResponse<number>>(`/prices/approvals/${approve ? 'approve' : 'reject'}`, { ids })),
  setPrice: (body: PriceBody) => unwrap(apiClient.post<ApiResponse<PriceView[]>>('/prices', body)),
  /** Only before the price starts — otherwise 409 PRICE_ALREADY_LIVE. */
  updatePrice: (priceId: string, body: PriceBody) => unwrap(apiClient.put<ApiResponse<PriceView>>(`/prices/${priceId}`, body)),
  cancelPrice: async (priceId: string) => {
    await apiClient.delete(`/prices/${priceId}`);
  },

  brands: () => unwrap(apiClient.get<ApiResponse<Brand[]>>('/brands')),
  createBrand: (body: BrandInput) => unwrap(apiClient.post<ApiResponse<Brand>>('/brands', body)),
  updateBrand: (id: string, body: BrandInput) => unwrap(apiClient.put<ApiResponse<Brand>>(`/brands/${id}`, body)),
  setBrandEnabled: (id: string, enabled: boolean) => unwrap(apiClient.patch<ApiResponse<Brand>>(`/brands/${id}/${onOff(enabled)}`)),

  categories: () => unwrap(apiClient.get<ApiResponse<Category[]>>('/categories')),
  createCategory: (body: CategoryInput) => unwrap(apiClient.post<ApiResponse<Category>>('/categories', body)),
  updateCategory: (id: string, body: CategoryInput) => unwrap(apiClient.put<ApiResponse<Category>>(`/categories/${id}`, body)),
  setCategoryEnabled: (id: string, enabled: boolean) => unwrap(apiClient.patch<ApiResponse<Category>>(`/categories/${id}/${onOff(enabled)}`)),
};
