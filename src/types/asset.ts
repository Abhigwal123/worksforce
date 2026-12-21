import type { AssetHolder } from '@/types/engagementFeed';

/** IN_STOCK / IN_USE / UNDER_REPAIR, or retired: SCRAPPED / SOLD / LOST. */
export const RETIRED_STATES = ['SCRAPPED', 'SOLD', 'LOST'] as const;

/**
 * Web `Asset`. `currentHolder` is derived from the open assignment, never
 * stored; `history` is only on the single read. Money is whole paise.
 */
export interface Asset {
  id: string;
  /** Generated company-wide (AST-00001), never sent on create. */
  assetCode: string;
  assetName: string;
  categoryId: string | null;
  categoryName: string | null;
  make: string | null;
  modelNumber: string | null;
  serialNumber: string | null;
  purchaseDate: string | null;
  purchaseCost: number | null;
  vendorName: string | null;
  invoiceNumber: string | null;
  warrantyExpiry: string | null;
  warrantyExpired: boolean;
  amcVendor: string | null;
  amcExpiry: string | null;
  amcExpired: boolean;
  lastServiceDate: string | null;
  nextServiceDue: string | null;
  serviceDue: boolean;
  assetCondition: string | null;
  assetState: string | null;
  remarks: string | null;
  currentHolder: AssetHolder | null;
  history: AssetAssignment[];
  status: string;
}

export interface AssetAssignment {
  id: string;
  holderType: string;
  holderId: string;
  holderName: string;
  assignedOn: string;
  assignedByName: string | null;
  returnedOn: string | null;
  returnedToName: string | null;
  returnRemarks: string | null;
  remarks: string | null;
}

export interface AssetCategory {
  id: string;
  categoryCode: string;
  categoryName: string;
  description: string | null;
  assetCount: number | null;
  status: string;
}

export interface AssetCategoryBody {
  categoryCode: string;
  categoryName: string;
  description?: string;
}

export interface AssetQuery {
  term?: string;
  categoryId?: string;
  /** Matches the current holder — "everything at Surat". */
  branchId?: string;
  page?: number;
  size?: number;
}

/** No `assetState`: assign/return own it while something holds the asset. */
export interface AssetBody {
  assetName: string;
  categoryId: string;
  make?: string;
  modelNumber?: string;
  serialNumber?: string;
  purchaseDate?: string;
  /** Whole paise. */
  purchaseCost?: number;
  vendorName?: string;
  invoiceNumber?: string;
  warrantyExpiry?: string;
  amcVendor?: string;
  amcExpiry?: string;
  nextServiceDue?: string;
  assetCondition?: string;
  remarks?: string;
}

/** A shop or a person — never both. */
export interface AssetAssignBody {
  branchId?: string;
  employeeId?: string;
  assignedOn?: string;
  remarks?: string;
}

export interface AssetReturnBody {
  returnedOn?: string;
  assetCondition?: string;
  returnRemarks?: string;
}
