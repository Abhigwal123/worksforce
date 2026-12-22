import { apiClient, unwrap } from '@/api/client';
import type { ApiResponse, Page } from '@/types/api';
import { punchPayload } from '@/utils/punchPayload';
import type { AttendanceDay, AttendanceRule, AttendanceRuleInput, AttendanceSummary, BreakReason, Correction, CorrectionInput, EffectiveRules, Enrolment, FaceFailure, FaceReport, Holiday, PunchResult } from '@/types/attendance';

export interface AttendanceQuery {
  from?: string; // YYYY-MM-DD
  to?: string;
  page?: number;
  size?: number;
}

export interface RegisterQuery extends AttendanceQuery {
  branchId?: string;
  status?: string;
}

export interface PunchSelfInput {
  branchId: string;
  latitude: number;
  longitude: number;
  /** Phone's GPS accuracy (m). Server credits it against the geofence (capped by geofenceMaxAccuracyMetres). */
  accuracyMetres?: number;
  /** Android says the fix came from a mock-location app. */
  mocked?: boolean;
  /** Omit entirely to mean "going home" — never default to LUNCH. */
  breakReason?: BreakReason;
  /** JPEG from the webcam or a chosen file. */
  photo: Blob;
}

export const attendanceApi = {
  myAttendance: (query: AttendanceQuery = {}) =>
    unwrap(apiClient.get<ApiResponse<Page<AttendanceDay>>>('/attendance/me', { params: query })),

  /**
   * multipart/form-data, two parts. `data` MUST be a JSON blob part, not a
   * plain field — Spring reads a plain string field and refuses to bind it
   * (plan §3.4). React Native's Blob polyfill is what makes this work; a
   * plain object part would silently become a string field instead.
   */
  punchSelf: ({ photo, ...input }: PunchSelfInput) => {
    const form = new FormData();
    form.append('data', new Blob([JSON.stringify(punchPayload(input))], { type: 'application/json' }), 'data.json');
    form.append('photo', photo, 'punch.jpg');
    return unwrap(apiClient.post<ApiResponse<PunchResult>>('/attendance/punch/self', form, { timeout: 60000 }));
  },

  /**
   * Branch kiosk punch: the face in the photo IS the identification, matched
   * server-side. No GPS. `breakReason` omitted = arrive/return/go home; the
   * server still decides IN or OUT (web `punchKiosk`).
   * Several live frames as `photos` (server max 5): all must name the same
   * person, else FACE_FRAMES_DISAGREE — the guard against naming the wrong person.
   */
  punchKiosk: (branchId: string, photos: Blob[], breakReason?: BreakReason) => {
    const form = new FormData();
    photos.forEach((b, i) => form.append('photos', b, `punch-${i + 1}.jpg`));
    return unwrap(
      apiClient.post<ApiResponse<PunchResult>>('/attendance/punch/kiosk', form, {
        params: { branchId, ...(breakReason ? { breakReason } : {}) },
        timeout: 60000,
      }),
    );
  },

  /** Team view (ATTENDANCE.VIEW): one day, branch by branch, server-scoped to who the caller can see. */
  summary: (date: string) => unwrap(apiClient.get<ApiResponse<AttendanceSummary>>('/attendance/summary', { params: { date } })),

  /** Full register — the filterable list behind the summary tabs (web AttendancePage table). Default range: last 30 days. */
  register: (query: RegisterQuery = {}) => unwrap(apiClient.get<ApiResponse<Page<AttendanceDay>>>('/attendance', { params: query })),

  /** Blob download — caller wraps this with services/files.ts's fetch-and-open (no dedicated pre-signed URL). */
  /** Month attendance for salary (Summary + Daily sheets; CSV = Summary). `month` = YYYY-MM. Same reach as the register. */
  exportPath: (month: string, format: 'xlsx' | 'csv', branchId?: string) =>
    `/attendance/export?month=${month}&format=${format}${branchId ? `&branchId=${branchId}` : ''}`,

  finesCsvPath: (from: string, to: string, branchId?: string) => `/attendance/fines?from=${from}&to=${to}${branchId ? `&branchId=${branchId}` : ''}&format=csv`,

  effectiveRules: () => unwrap(apiClient.get<ApiResponse<EffectiveRules>>('/attendance/rules/effective/me')),

  holidays: (query: { from?: string; to?: string } = {}) =>
    unwrap(apiClient.get<ApiResponse<Holiday[]>>('/holidays', { params: query })),

  createHoliday: (body: { holidayDate: string; name: string }) => unwrap(apiClient.post<ApiResponse<Holiday>>('/holidays', body)),

  deleteHoliday: (id: string) => unwrap(apiClient.delete<ApiResponse<void>>(`/holidays/${id}`)),

  /** ATTENDANCE.CONFIG — recomputes yesterday's exceptions (late/missing-out flags). */
  runExceptionCheck: (workDate: string) => unwrap(apiClient.post<ApiResponse<void>>('/attendance/exceptions/run', undefined, { params: { workDate } })),

  /** ATTENDANCE.OVERRIDE, fines > 0, not already waived. Reason required (server enforces). */
  waiveFine: (dayId: string, reason: string) => unwrap(apiClient.post<ApiResponse<AttendanceDay>>(`/attendance/${dayId}/waive-fine`, { reason })),

  /** ATTENDANCE.OVERRIDE — remove one wrong punch (kept + audited server-side, out of totals). Returns the recalculated day. */
  voidPunch: (punchId: string, reason: string) =>
    unwrap(apiClient.post<ApiResponse<AttendanceDay>>(`/attendance/punches/${punchId}/void`, { reason })),

  /** ATTENDANCE.OVERRIDE — record a punch by hand (no camera/GPS). `punchedAt` = local date+time as ISO. */
  override: (body: { userId: string; branchId?: string; workDate: string; punchType: 'IN' | 'OUT'; punchedAt: string; reason: string; breakReason?: BreakReason }) =>
    unwrap(apiClient.post<ApiResponse<AttendanceDay>>('/attendance/override', body)),

  /**
   * ATTENDANCE.ENROL. Taken on the device that will later have to recognise
   * the face (web: kiosk tablet; here: whatever phone runs the app) — a face
   * enrolled elsewhere matches badly under different light. `branchId` is a
   * record of where it was taken, not a restriction: the face matches at
   * every branch the person holds.
   */
  myEnrolment: () => unwrap(apiClient.get<ApiResponse<Enrolment>>('/attendance/enrol/me')),

  /** First-time self face registration (saves photos to S3 + embeddings; one-time only). */
  enrolSelf: (photos: Blob[], branchId?: string) => {
    const form = new FormData();
    photos.forEach((b, i) => form.append('photos', b, `face-${i + 1}.jpg`));
    return unwrap(apiClient.post<ApiResponse<Enrolment>>('/attendance/enrol/me', form, { params: branchId ? { branchId } : undefined, timeout: 60000 }));
  },

  enrolFace: (userId: string, photos: Blob[], branchId?: string) => {
    const form = new FormData();
    photos.forEach((b, i) => form.append('photos', b, `face-${i + 1}.jpg`));
    return unwrap(apiClient.post<ApiResponse<Enrolment>>(`/attendance/enrol/${userId}`, form, { params: { branchId }, timeout: 60000 }));
  },

  /** Removes an enrolment and its photos. Re-enrolling replaces it anyway. */
  removeEnrolment: (userId: string) => unwrap(apiClient.delete<ApiResponse<void>>(`/attendance/enrol/${userId}`)),

  /** ATTENDANCE.CONFIG — kiosk punches that matched nobody, newest first (server default: last 14 days). */
  faceFailures: (query: { branchId?: string; days?: number; page?: number; size?: number }) =>
    unwrap(apiClient.get<ApiResponse<Page<FaceFailure>>>('/attendance/face-failures', { params: query })),

  /** ATTENDANCE.CONFIG — how the enrolled faces fare at each threshold. Heavy: tries every photo against everyone. */
  faceReport: () => unwrap(apiClient.get<ApiResponse<FaceReport>>('/attendance/face-report')),

  /**
   * "I forgot to punch": ask for a punch to be added to my own day (a forgotten
   * OUT, a phone that died). Only for the last few days (the owner sets how
   * many) and only at my own branches; a manager approves it before it counts.
   */
  createCorrection: (body: CorrectionInput) => unwrap(apiClient.post<ApiResponse<Correction>>('/attendance/corrections', body)),

  /** My own correction requests, newest first. */
  myCorrections: (query: { state?: string; page?: number; size?: number } = {}) =>
    unwrap(apiClient.get<ApiResponse<Page<Correction>>>('/attendance/corrections/mine', { params: query })),

  /** Take my own request back — only while it is still waiting. */
  cancelCorrection: (id: string) => unwrap(apiClient.patch<ApiResponse<Correction>>(`/attendance/corrections/${id}/cancel`)),

  /** ATTENDANCE.OVERRIDE — requests from the people the caller covers; waiting ones by default, oldest first. */
  correctionQueue: (query: { state?: string; page?: number; size?: number } = {}) =>
    unwrap(apiClient.get<ApiResponse<Page<Correction>>>('/attendance/corrections', { params: query })),

  /** ATTENDANCE.OVERRIDE — approve and record the punch. Never one's own. A note is optional. */
  approveCorrection: (id: string, note?: string) =>
    unwrap(apiClient.patch<ApiResponse<Correction>>(`/attendance/corrections/${id}/approve`, note ? { note } : {})),

  /** ATTENDANCE.OVERRIDE — refuse. The server requires a reason. */
  rejectCorrection: (id: string, note: string) => unwrap(apiClient.patch<ApiResponse<Correction>>(`/attendance/corrections/${id}/reject`, { note })),

  rules: () => unwrap(apiClient.get<ApiResponse<AttendanceRule[]>>('/attendance/rules')),
  createRule: (body: AttendanceRuleInput) => unwrap(apiClient.post<ApiResponse<AttendanceRule>>('/attendance/rules', body)),
  updateRule: (id: string, body: AttendanceRuleInput) => unwrap(apiClient.put<ApiResponse<AttendanceRule>>(`/attendance/rules/${id}`, body)),
  deleteRule: (id: string) => unwrap(apiClient.delete<ApiResponse<void>>(`/attendance/rules/${id}`)),
};
