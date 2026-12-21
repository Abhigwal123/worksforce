import type { Screen } from '@/screens';
import { Register, TeamAttendance } from './people/attendance';
import { EmployeeDocuments } from './people/documents';
import { Employees } from './people/employees';
import { Leave } from './people/leave';
import { Letters } from './people/letters';
import { Payslips, SlipUploads } from './people/payroll';
import { Analytics, HrOverview, IncentiveProblems, IncentiveSummary, Sales } from './people/reports';

const group = 'People' as const;
const attendance = ['ATTENDANCE.MODULE', 'ATTENDANCE.VIEW'];
const payroll = ['PAYROLL.MODULE', 'PAYROLL.VIEW'];

export const screens: Screen[] = [
  { group, path: '/team-attendance', label: 'Team attendance', needs: attendance, element: <TeamAttendance /> },
  { group, path: '/register', label: 'Attendance register', needs: attendance, element: <Register /> },
  { group, path: '/leave', label: 'Leave', anyOf: ['LEAVE.APPLY', 'LEAVE.APPROVE'], element: <Leave /> },
  { group, path: '/hr-overview', label: 'HR overview', needs: ['EMPLOYEE.UPDATE'], element: <HrOverview /> },
  { group, path: '/employees', label: 'Employees', needs: ['EMPLOYEE.VIEW'], element: <Employees /> },
  { group, path: '/employee-documents', label: 'Employee documents', needs: ['EMPLOYEE.DOCUMENTS'], element: <EmployeeDocuments /> },
  { group, path: '/payslips', label: 'Payslips', needs: payroll, element: <Payslips /> },
  { group, path: '/salary-slip-uploads', label: 'Salary slip uploads', needs: payroll, element: <SlipUploads /> },
  { group, path: '/letters', label: 'Letters', needs: ['LETTER.MODULE', 'LETTER.VIEW'], element: <Letters /> },
  { group, path: '/sales', label: 'Sales', needs: ['SALES.MODULE'], anyOf: ['SALES.VIEW', 'SALES.VIEW_OWN'], element: <Sales /> },
  { group, path: '/analytics', label: 'Analytics', needs: ['ANALYTICS.MODULE', 'ANALYTICS.VIEW'], element: <Analytics /> },
  { group, path: '/incentives', label: 'Incentive summary', needs: ['INCENTIVE.MODULE', 'INCENTIVE.VIEW'], element: <IncentiveSummary /> },
  { group, path: '/incentive-problems', label: 'Incentive problems', systemOnly: true, element: <IncentiveProblems /> },
];
