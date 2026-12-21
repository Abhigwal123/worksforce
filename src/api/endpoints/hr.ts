import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { HrActivity, HrDashboard } from '@/types/hrOverview';
import type {
  AssignableRole,
  Branch,
  BranchInput,
  Department,
  DepartmentInput,
  DeviceSession,
  DocumentType,
  DocumentTypeInput,
  EmployeeOption,
  PermissionModule,
  Role,
  RoleInput,
  UserAccount,
  UserInput,
} from '@/types/hr';

export interface UserQuery {
  term?: string;
  roleId?: string;
  /** Pickers: leave out blocked and deactivated accounts. */
  activeOnly?: boolean;
  page?: number;
  size?: number;
}

/** People core (gap-map step 4) + the lean lookups shared by admin forms. */
export const hrApi = {
  // ---- branches ----
  /** Full record either way — callers after only id/branchName (attendance-rules picker) just read a subset. */
  branches: (term?: string, activeOnly = false) => unwrap(apiClient.get<ApiResponse<Branch[]>>('/branches', { params: { term, activeOnly } })),
  createBranch: (body: BranchInput) => unwrap(apiClient.post<ApiResponse<Branch>>('/branches', body)),
  updateBranch: (id: string, body: BranchInput) => unwrap(apiClient.put<ApiResponse<Branch>>(`/branches/${id}`, body)),
  setBranchEnabled: (id: string, enabled: boolean) => unwrap(apiClient.patch<ApiResponse<Branch>>(`/branches/${id}/${enabled ? 'enable' : 'disable'}`)),

  // ---- HR overview (EMPLOYEE.UPDATE; 404 on an older server) ----
  dashboard: () => unwrap(apiClient.get<ApiResponse<HrDashboard>>('/hr/dashboard')),
  activity: (page: number, size: number) => unwrap(apiClient.get<ApiResponse<Page<HrActivity>>>('/hr/activity', { params: { page, size } })),

  // ---- departments ----
  departments: (term?: string, activeOnly = false) => unwrap(apiClient.get<ApiResponse<Department[]>>('/departments', { params: { term, activeOnly } })),
  createDepartment: (body: DepartmentInput) => unwrap(apiClient.post<ApiResponse<Department>>('/departments', body)),
  updateDepartment: (id: string, body: DepartmentInput) => unwrap(apiClient.put<ApiResponse<Department>>(`/departments/${id}`, body)),
  setDepartmentEnabled: (id: string, enabled: boolean) => unwrap(apiClient.patch<ApiResponse<Department>>(`/departments/${id}/${enabled ? 'enable' : 'disable'}`)),

  // ---- document types ----
  documentTypes: (activeOnly = false) => unwrap(apiClient.get<ApiResponse<DocumentType[]>>('/document-types', { params: { activeOnly } })),
  createDocumentType: (body: DocumentTypeInput) => unwrap(apiClient.post<ApiResponse<DocumentType>>('/document-types', body)),
  updateDocumentType: (id: string, body: DocumentTypeInput) => unwrap(apiClient.put<ApiResponse<DocumentType>>(`/document-types/${id}`, body)),
  setDocumentTypeEnabled: (id: string, enabled: boolean) =>
    unwrap(apiClient.patch<ApiResponse<DocumentType>>(`/document-types/${id}/${enabled ? 'enable' : 'disable'}`)),

  // ---- devices ----
  devices: (status: string | undefined, page: number, size: number) =>
    unwrap(apiClient.get<ApiResponse<Page<DeviceSession>>>('/devices', { params: { status, page, size } })),
  pendingDeviceCount: () => unwrap(apiClient.get<ApiResponse<number>>('/devices/pending-count')),
  approveDevice: (id: string) => unwrap(apiClient.post<ApiResponse<DeviceSession>>(`/devices/${id}/approve`)),
  revokeDevice: (id: string) => unwrap(apiClient.post<ApiResponse<DeviceSession>>(`/devices/${id}/revoke`)),
  /** Forgets ALL of a user's devices — not the same as revoking one (see DevicesScreen note). */
  resetUserDevices: (userId: string) => unwrap(apiClient.post<ApiResponse<void>>(`/devices/user/${userId}/reset`)),

  // ---- users ----
  searchUsers: (query: UserQuery = {}) => unwrap(apiClient.get<ApiResponse<Page<UserAccount>>>('/users', { params: query })),
  createUser: (body: UserInput) => unwrap(apiClient.post<ApiResponse<UserAccount>>('/users', body)),
  updateUser: (id: string, body: UserInput) => unwrap(apiClient.put<ApiResponse<UserAccount>>(`/users/${id}`, body)),
  blockUser: (id: string, reason?: string) => unwrap(apiClient.post<ApiResponse<UserAccount>>(`/users/${id}/block`, undefined, { params: { reason } })),
  unblockUser: (id: string) => unwrap(apiClient.post<ApiResponse<UserAccount>>(`/users/${id}/unblock`)),
  resetUserPassword: (id: string, newPassword: string, forceChangeAtNextLogin = true) =>
    unwrap(apiClient.post<ApiResponse<void>>(`/users/${id}/reset-password`, { newPassword, forceChangeAtNextLogin })),
  /** Ends the user's live sessions too (web comment) — call after updateUser, only when the role actually changed. */
  changeUserRole: (id: string, roleId: string) => unwrap(apiClient.post<ApiResponse<UserAccount>>(`/users/${id}/role`, { roleId })),
  remoteLogoutUser: (id: string) => unwrap(apiClient.post<ApiResponse<void>>(`/users/${id}/remote-logout`)),

  // ---- roles ----
  permissionCatalogue: () => unwrap(apiClient.get<ApiResponse<PermissionModule[]>>('/roles/permissions')),
  roles: () => unwrap(apiClient.get<ApiResponse<Role[]>>('/roles')),
  /** Needs USER.CREATE, not ROLE.VIEW. */
  assignableRoles: () => unwrap(apiClient.get<ApiResponse<AssignableRole[]>>('/roles/assignable')),
  role: (id: string) => unwrap(apiClient.get<ApiResponse<Role>>(`/roles/${id}`)),
  createRole: (body: RoleInput) => unwrap(apiClient.post<ApiResponse<Role>>('/roles', body)),
  updateRole: (id: string, body: RoleInput) => unwrap(apiClient.put<ApiResponse<Role>>(`/roles/${id}`, body)),
  deleteRole: (id: string) => unwrap(apiClient.delete<ApiResponse<void>>(`/roles/${id}`)),
  setRoleEnabled: (id: string, enabled: boolean) => unwrap(apiClient.patch<ApiResponse<Role>>(`/roles/${id}/${enabled ? 'enable' : 'disable'}`)),

  /** One page of the picker list (the server gives at most 200 a page); hooks/useHr loops every page. */
  employees: (size = 200, employment: 'ACTIVE' | 'LEFT' = 'ACTIVE', page = 0) => unwrap(apiClient.get<ApiResponse<Page<EmployeeOption>>>('/employees', { params: { size, employment, page } })),
};
