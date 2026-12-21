import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { DocumentRequest, MyDocument, MyDocuments, RequestState, StaffDocument, StaffDocumentQuery } from '@/types/documents';
import type { EmployeeDocument } from '@/types/employee';

// A scan on shop Wi-Fi takes far longer than the 15 s an ordinary call is given.
const UPLOAD = { timeout: 120_000 };

export type UploadFile = File;

const part = (file: UploadFile) => file as unknown as Blob;

/** The signed-in person's own documents. Needs no permission. */
export const myDocumentsApi = {
  list: () => unwrap(apiClient.get<ApiResponse<MyDocuments>>('/me/documents')),
  upload: ({ documentTypeId, file, replacesId }: { documentTypeId: string; file: UploadFile; replacesId?: string }) => {
    const form = new FormData();
    form.append('documentTypeId', documentTypeId);
    form.append('file', part(file));
    if (replacesId) form.append('replacesId', replacesId);
    return unwrap(apiClient.post<ApiResponse<MyDocument>>('/me/documents', form, UPLOAD));
  },
  filePath: (id: string) => `/me/documents/${id}/file`,
};

/** HR's side — EMPLOYEE.DOCUMENTS. Upload, verify and delete for one employee stay in `employeesApi`. */
export const staffDocumentsApi = {
  list: (query: StaffDocumentQuery) => unwrap(apiClient.get<ApiResponse<Page<StaffDocument>>>('/employee-documents', { params: query })),
  filePath: (id: string) => `/employee-documents/${id}/file`,
  reject: (id: string, reason: string) => unwrap(apiClient.patch<ApiResponse<EmployeeDocument>>(`/employee-documents/${id}/reject`, { reason })),
  /** A blank comment clears it. */
  comment: (id: string, comment: string) => unwrap(apiClient.patch<ApiResponse<EmployeeDocument>>(`/employee-documents/${id}/comment`, { comment })),
  replace: (id: string, file: UploadFile) => {
    const form = new FormData();
    form.append('file', part(file));
    return unwrap(apiClient.post<ApiResponse<EmployeeDocument>>(`/employee-documents/${id}/replace`, form, UPLOAD));
  },
  requests: (query: { employeeId?: string; state?: RequestState }) =>
    unwrap(apiClient.get<ApiResponse<DocumentRequest[]>>('/document-requests', { params: query })),
  request: (employeeId: string, body: { documentTypeId: string; note?: string }) =>
    unwrap(apiClient.post<ApiResponse<DocumentRequest>>(`/employees/${employeeId}/document-requests`, body)),
  cancelRequest: (id: string) => unwrap(apiClient.patch<ApiResponse<DocumentRequest>>(`/document-requests/${id}/cancel`)),
};
