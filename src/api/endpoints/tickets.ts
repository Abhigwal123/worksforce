import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import type { PersonRef, Ticket, TicketBody } from '@/types/ticket';
import type { ShiftRuleSource } from '@/utils/shiftRule';

/**
 * Web api/tickets.ts. A ticket the caller may not see answers 404, not 403 —
 * word it as "not found", never "not allowed". Every action returns the
 * updated ticket.
 */
export const ticketsApi = {
  /** Tickets you raised or hold — everything, for an admin. */
  list: (q: { status?: string; category?: string; page: number; size: number }) =>
    unwrap(apiClient.get<ApiResponse<Page<Ticket>>>('/tickets', { params: q })),
  get: (id: string) => unwrap(apiClient.get<ApiResponse<Ticket>>(`/tickets/${id}`)),
  /** Who the caller may send a ticket to at this branch. Re-fetch when the branch changes. */
  eligibleAssignees: (branchId: string) => unwrap(apiClient.get<ApiResponse<PersonRef[]>>('/tickets/eligible-assignees', { params: { branchId } })),
  raise: (body: TicketBody) => unwrap(apiClient.post<ApiResponse<Ticket>>('/tickets', body)),
  comment: (id: string, body: string) => unwrap(apiClient.post<ApiResponse<Ticket>>(`/tickets/${id}/comment`, { body })),
  /** Work done — doesn't finish it; the raiser decides that. */
  resolve: (id: string, resolution: string) => unwrap(apiClient.post<ApiResponse<Ticket>>(`/tickets/${id}/resolve`, { resolution })),
  reassign: (id: string, assigneeId: string, reason?: string) => unwrap(apiClient.post<ApiResponse<Ticket>>(`/tickets/${id}/reassign`, { assigneeId, reason })),
  /** Raiser only: accept and finish. */
  close: (id: string) => unwrap(apiClient.post<ApiResponse<Ticket>>(`/tickets/${id}/close`)),
  /** Raiser only: send back with a reason. */
  reopen: (id: string, body: string) => unwrap(apiClient.post<ApiResponse<Ticket>>(`/tickets/${id}/reopen`, { body })),
};

/** GET /settings. Admins can change these, so never hard-code them. Money is whole paise. */
export interface AppSettings extends ShiftRuleSource {
  ticketEscalationDays?: number;
  minProductiveMinutes?: number | null;
  weeklyOffDays?: string | null;
  weeklyOffCount?: number | null;
  geofenceRadiusMetres?: number | null;
  faceMatchThreshold?: number | null;
  faceMatchMargin?: number | null;
  minPunchGapMinutes?: number | null;
  photoRetentionDays?: number | null;
  pfEmployeePercent?: number | null;
  pfEmployerPercent?: number | null;
  pfWageCeiling?: number | null;
  esiEmployeePercent?: number | null;
  esiEmployerPercent?: number | null;
  esiWageLimit?: number | null;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUsername?: string | null;
  smtpFrom?: string | null;
  smtpFromName?: string | null;
  smtpStarttls?: boolean;
  /** The password itself never comes back — only whether one is saved. */
  smtpPasswordSet?: boolean;
  mailConfigured?: boolean;
  /** A punch from outside the shop area: BLOCK it, or ALLOW_AND_FLAG it for a manager to review. Absent on an older server. */
  outsideGeofencePolicy?: 'BLOCK' | 'ALLOW_AND_FLAG';
  /** Faster than this (km/h) between two punches flags the later one. */
  locationJumpKmh?: number | null;
  /** How many days back a "forgot to punch" request may reach. */
  correctionWindowDays?: number | null;
  /** Overtime shorter than this does not count. */
  overtimeMinMinutes?: number | null;
  /** Paise per hour. 0 = overtime is recorded but not paid. */
  overtimeRatePaisePerHour?: number | null;
  /** Take late and lunch fines off the salary. Off = they only show in reports. */
  deductAttendanceFines?: boolean;
}

/**
 * PUT /settings — blank fields are left out (unchanged). `smtpPassword: ""`
 * removes the saved one; leaving it out keeps it.
 */
export type SettingsBody = Partial<Omit<AppSettings, 'smtpPasswordSet' | 'mailConfigured' | 'ticketEscalationDays'>> & { smtpPassword?: string };

export const settingsApi = {
  get: () => unwrap(apiClient.get<ApiResponse<AppSettings>>('/settings')),
  update: (body: SettingsBody) => unwrap(apiClient.put<ApiResponse<AppSettings>>('/settings', body)),
  setEscalationDays: (days: number) => unwrap(apiClient.put<ApiResponse<AppSettings>>('/settings/ticket-escalation-days', null, { params: { days } })),
};
