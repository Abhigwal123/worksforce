import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { UploadBatch, UploadPreview, UploadTarget } from '@/types/upload';

/**
 * Bulk Excel upload, shared by every module (gap-map: lands with step 4 —
 * users — reused here for step 5's Employees import). Same flow for all
 * nine targets: download a template, upload the filled file, read the
 * preview, then confirm or reject. Nothing reaches the live tables until
 * confirm.
 *
 * Whole paths (not path segments) because the branch sheet doesn't fit the
 * `/{module}/upload` shape — it hangs off the staff upload as
 * `/users/upload/branches`.
 */
const BASE: Record<UploadTarget, string> = {
  BRAND: '/brands/upload',
  CATEGORY: '/categories/upload',
  ITEM: '/items/upload',
  USER: '/users/upload',
  USER_BRANCH: '/users/upload/branches',
  PRICE: '/prices/upload',
  EMPLOYEE: '/employees/upload',
  DEPARTMENT: '/departments/upload',
  BRANCH: '/branches/upload',
};

export const uploadsApi = {
  templatePath: (target: UploadTarget) => `${BASE[target]}/template`,

  /** Sends the filled workbook and returns the preview. Nothing is written yet. */
  upload: (target: UploadTarget, file: File) => {
    const form = new FormData();
    form.append('file', file as unknown as Blob);
    return unwrap(apiClient.post<ApiResponse<UploadPreview>>(BASE[target], form, { timeout: 60000 }));
  },

  /** Applies the valid rows. Synchronous and slow on a large file — the caller blocks the screen. */
  confirm: (batchId: string) => unwrap(apiClient.post<ApiResponse<UploadBatch>>(`/uploads/${batchId}/confirm`, undefined, { timeout: 120000 })),

  /** Discards the batch. Its rows are kept, so the errors stay readable. */
  reject: (batchId: string) => unwrap(apiClient.post<ApiResponse<UploadBatch>>(`/uploads/${batchId}/reject`)),

  /** Past uploads for one module, newest first. A refused file appears here too. */
  history: (target: UploadTarget, page: number, size: number) => unwrap(apiClient.get<ApiResponse<Page<UploadBatch>>>('/uploads', { params: { target, page, size } })),
};
