import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { IssuedLetter, IssueLetterBody, LetterQuery } from '@/types/employee';

/** Letters register + the employee record's Letters section. A letter is never edited — a wrong one is superseded by issuing another. */
export const lettersApi = {
  list: (query: LetterQuery) => unwrap(apiClient.get<ApiResponse<Page<IssuedLetter>>>('/letters', { params: query })),
  issue: (body: IssueLetterBody) => unwrap(apiClient.post<ApiResponse<IssuedLetter>>('/letters', body)),
  /** Unpaged — nobody has many. */
  forEmployee: (employeeId: string) => unwrap(apiClient.get<ApiResponse<IssuedLetter[]>>(`/letters/employee/${employeeId}`)),
  /** Fresh pre-signed URL — never reuse a `downloadUrl` already sitting on a row it might have gone stale. */
  downloadUrl: (id: string) => unwrap(apiClient.get<ApiResponse<string>>(`/letters/${id}/download`)),
  resend: (id: string) => unwrap(apiClient.post<ApiResponse<IssuedLetter>>(`/letters/${id}/resend`)),
};
