/** One of the caller's branches. Quantities are units; dates are ISO. */
export interface BranchStock {
  branchId: string;
  branchCode: string | null;
  branchName: string | null;
  saleable: number;
  /** Saleable goods on the way (GIT + DC GIT). */
  inTransit: number;
  /** Since when it has been continuously in stock; null at 0. */
  inStockSince: string | null;
  daysInStock: number | null;
  /** Since when it has had none; null while in stock, or if it never had any. */
  outOfStockSince: string | null;
}

export type StockStatus = 'IN_STOCK' | 'LOW' | 'OUT' | 'ALL';

/** GET /stock/branches — branches this user may see stock for (own + beneath role; every branch with STOCK.ALL_BRANCHES). */
export interface StockBranch {
  id: string;
  branchCode: string;
  branchName: string;
}

/** One item's stock at the branch, in GET /stock/branch. */
export interface BranchStockRow {
  itemId: string;
  itemCode: string;
  itemName: string;
  saleable: number;
  inTransit: number;
  inStockSince: string | null;
  daysInStock: number | null;
  outOfStockSince: string | null;
  lastChangedAt: string;
}

/** GET /stock/branch — own branches only (Administrator: any). Paged by page/size. */
export interface BranchStockPage {
  branchId: string;
  branchCode: string | null;
  branchName: string | null;
  syncedAt: string | null;
  inStockItems: number;
  outOfStockItems: number;
  total: number;
  page: number;
  size: number;
  items: BranchStockRow[];
}

/** GET /stock/items/{id} — the caller's own branches only. syncedAt = last hourly read of APX. */
export interface ItemStock {
  itemId: string;
  syncedAt: string | null;
  branches: BranchStock[];
}
