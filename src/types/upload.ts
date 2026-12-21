export type UploadTarget = 'BRAND' | 'CATEGORY' | 'ITEM' | 'USER' | 'USER_BRANCH' | 'PRICE' | 'EMPLOYEE' | 'DEPARTMENT' | 'BRANCH';

export interface UploadBatch {
  id: string;
  target: UploadTarget;
  fileName: string;
  /** PENDING while it awaits a decision, then CONFIRMED / REJECTED / FAILED. */
  uploadState: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  /** Filled in only once the batch has been confirmed. */
  createdCount: number | null;
  /** Price rows held for an approver; absent when none were. */
  pendingApprovalCount?: number;
  updatedCount: number | null;
  uploadedByName: string | null;
  uploadedAt: string;
  confirmedAt: string | null;
  /** Why a file was refused outright — already worded for the reader. */
  failureReason: string | null;
  /** True only while PENDING with at least one valid row. Gates confirm. */
  canConfirm: boolean;
}

export interface UploadRow {
  /** Matches the row number Excel shows in its gutter. */
  rowNumber: number;
  values: Record<string, string | null>;
  /** True when this row updates something that already exists. */
  existing: boolean;
  rowValid: boolean;
  errorMessage: string | null;
  /**
   * Price uploads only: what each amount becomes, in paise. A key is left out when the caller
   * lacks its PRICE.VIEW_*; `old` is missing for an item with no price yet.
   */
  changes?: Partial<Record<PriceChangeKey, { old?: number | null; new: number | null }>>;
}

export type PriceChangeKey = 'sellingPrice' | 'mopPrice' | 'staffIncentive' | 'dp' | 'nlc' | 'franchisePrice';

export interface UploadPreview {
  batch: UploadBatch;
  /** The first 50 valid rows only. */
  sampleValidRows: UploadRow[];
  /** Never truncated — every failure in one pass. */
  errorRows: UploadRow[];
}
