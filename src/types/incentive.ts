/** Paise in a period. `takenBack` is returns as a positive amount. */
export type IncentiveTotals = { earned: number; takenBack: number; paid: number; pending: number };

export type IncentivePersonTotals = { employeeId: string; employeeCode: string | null; name: string; totals: IncentiveTotals };

export type IncentiveEntryType = 'SALE' | 'RETURN' | 'CORRECTION' | 'CARRY_FORWARD';

/** One ledger row. `payslipNumber` is the payslip it is on — a draft until `settled`. */
export type IncentiveEntry = {
  id: string;
  entryType: IncentiveEntryType;
  amount: number;
  entryDate: string;
  invoiceNo?: string | null;
  invoiceDate?: string | null;
  itemCode?: string | null;
  itemName?: string | null;
  serialNo?: string | null;
  qty?: number | null;
  unitIncentive?: number | null;
  reason?: string | null;
  settled: boolean;
  payslipNumber?: string | null;
};

export type IncentiveProblemKind = 'UNKNOWN_ITEM' | 'UNPRICED' | 'UNREADABLE_LINE';

export type IncentiveProblemLine = {
  invoiceNo: string | null;
  invoiceDate: string | null;
  branchCode: string | null;
  itemCode: string | null;
  itemName: string | null;
  problem: IncentiveProblemKind;
};

export type IncentivePersonProblem = {
  employeeId: string;
  name: string;
  pending: number;
  reason: 'LEFT' | 'NO_SALARY';
};

export type IncentiveProblems = {
  lines: IncentiveProblemLine[];
  notCreditedInvoices: number;
  people: IncentivePersonProblem[];
};

export type IncentiveRecalculateResult = {
  invoices: number;
  entriesWritten: number;
};
