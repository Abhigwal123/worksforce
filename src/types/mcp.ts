export interface McpKeyView {
  id: string;
  userId: string;
  userName: string | null;
  name: string;
  /** The first characters only — the key itself is never shown again. */
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/** The answer to creating a key: the only time the whole key is ever sent. */
export interface McpKeyCreated {
  id: string;
  name: string;
  key: string;
  keyPrefix: string;
}
