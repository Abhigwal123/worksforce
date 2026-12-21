import { apiClient, unwrap } from '@/api/client';
import { API_BASE_URL } from '@/config/env';
import type { ApiResponse } from '@/types/api';
import type { McpKeyCreated, McpKeyView } from '@/types/mcp';

/** The MCP server's address: the API host, at /mcp (API_BASE_URL ends in /api). */
export const MCP_URL = `${API_BASE_URL.replace(/\/api\/?$/, '')}/mcp`;

export const mcpApi = {
  mine: () => unwrap(apiClient.get<ApiResponse<McpKeyView[]>>('/mcp/keys')),
  all: () => unwrap(apiClient.get<ApiResponse<McpKeyView[]>>('/mcp/keys/all')),
  create: (name: string) => unwrap(apiClient.post<ApiResponse<McpKeyCreated>>('/mcp/keys', { name })),
  revoke: (id: string) => unwrap(apiClient.delete<ApiResponse<null>>(`/mcp/keys/${id}`)),
};
