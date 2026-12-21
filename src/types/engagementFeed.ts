/** GET /notifications — the person's own alert feed (web NotificationItem). */
export interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  notificationType: string;
  modelId: string | null;
  read: boolean;
  createdAt: string;
}

export interface NoticeAttachment {
  id: string;
  fileName: string;
  contentType: string | null;
  sizeBytes: number | null;
  /** Pre-signed, ~15 min. Re-fetch the notice before opening — never cache. */
  downloadUrl: string | null;
}

export interface NoticeReadReceipt {
  userId: string;
  userName: string | null;
  readAt: string;
}

/**
 * Company-wide announcement. `visibility` (SCHEDULED / LIVE / EXPIRED) is the
 * server's answer — never recomputed from the dates.
 */
export interface Notice {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  publishFrom: string | null;
  expiresOn: string | null;
  visibility: string;
  publishedByName: string | null;
  publishedAt: string | null;
  read: boolean;
  /** Single-notice read only. */
  readCount: number | null;
  readBy: NoticeReadReceipt[];
  attachments: NoticeAttachment[];
  status: string;
}

export interface NoticeBody {
  title: string;
  body: string;
  pinned?: boolean;
  /** Blank = live now. */
  publishFrom?: string;
  /** Blank = until taken down. */
  expiresOn?: string;
}

export interface AssetHolder {
  holderType: string;
  id: string;
  name: string;
  since: string;
}

/** GET /assets/mine row (web Asset — only the fields My assets shows are relied on here). */
export interface MyAsset {
  id: string;
  assetCode: string;
  assetName: string;
  serialNumber: string | null;
  assetState: string | null;
  serviceDue: boolean;
  currentHolder: AssetHolder | null;
}
