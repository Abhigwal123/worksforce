import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { SalesInvoice, SalespersonMapping, SalesSummary, UnmappedSalesperson } from '@/types/sales';

/** Sales per salesperson, read from APX invoices by the backend each morning. */
export const salesApi = {
  summary: (from: string, to: string) => unwrap(apiClient.get<ApiResponse<SalesSummary>>('/sales/summary', { params: { from, to } })),
  invoices: (employeeId: string, from: string, to: string, page: number, size: number) =>
    unwrap(apiClient.get<ApiResponse<Page<SalesInvoice>>>(`/sales/employees/${employeeId}/invoices`, { params: { from, to, page, size } })),
  // Administrator only — the server answers 403 to anyone else.
  unmapped: () => unwrap(apiClient.get<ApiResponse<UnmappedSalesperson[]>>('/apx/sales/unmapped')),
  mappings: () => unwrap(apiClient.get<ApiResponse<SalespersonMapping[]>>('/apx/sales/mappings')),
  map: (body: { apxCode?: string | null; apxName?: string | null; employeeId: string }) =>
    unwrap(apiClient.post<ApiResponse<SalespersonMapping>>('/apx/sales/mappings', body)),
  unmap: (id: string) => unwrap(apiClient.delete<ApiResponse<null>>(`/apx/sales/mappings/${id}`)),
};
