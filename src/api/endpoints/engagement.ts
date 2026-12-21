import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse } from '@/types/api';
import type { Item } from '@/types/item';

/**
 * Self-scoped, no extra permission enforced server-side — gated only by
 * ENGAGEMENT.VIEW at the tab/UI level, same as web's STAFF_SCREENS (plan §3.3).
 */
export const engagementApi = {
  favourites: () => unwrap(apiClient.get<ApiResponse<Item[]>>('/me/favourites')),

  addFavourite: (itemId: string) => apiClient.post(`/me/favourites/${itemId}`),

  removeFavourite: (itemId: string) => apiClient.delete(`/me/favourites/${itemId}`),

  recent: () => unwrap(apiClient.get<ApiResponse<Item[]>>('/me/recent')),
};
