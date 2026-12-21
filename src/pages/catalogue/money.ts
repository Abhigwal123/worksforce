/** Every amount from the API is whole paise. */
export const rupees = (p: number | null | undefined) => (p == null ? '—' : `₹${(p / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);

/** Rupee text → whole paise; blank, negative or not a number → null. */
export function toPaise(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, '');
  const n = Number(cleaned);
  return cleaned && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export const AMOUNTS = [
  { key: 'sellingPrice', label: 'Selling price', perm: 'PRICE.VIEW_SELLING', current: 'currentSellingPrice', old: 'oldSellingPrice', next: 'newSellingPrice' },
  { key: 'mopPrice', label: 'MOP', perm: 'PRICE.VIEW_MOP', current: 'currentMopPrice', old: 'oldMopPrice', next: 'newMopPrice' },
  { key: 'staffIncentive', label: 'Staff incentive', perm: 'PRICE.VIEW_INCENTIVE', current: 'currentStaffIncentive', old: 'oldStaffIncentive', next: 'newStaffIncentive' },
  { key: 'dp', label: 'DP', perm: 'PRICE.VIEW_DP', current: 'currentDp', old: 'oldDp', next: 'newDp' },
  { key: 'nlc', label: 'NLC', perm: 'PRICE.VIEW_NLC', current: 'currentNlc', old: 'oldNlc', next: 'newNlc' },
  { key: 'franchisePrice', label: 'Franchise price', perm: 'PRICE.VIEW_FRANCHISE', current: 'currentFranchisePrice', old: 'oldFranchisePrice', next: 'newFranchisePrice' },
] as const;

export type AmountKey = (typeof AMOUNTS)[number]['key'];
