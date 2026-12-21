import type { Screen } from '@/screens';
import { AssetCategories, Assets } from './company/assets';
import { AttendanceRules, FaceCheck, Holidays, LeaveTypes } from './company/attendance';
import { Audit, Reports, StaffActivity } from './company/history';
import { Branches, Departments, Devices, Roles } from './company/org';
import { ApxSync, DocumentTypes, McpAccess, SalaryComponents, SalesMapping, Settings } from './company/setup';
import { Users } from './company/users';

export const screens: Screen[] = [
  { path: '/users', label: 'Users', group: 'Company', needs: ['USER.VIEW'], element: <Users /> },
  { path: '/roles', label: 'Roles', group: 'Company', needs: ['ROLE.VIEW'], element: <Roles /> },
  { path: '/branches', label: 'Branches', group: 'Company', needs: ['BRANCH.VIEW'], element: <Branches /> },
  { path: '/devices', label: 'Devices', group: 'Company', needs: ['DEVICE.VIEW'], element: <Devices /> },
  { path: '/assets', label: 'Asset register', group: 'Company', needs: ['ASSET.MODULE', 'ASSET.VIEW'], element: <Assets /> },
  { path: '/asset-categories', label: 'Asset categories', group: 'Setup', needs: ['ASSET.MODULE', 'ASSET.VIEW'], element: <AssetCategories /> },
  { path: '/holidays', label: 'Holidays', group: 'Setup', needs: ['ATTENDANCE.CONFIG'], element: <Holidays /> },
  { path: '/leave-types', label: 'Leave types', group: 'Setup', needs: ['LEAVE.CONFIG'], element: <LeaveTypes /> },
  { path: '/attendance-rules', label: 'Attendance rules', group: 'Setup', needs: ['ATTENDANCE.RULES'], element: <AttendanceRules /> },
  { path: '/face-check', label: 'Face check', group: 'Setup', needs: ['ATTENDANCE.CONFIG'], element: <FaceCheck /> },
  { path: '/departments', label: 'Departments', group: 'Setup', needs: ['DEPARTMENT.VIEW'], element: <Departments /> },
  { path: '/document-types', label: 'Document types', group: 'Setup', needs: ['EMPLOYEE.DOCUMENTS'], element: <DocumentTypes /> },
  { path: '/salary-components', label: 'Salary components', group: 'Setup', needs: ['PAYROLL.CONFIG'], element: <SalaryComponents /> },
  { path: '/sales-mapping', label: 'Sales mapping', group: 'Setup', systemOnly: true, element: <SalesMapping /> },
  { path: '/apx-sync', label: 'APX sync', group: 'Setup', anyOf: ['APX.SYNC_PRICE', 'APX.SYNC_STOCK'], element: <ApxSync /> },
  { path: '/mcp-access', label: 'MCP access', group: 'Setup', needs: ['MCP.ACCESS'], element: <McpAccess /> },
  { path: '/settings', label: 'Settings', group: 'Setup', needs: ['SETTINGS.VIEW'], element: <Settings /> },
  { path: '/reports', label: 'Reports', group: 'History', needs: ['REPORT.VIEW'], element: <Reports /> },
  { path: '/staff-activity', label: 'Staff activity', group: 'History', needs: ['REPORT.VIEW'], element: <StaffActivity /> },
  { path: '/audit', label: 'Audit log', group: 'History', needs: ['AUDIT.VIEW'], element: <Audit /> },
];
