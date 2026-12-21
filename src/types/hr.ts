/**
 * Lean lookup shapes for admin forms (attendance rules' "applies to" picker,
 * register filters) — kept separate from the full records below because a
 * picker only ever needs id + a label, never the full row.
 */
export interface BranchOption {
  id: string;
  branchCode: string;
  branchName: string;
}

export interface DepartmentOption {
  id: string;
  departmentCode: string;
  departmentName: string;
}

export interface EmployeeOption {
  id: string;
  fullName: string;
  employeeCode?: string;
  designation?: string | null;
  officialEmail?: string | null;
  personalEmail?: string | null;
}

// ---- People core (gap-map step 4) ----

export type BranchType = 'OWN_STORE' | 'FRANCHISE';

export interface Branch {
  id: string;
  branchCode: string;
  branchName: string;
  branchType: BranchType;
  location: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  contactPerson: string | null;
  phone: string | null;
  latitude: number | null;
  longitude: number | null;
  /** True when both coordinates are set — server-computed, read-only. */
  mappable: boolean;
  status: string; // ACTI/INAC
}

export interface BranchInput {
  branchCode: string;
  branchName: string;
  branchType: BranchType;
  location?: string;
  city?: string;
  state?: string;
  pincode?: string;
  contactPerson?: string;
  phone?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface Department {
  id: string;
  departmentCode: string;
  departmentName: string;
  description: string | null;
  employeeCount: number | null;
  status: string;
}

export interface DepartmentInput {
  departmentCode: string;
  departmentName: string;
  description?: string;
}

export interface DocumentType {
  id: string;
  typeCode: string;
  typeName: string;
  description: string | null;
  mandatory: boolean;
  displayOrder: number | null;
  status: string;
  /** Whether people may upload this kind themselves. */
  employeeCanUpload?: boolean;
}

export interface DocumentTypeInput {
  typeCode: string;
  typeName: string;
  mandatory: boolean;
  description?: string;
  displayOrder?: number;
  /** Left out, the server keeps what it has. */
  employeeCanUpload?: boolean;
}

/** A signed-in phone/browser session — web calls this "Device". */
export interface DeviceSession {
  id: string;
  userId: string;
  userName: string | null;
  userRole: string | null;
  deviceLabel: string | null;
  platform: string | null;
  approvalStatus: string; // PEND | APPR | REVO
  approvedAt: string | null;
  lastSeenAt: string | null;
  lastIp: string | null;
  createdAt: string | null;
}

/** Admin's user list row/form shape — NOT the Employee record (gap-map step 5). */
export interface UserAccount {
  id: string;
  employeeId: string | null;
  mobile: string;
  fullName: string;
  email: string | null;
  roleId: string;
  roleName: string;
  /** Built-in account (e.g. Administrator) — hides block/reset/logout/enrol/clear-devices actions. */
  systemRole: boolean;
  branches: { id: string; branchCode: string; branchName: string }[];
  lastLoginAt: string | null;
  maxDevices?: number;
  approvedDeviceCount?: number;
  blocked: boolean;
  blockedReason: string | null;
  mustChangePassword: boolean;
  status: string;
  createdAt: string;
}

export interface UserInput {
  fullName: string;
  mobile: string;
  roleId: string;
  employeeId?: string;
  /** Required on create only. */
  password?: string;
  /** Order matters — index 0 is primary, purely positional (web ChipPicker `ordered`). Never re-sort this array incidentally. */
  branchIds: string[];
  maxDevices?: number;
}

/** `/roles/assignable`: the roles the signed-in person may give a login. */
export type AssignableRole = Pick<Role, 'id' | 'roleName' | 'description'>;

export interface Role {
  id: string;
  roleName: string;
  description: string | null;
  parentRoleId: string | null;
  parentRoleName: string | null;
  /** Built-in Administrator — read-only, can't be disabled or deleted. */
  system: boolean;
  permissions: string[];
  permissionCount: number;
  userCount: number;
  childRoleCount: number;
  canEdit: boolean;
  canDelete: boolean;
  status: string;
}

export interface RoleInput {
  roleName: string;
  description?: string;
  parentRoleId?: string | null;
  permissions: string[];
}

export interface PermissionDef {
  code: string;
  /** 'FIELD' renders under "Visible fields", everything else is a normal op checkbox. */
  action: string;
  label: string;
  description: string;
}

export interface PermissionModule {
  module: string;
  label: string;
  description: string;
  permissions: PermissionDef[];
}
