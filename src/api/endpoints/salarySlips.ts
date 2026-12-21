import type { UploadFile } from '@/api/endpoints/documents';
import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse } from '@/types/api';
import type { BulkSlipResult, MySlips, SlipAccessRow, SlipFile, SlipSource } from '@/types/salarySlips';

const UPLOAD = { timeout: 120_000 };
/** Up to 20 MB in one request (utils/slipBatches). */
const BULK = { timeout: 300_000 };

const part = (file: UploadFile) => file as unknown as Blob;

/** The signed-in person's own slips. Needs no permission. */
export const mySlipsApi = {
  list: (year?: number) => unwrap(apiClient.get<ApiResponse<MySlips>>('/me/salary-slips', { params: { year } })),
  filePath: (source: SlipSource, id: string) => `/me/salary-slips/${source.toLowerCase()}/${id}/file`,
};

/** PDF slips payroll uploads — PAYROLL.VIEW / GENERATE / APPROVE. */
export const slipFilesApi = {
  list: (query: { month?: string; employeeId?: string; history?: boolean }) =>
    unwrap(apiClient.get<ApiResponse<SlipFile[]>>('/payroll/slip-files', { params: query })),
  upload: ({ employeeId, month, file, replace }: { employeeId: string; month: string; file: UploadFile; replace: boolean }) => {
    const form = new FormData();
    form.append('employeeId', employeeId);
    form.append('month', month);
    form.append('replace', String(replace));
    form.append('file', part(file));
    return unwrap(apiClient.post<ApiResponse<SlipFile>>('/payroll/slip-files', form, UPLOAD));
  },
  /** Each file is matched to a person by its name (the employee code). */
  bulk: ({ month, files, replace }: { month: string; files: UploadFile[]; replace: boolean }) => {
    const form = new FormData();
    form.append('month', month);
    form.append('replace', String(replace));
    files.forEach((file) => form.append('files', part(file)));
    return unwrap(apiClient.post<ApiResponse<{ results: BulkSlipResult[] }>>('/payroll/slip-files/bulk', form, BULK));
  },
  remove: (id: string) => unwrap(apiClient.delete<ApiResponse<void>>(`/payroll/slip-files/${id}`)),
  filePath: (id: string) => `/payroll/slip-files/${id}/file`,
  access: (month: string) => unwrap(apiClient.get<ApiResponse<SlipAccessRow[]>>('/payroll/slip-access', { params: { month } })),
};
