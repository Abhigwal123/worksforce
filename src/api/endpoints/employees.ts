import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { Employee, EmployeeDocument, EmployeeInput } from '@/types/employee';

// A scan or a camera photo on shop Wi-Fi takes far longer than the 15 s an ordinary call is given.
const UPLOAD = { timeout: 120_000 };

export interface EmployeeQuery {
  term?: string;
  departmentId?: string;
  /** ACTIVE = not left yet (serving notice counts as active); LEFT = Resigned/Exited with exit date passed. */
  employment?: 'ACTIVE' | 'LEFT';
  page?: number;
  size?: number;
}

type ExportQuery = Pick<EmployeeQuery, 'term' | 'departmentId' | 'employment'>;

/** Employees (gap-map step 5): record, photo/ID card, documents. Salary and letters are separate files, matching the web's own split. */
export const employeesApi = {
  list: (query: EmployeeQuery = {}) => unwrap(apiClient.get<ApiResponse<Page<Employee>>>('/employees', { params: query })),
  /** The list as a spreadsheet, under the same filters. Needs EMPLOYEE.VIEW and EMPLOYEE.EXPORT; fetched by services/files. */
  exportPath: (query: ExportQuery) => {
    const params = Object.entries(query)
      .filter(([, value]) => value)
      .map(([key, value]) => `${key}=${encodeURIComponent(value as string)}`)
      .join('&');
    return params ? `/employees/export?${params}` : '/employees/export';
  },
  /** Your own record, for anybody signed in. 404 when the account has none. */
  me: () => unwrap(apiClient.get<ApiResponse<Employee>>('/employees/me')),
  get: (id: string) => unwrap(apiClient.get<ApiResponse<Employee>>(`/employees/${id}`)),
  create: (body: EmployeeInput) => unwrap(apiClient.post<ApiResponse<Employee>>('/employees', body)),
  /** EMPLOYEE.CREATE — the next free code, continuing the numbering the company already uses. Only a suggestion: saving still checks it is not taken. */
  nextCode: () => unwrap(apiClient.get<ApiResponse<{ code: string | null }>>('/employees/next-code')),
  update: (id: string, body: EmployeeInput) => unwrap(apiClient.put<ApiResponse<Employee>>(`/employees/${id}`, body)),

  /** The record only (enable needs EMPLOYEE.UPDATE, disable EMPLOYEE.DELETE). Stopping a sign-in is a user action. */
  /** The full new list of branches; the first is their primary. */
  transfer: (id: string, branchIds: string[]) => unwrap<Employee>(apiClient.post(`/employees/${id}/transfer`, { branchIds })),

  setEnabled: (id: string, enabled: boolean) => unwrap(apiClient.patch<ApiResponse<Employee>>(`/employees/${id}/${enabled ? 'enable' : 'disable'}`)),

  /** The badge photo — not the kiosk face-enrolment capture (see faceCapture.ts). Uploading again replaces + deletes the old file. */
  uploadPhoto: (employeeId: string, photo: File) => {
    const form = new FormData();
    form.append('file', photo as unknown as Blob);
    return unwrap(apiClient.post<ApiResponse<Employee>>(`/employees/${employeeId}/photo`, form, UPLOAD));
  },
  deletePhoto: (employeeId: string) => unwrap(apiClient.delete<ApiResponse<Employee>>(`/employees/${employeeId}/photo`)),

  idCardPath: (id: string) => `/id-cards/${id}`,
  documents: (employeeId: string) => unwrap(apiClient.get<ApiResponse<EmployeeDocument[]>>(`/employees/${employeeId}/documents`)),
  uploadDocument: (employeeId: string, documentTypeId: string, file: File) => {
    const form = new FormData();
    form.append('file', file as unknown as Blob);
    return unwrap(apiClient.post<ApiResponse<EmployeeDocument>>(`/employees/${employeeId}/documents`, form, { ...UPLOAD, params: { documentTypeId } }));
  },
  verifyDocument: (id: string) => unwrap(apiClient.patch<ApiResponse<EmployeeDocument>>(`/employee-documents/${id}/verify`)),
  deleteDocument: (id: string) => unwrap(apiClient.delete<ApiResponse<void>>(`/employee-documents/${id}`)),
};
