/** A person on a ticket: an assignee, or a candidate to become one. */
export interface PersonRef {
  id: string;
  name: string;
  roleName: string | null;
}

export interface TicketComment {
  id: string;
  authorId: string | null;
  authorName: string | null;
  body: string;
  createdAt: string;
}

/** `actorName` is null on ESCALATED — the clock did it, not a person. */
export interface TicketEvent {
  type: string;
  actorName: string | null;
  detail: string | null;
  occurredAt: string;
}

export const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REOPENED', 'CLOSED'] as const;
export const TICKET_CATEGORIES = ['STOCK', 'FACILITY', 'IT', 'HR', 'PERSONAL', 'ATTENDANCE', 'OTHER'] as const;
export const TICKET_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export interface Ticket {
  id: string;
  /** Per branch, e.g. AHM01-00001 — what people quote, never the id. */
  ticketNumber: string;
  title: string;
  description: string | null;
  category: string;
  priority: string;
  ticketStatus: string;
  branchId: string;
  branchCode: string | null;
  branchName: string | null;
  itemId: string | null;
  itemCode: string | null;
  itemName: string | null;
  /** ATTENDANCE tickets only. */
  attendanceUserId: string | null;
  attendanceUserName: string | null;
  attendanceWorkDate: string | null;
  attendanceDayId: string | null;
  raisedById: string;
  /** Null when the night job raised it. */
  raisedByName: string | null;
  raisedAt: string;
  /** Everyone holding it — escalation hands it to all holders of the next role. Never read [0]. */
  assignees: PersonRef[];
  currentRoleId: string | null;
  currentRoleName: string | null;
  escalationLevel: number;
  /** Null once escalation has ended. */
  escalatesAt: string | null;
  escalatedAt: string | null;
  escalationEnded: boolean;
  resolution: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  comments: TicketComment[];
  events: TicketEvent[];
  /** Server's combined answer (permission + relationship + state). Gate every button on these. */
  canComment: boolean;
  canResolve: boolean;
  canReassign: boolean;
  canClose: boolean;
  canReopen: boolean;
}

export interface TicketBody {
  title: string;
  description?: string;
  category: TicketCategory;
  priority: TicketPriority;
  branchId: string;
  /** Chosen from eligible-assignees for that branch — the server never picks. */
  assigneeId: string;
  itemId?: string;
  /** ATTENDANCE only: the day it's about. */
  workDate?: string;
}
