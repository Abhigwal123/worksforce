/** One person's sales in a period. Money is paise, like every amount from the server. */
export interface SalesPersonTotal {
  employeeId: string | null;
  employeeCode: string | null;
  name: string | null;
  designation: string | null;
  /** SALE invoices only — gift (₹1) and exchange bills are counted separately. */
  invoices: number;
  qty: number;
  value: number;
  giftInvoices: number;
  giftValue: number;
  exchangeInvoices: number;
  exchangeValue: number;
}

/** GET /sales/summary. `notMapped` only for the Administrator: sales not yet credited to anyone. */
export interface SalesSummary {
  from: string;
  to: string;
  invoices: number;
  value: number;
  giftInvoices: number;
  giftValue: number;
  exchangeInvoices: number;
  exchangeValue: number;
  people: SalesPersonTotal[];
  notMapped: SalesPersonTotal | null;
}

export interface SalesInvoice {
  invoiceNo: string;
  invoiceDate: string;
  branchCode: string | null;
  salespersonName: string | null;
  qty: number;
  value: number;
  kind: 'SALE' | 'GIFT' | 'EXCHANGE';
}

/** An APX salesperson no employee is credited for yet (Administrator only). */
export interface UnmappedSalesperson {
  apxCode: string | null;
  apxName: string | null;
  invoices: number;
  value: number;
}

/** An APX code ("C:…") or name ("N:…") and the employee it is. One employee may have several. */
export interface SalespersonMapping {
  id: string;
  apxKey: string;
  apxLabel: string | null;
  employeeId: string;
  employeeName: string | null;
  source: 'MANUAL' | 'AUTO';
}
