import type { Screen } from '@/screens';
import { Corrections, Kiosk, MyAttendance, OwnAttendance, ShiftRules, WeekOffs } from './mine/attendance';
import { AdminDashboard, Dashboard, Notifications } from './mine/home';
import { Notices } from './mine/notices';
import { MyAssets, MyDocuments, MyIncentive, OwnRecord, SalarySlips } from './mine/records';
import { Tickets } from './mine/tickets';

export const screens: Screen[] = [
  { path: '/home', label: 'Dashboard', group: 'Home', anyOf: ['ENGAGEMENT.VIEW', 'ITEM.VIEW'], element: <Dashboard /> },
  { path: '/tickets', label: 'Tickets', group: 'Home', needs: ['TICKET.VIEW'], element: <Tickets /> },
  { path: '/notices', label: 'Notice board', group: 'Home', needs: ['NOTICE.VIEW'], element: <Notices /> },
  { path: '/notifications', label: 'Notifications', group: 'Home', element: <Notifications /> },
  { path: '/overview', label: 'Company overview', group: 'Home', needs: ['DASHBOARD.VIEW'], element: <AdminDashboard /> },
  { path: '/my-attendance', label: 'My attendance', group: 'Mine', element: <OwnAttendance><MyAttendance /></OwnAttendance> },
  { path: '/corrections', label: 'Corrections', group: 'Mine', element: <Corrections /> },
  { path: '/week-offs', label: 'Week offs', group: 'Mine', element: <OwnAttendance><WeekOffs /></OwnAttendance> },
  { path: '/my-incentive', label: 'My incentive', group: 'Mine', needs: ['INCENTIVE.MODULE', 'INCENTIVE.VIEW_OWN'], element: <MyIncentive /> },
  { path: '/salary-slips', label: 'My salary slips', group: 'Mine', element: <OwnRecord><SalarySlips /></OwnRecord> },
  { path: '/my-documents', label: 'My documents', group: 'Mine', element: <OwnRecord><MyDocuments /></OwnRecord> },
  { path: '/my-assets', label: 'My assets', group: 'Mine', anyOf: ['ASSET.VIEW_OWN', 'ASSET.VIEW'], element: <MyAssets /> },
  { path: '/shift-rules', label: 'Shift rules', group: 'Mine', element: <OwnAttendance><ShiftRules /></OwnAttendance> },
  { path: '/kiosk', label: 'Kiosk', group: 'Mine', anyOf: ['ATTENDANCE.KIOSK', 'ATTENDANCE.BRANCH_WIDE'], element: <Kiosk /> },
];
