import { apiClient, unwrap } from '@/api/client';
import type { UploadFile as PickedFile } from '@/api/endpoints/documents';
import type { ApiResponse, Page } from '@/types/api';
import type { Notice, NoticeAttachment, NoticeBody, NotificationItem } from '@/types/engagementFeed';

/** Web api/notifications.ts */
export const notificationsApi = {
  feed: (page: number, size: number) => unwrap(apiClient.get<ApiResponse<Page<NotificationItem>>>('/notifications', { params: { page, size } })),
  unreadCount: () => unwrap(apiClient.get<ApiResponse<number>>('/notifications/unread-count')),
  markRead: (id: string) => apiClient.post(`/notifications/${id}/read`),
};

/** Web api/notices.ts — the board (live, pinned first) vs `/all` (managers: scheduled + expired too). */
export const noticesApi = {
  board: (page: number, size: number) => unwrap(apiClient.get<ApiResponse<Page<Notice>>>('/notices', { params: { page, size } })),
  all: (page: number, size: number) => unwrap(apiClient.get<ApiResponse<Page<Notice>>>('/notices/all', { params: { page, size } })),
  /** The only read carrying readCount/readBy, and fresh attachment links. */
  get: (id: string) => unwrap(apiClient.get<ApiResponse<Notice>>(`/notices/${id}`)),
  create: (body: NoticeBody) => unwrap(apiClient.post<ApiResponse<Notice>>('/notices', body)),
  /** Editing does not announce again (server rule). */
  update: (id: string, body: NoticeBody) => unwrap(apiClient.put<ApiResponse<Notice>>(`/notices/${id}`, body)),
  /** Soft delete — read receipts stay. */
  remove: (id: string) => apiClient.delete(`/notices/${id}`),
  /** Idempotent; keeps the first read time. */
  markRead: (id: string) => apiClient.post(`/notices/${id}/read`),
  unreadCount: () => unwrap(apiClient.get<ApiResponse<number>>('/notices/unread-count')),
  /** PDFs and images, 10 MB each. */
  attach: (id: string, file: PickedFile) => {
    const form = new FormData();
    form.append('file', file);
    return unwrap(apiClient.post<ApiResponse<NoticeAttachment>>(`/notices/${id}/attachments`, form, { timeout: 60_000 }));
  },
  detach: (attachmentId: string) => apiClient.delete(`/notices/attachments/${attachmentId}`),
};
