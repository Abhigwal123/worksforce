export interface Item {
  id: string;
  itemCode: string; // STRING ALWAYS — leading zeros, never Number()
  itemName: string;
  description: string | null;
  specifications: Record<string, string>; // e.g. { RAM: "8GB", Storage: "128GB" }
  brandId: string;
  brandName: string;
  categoryId: string;
  categoryName: string;
  active: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
  priced: boolean;
  /** Whole paise. ABSENT (not null/undefined-but-present) without PRICE.VIEW_SELLING — check `'sellingPrice' in item`. */
  sellingPrice?: number;
  /** Whole paise. Per-item field, NOT the deferred incentive-ledger feature. ABSENT without PRICE.VIEW_INCENTIVE. */
  staffIncentive?: number;
}

export interface ItemSearchQuery {
  term?: string;
  categoryId?: string;
  brandId?: string;
  activeOnly?: boolean;
  page?: number;
  size?: number;
}

export interface PriceView {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  sellingPrice?: number;
  staffIncentive?: number;
  /** Present only with PRICE.VIEW_MOP and only when the item has a MOP — blank is normal. */
  mopPrice?: number;
  dp?: number;
  nlc?: number;
  /** Present only with PRICE.VIEW_FRANCHISE — rendered when present (decision A, web parity). */
  franchisePrice?: number;
  margin?: number;
  marginPercentOfSellingPrice?: number;
  schemeLabel: string | null;
  effectiveFrom: string;
  /** NEVER render directly — open-ended prices carry sentinel "9999-12-31"; branch on `openEnded`. */
  effectiveTo: string;
  openEnded: boolean;
  scheduled: boolean;
  reason: string | null;
  status: string;
}

/** Web `Brand`. `status` is ACTI/INAC. */
export interface Brand {
  id: string;
  brandName: string;
  displayOrder: number | null;
  logoUrl: string | null;
  status: string;
}

export interface Category {
  id: string;
  categoryName: string;
  displayOrder: number | null;
  iconKey: string | null;
  status: string;
}

/** Brand or category create/update. `logoUrl`/`iconKey` are passed back unchanged on edit. */
export type BrandInput = { brandName: string; displayOrder?: number; logoUrl?: string };
export type CategoryInput = { categoryName: string; displayOrder?: number; iconKey?: string };

export interface ItemBody {
  /** String end to end — "05797" keeps its leading zero. */
  itemCode: string;
  itemName: string;
  description?: string;
  specifications?: Record<string, string>;
  brandId: string;
  categoryId: string;
}

/**
 * One call prices every item in `itemIds` at the same amounts, or none. Whole
 * paise. An amount the caller can't see has no input and is left out (never
 * sent as 0) — the server then refuses, which beats a silently wrong number.
 */
export interface PriceBody {
  itemIds: string[];
  sellingPrice?: number;
  staffIncentive?: number;
  /** Optional. Omitted, the item keeps the MOP it already has. */
  mopPrice?: number;
  dp?: number;
  nlc?: number;
  franchisePrice?: number;
  schemeLabel?: string;
  /** Omit for "now". Cannot be in the past. */
  effectiveFrom?: string;
  /** Omit for open-ended. */
  effectiveTo?: string;
  reason?: string;
}

/** One change to an item's price. Old/new pairs; `*EffectiveTo` may carry the 9999 sentinel. */
export interface PriceHistoryEntry {
  id: string;
  itemId: string;
  priceId: string;
  /** PRICE_SET | PRICE_UPDATED | PRICE_CLOSED_EARLY | PRICE_CANCELLED | PRICE_REOPENED */
  action: string;
  oldSellingPrice: number | null;
  oldStaffIncentive: number | null;
  oldDp: number | null;
  oldMopPrice?: number | null;
  oldNlc: number | null;
  oldFranchisePrice: number | null;
  oldEffectiveFrom: string | null;
  oldEffectiveTo: string | null;
  newSellingPrice: number | null;
  newStaffIncentive: number | null;
  newDp: number | null;
  newMopPrice?: number | null;
  newNlc: number | null;
  newFranchisePrice: number | null;
  newEffectiveFrom: string | null;
  newEffectiveTo: string | null;
  changedByName: string | null;
  changedAt: string;
  reason: string | null;
}

export interface PriceAmounts {
  sellingPrice?: number;
  mopPrice?: number;
  staffIncentive?: number;
  dp?: number;
  nlc?: number;
  franchisePrice?: number;
}

export type PriceChangeState = 'PENDING' | 'APPROVED' | 'REJECTED';

/** GET /prices/approvals — amounts the caller may not see are absent. */
export interface PriceChange extends PriceAmounts {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  currentSellingPrice?: number;
  currentStaffIncentive?: number;
  currentDp?: number;
  currentMopPrice?: number;
  currentNlc?: number;
  currentFranchisePrice?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  schemeLabel?: string;
  currentSchemeLabel?: string;
  currentEffectiveTo?: string;
  reason?: string;
  state: PriceChangeState;
  requestedByName?: string;
  requestedAt: string;
  own: boolean;
}
