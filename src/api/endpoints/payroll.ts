import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type {
  GeneratePayslipBody,
  Payslip,
  PayslipQuery,
  SalaryComponent,
  SalaryComponentInput,
  SalaryStructure,
  SalaryStructureInput,
} from '@/types/employee';
import type { PaymentState } from '@/types/salarySlips';

/**
 * Salary components master, an employee's salary structure, and payslips.
 */
export const payrollApi = {
  components: () => unwrap(apiClient.get<ApiResponse<SalaryComponent[]>>('/payroll/components', { params: { activeOnly: false } })),
  createComponent: (body: SalaryComponentInput) => unwrap(apiClient.post<ApiResponse<SalaryComponent>>('/payroll/components', body)),
  updateComponent: (id: string, body: SalaryComponentInput) => unwrap(apiClient.put<ApiResponse<SalaryComponent>>(`/payroll/components/${id}`, body)),
  disableComponent: (id: string) => unwrap(apiClient.patch<ApiResponse<SalaryComponent>>(`/payroll/components/${id}/disable`)),
  enableComponent: (id: string) => unwrap(apiClient.patch<ApiResponse<SalaryComponent>>(`/payroll/components/${id}/enable`)),
  activeComponents: () => unwrap(apiClient.get<ApiResponse<SalaryComponent[]>>('/payroll/components', { params: { activeOnly: true } })),
  salaryHistory: (employeeId: string) => unwrap(apiClient.get<ApiResponse<SalaryStructure[]>>(`/payroll/salary/${employeeId}/history`)),
  setSalary: (employeeId: string, body: SalaryStructureInput) => unwrap(apiClient.post<ApiResponse<SalaryStructure>>(`/payroll/salary/${employeeId}`, body)),
  payslips: (query: PayslipQuery) => unwrap(apiClient.get<ApiResponse<Page<Payslip>>>('/payroll/payslips', { params: query })),
  payslip: (id: string) => unwrap(apiClient.get<ApiResponse<Payslip>>(`/payroll/payslips/${id}`)),
  /** One of the caller's own released payslips. Needs no payroll permission. */
  myPayslip: (id: string) => unwrap(apiClient.get<ApiResponse<Payslip>>(`/payroll/payslips/mine/${id}`)),
  generatePayslip: (body: GeneratePayslipBody) => unwrap(apiClient.post<ApiResponse<Payslip>>('/payroll/payslips', body)),
  approvePayslip: (id: string) => unwrap(apiClient.patch<ApiResponse<Payslip>>(`/payroll/payslips/${id}/approve`)),
  releasePayslip: (id: string) => unwrap(apiClient.patch<ApiResponse<Payslip>>(`/payroll/payslips/${id}/release`)),
  /** PAYROLL.APPROVE, approved or released slips only; PAID needs the date. */
  setPayment: (id: string, body: { paymentState: PaymentState; paidOn?: string }) =>
    unwrap(apiClient.patch<ApiResponse<Payslip>>(`/payroll/payslips/${id}/payment`, body)),
  discardPayslip: async (id: string) => { await apiClient.delete(`/payroll/payslips/${id}`); },
};
