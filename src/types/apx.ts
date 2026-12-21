/** One APX sync run as the server records it. summary keys differ by kind (PRICE, STOCK). */
export interface ApxSyncRun {
  id: string;
  kind: 'PRICE' | 'SALES' | 'STOCK';
  triggeredBy: 'SCHEDULED' | 'MANUAL';
  applied: boolean;
  outcome: 'RUNNING' | 'SUCCESS' | 'PARTIAL' | 'FAILED';
  startedAt: string;
  finishedAt: string | null;
  summary: Record<string, unknown> | null;
  message: string | null;
}
