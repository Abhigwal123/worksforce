import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { attendanceApi } from '@/api/endpoints/attendance';
import { authApi } from '@/api/endpoints/auth';
import { leaveApi } from '@/api/endpoints/leave';
import { auth, useCan, useSession } from '@/auth/store';
import { isTeamOnly } from '@/constants/permissions';
import type { AttendanceDay, BreakReason, Correction, CorrectionInput, PunchResult, WeekOffSelection } from '@/types/attendance';
import { errorText, fmt, FormDialog, Load, Page, Pager, Table, thisMonth, today, useAction } from '@/ui';
import { Card, checkPhotoQuality, Dialog, duration, fileToJpeg, hhmm, MonthPicker, monthRange, rupees, StatusChip, useCamera, words, type PhotoQuality } from './shared';
import { SelfFaceEnrol, useMyEnrolment } from './faceSetup';
import { Clock, greeting } from './hero';

const BREAKS: [BreakReason, string][] = [['LUNCH', 'Lunch'], ['PERSONAL', 'Personal'], ['OFFICIAL', 'Official work (counts as work)']];

/** Screens about a person's own day make no sense for a shop login. */
export function OwnAttendance({ children }: { children: ReactNode }) {
  const s = useSession()!;
  return isTeamOnly(s.permissions, s.hasEmployeeRecord) ? <p className="muted">This account has no attendance of its own.</p> : <>{children}</>;
}

const sortedPunches = (d?: AttendanceDay) => [...(d?.punches ?? [])].sort((a, b) => a.punchedAt.localeCompare(b.punchedAt) || a.sequenceNo - b.sequenceNo);
export const isIn = (d?: AttendanceDay | null) => sortedPunches(d ?? undefined).at(-1)?.punchType === 'IN';
export const fetchToday = async (): Promise<AttendanceDay | null> => (await attendanceApi.myAttendance({ from: today(), to: today() })).content.find((d) => d.workDate === today()) ?? null;

/** Live worked minutes including the currently open IN session. */
export function liveWorkedMinutes(row?: AttendanceDay | null, nowMs = Date.now()): number {
  if (!row) return 0;
  const base = row.productiveMinutes ?? 0;
  if (!isIn(row)) return base;
  const lastIn = sortedPunches(row).at(-1);
  if (!lastIn) return base;
  const elapsed = Math.max(0, Math.floor((nowMs - new Date(lastIn.punchedAt).getTime()) / 60_000));
  return base + elapsed;
}

/**
 * Display badge for today's shift progress:
 * - Shows "Full day" (green) as soon as worked hours reach the target (8h = 480m).
 * - Shows "In progress" while actively punched in (instead of alarming "Missing" / premature "Half day").
 * - Otherwise reflects the server's official dayStatus.
 */
export function shiftStatusLabel(row: AttendanceDay | null | undefined, currentlyIn: boolean, workedMinutes: number, requiredMinutes: number) {
  if (!row) return 'Not marked';
  if (workedMinutes >= requiredMinutes) return <span className="chip good">Full day</span>;
  if (currentlyIn) return <span className="chip warn">{row.dayStatus === 'HALF_DAY' ? 'Half day · Working' : 'Working'}</span>;
  if (row.dayStatus === 'PRESENT') return <span className="chip good">Full day</span>;
  return <StatusChip code={row.dayStatus} />;
}

const geoErrorMessage = (err: GeolocationPositionError) => {
  if (err.code === err.PERMISSION_DENIED) return 'Location permission was denied. Allow location access in your browser site settings and try again.';
  if (err.code === err.POSITION_UNAVAILABLE) return 'Your device could not determine its location. Turn on Location Services / Wi-Fi and try again.';
  if (err.code === err.TIMEOUT) return 'Getting your location timed out. Try again or move to a spot with better signal.';
  return 'Location is needed to punch. Allow location access and try again.';
};

const getPosition = (options: PositionOptions) =>
  new Promise<GeolocationCoordinates>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition((p) => resolve(p.coords), reject, options),
  );

const locate = async () => {
  if (!('geolocation' in navigator)) {
    throw new Error('This browser does not support location. Try Chrome, Edge, or Safari.');
  }
  try {
    return await getPosition({ enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 });
  } catch (err) {
    const geo = err as GeolocationPositionError;
    if (geo.code === geo.PERMISSION_DENIED) throw new Error(geoErrorMessage(geo));
    // Laptops/indoor devices often fail high-accuracy GPS; fall back to Wi-Fi/network fix.
    try {
      return await getPosition({ enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 });
    } catch (fallbackErr) {
      throw new Error(geoErrorMessage(fallbackErr as GeolocationPositionError));
    }
  }
};

export function PunchDialog({ currentlyIn, onClose, onDone, onAuthenticate }: { currentlyIn: boolean; onClose: () => void; onDone: (r: PunchResult) => void; onAuthenticate?: () => void }) {
  const session = useSession()!;
  // Fetch fresh branch GPS coordinates so an admin adding coordinates never stays stale in sessionStorage.
  const me = useQuery({
    queryKey: ['auth', 'me', session.userId],
    queryFn: async () => {
      const fresh = await authApi.me();
      auth.patch({ branches: fresh.branches });
      return fresh;
    },
    staleTime: 0,
  });
  const enrol = useMyEnrolment();
  const branches = me.data?.branches ?? session.branches;
  const camera = useCamera({ label: 'Centre your face in the oval', showOval: true });
  const [branchId, setBranchId] = useState(() => (branches.length === 1 ? branches[0].id : branches.find((b) => b.id === auth.workingBranch())?.id ?? ''));
  const [reason, setReason] = useState<BreakReason | ''>('');
  const [photo, setPhoto] = useState<{ blob: Blob; url: string; quality: PhotoQuality } | null>(null);
  const [lastGps, setLastGps] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);
  const effectiveBranchId = branchId || (branches.length === 1 ? branches[0].id : '');
  const selectedBranch = branches.find((b) => b.id === effectiveBranchId);
  const missingCoords = !!selectedBranch && (selectedBranch.latitude == null || selectedBranch.longitude == null);
  const needsFaceAuth = enrol.status === 'not_enrolled';
  const punch = useAction(async () => {
    if (needsFaceAuth) {
      throw new Error('Authenticate your face first before punching in or out.');
    }
    if (missingCoords) {
      throw new Error(`${selectedBranch!.branchName} (${selectedBranch!.branchCode}) has no GPS coordinates set. Ask an administrator to set Latitude & Longitude under Company → Branches.`);
    }
    // They may have punched on the shop tablet meanwhile; "in" would then record an "out".
    if (isIn(await fetchToday()) !== currentlyIn) throw new Error('Your attendance has changed. Close this and check it again.');
    const at = await locate();
    setLastGps({ lat: at.latitude, lng: at.longitude, acc: at.accuracy });
    return attendanceApi.punchSelf({
      branchId: effectiveBranchId,
      latitude: at.latitude,
      longitude: at.longitude,
      accuracyMetres: at.accuracy,
      breakReason: currentlyIn ? reason || undefined : undefined,
      photo: photo!.blob,
    });
  }, onDone);
  const keep = (p: Promise<Blob>) =>
    p
      .then(async (blob) => {
        const quality = await checkPhotoQuality(blob);
        const url = URL.createObjectURL(blob);
        setPhoto({ blob, url, quality });
      })
      .catch((e) => window.alert(errorText(e)));

  return (
    <div className="scanner-overlay" role="dialog" aria-modal="true" aria-label={currentlyIn ? 'Punch out' : 'Punch in'}>
      <div className="scanner-sheet">
        <div className="scanner-head">
          <div>
            <h2>{currentlyIn ? 'Punch out' : 'Punch in'}</h2>
            <span className="scanner-sub">
              {selectedBranch
                ? `${selectedBranch.branchName} (${selectedBranch.branchCode})`
                : 'Face & GPS verification'}
            </span>
          </div>
          <button type="button" className="scanner-close" aria-label="Close" disabled={punch.isPending} onClick={onClose}>✕</button>
        </div>

        <div className="scanner-stage">
          {needsFaceAuth && (
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 12, background: 'rgb(245 158 11 / .2)', border: '1px solid rgb(245 158 11 / .5)' }}>
              <span style={{ fontSize: 12.5, color: '#fef3c7' }}>Authenticate your face first before punching.</span>
              {onAuthenticate && <button type="button" className="primary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={onAuthenticate}>Authenticate</button>}
            </div>
          )}

          {photo ? (
            <div className="scanner-captured">
              <img src={photo.url} alt="Selfie preview" />
              <span className={`cam-pill bottom-pill ${photo.quality.ok ? 'good' : 'warn'}`}>
                {photo.quality.ok ? 'Ready to verify' : photo.quality.message}
              </span>
              {punch.isPending && (
                <div className="scanner-verifying">
                  <div className="spinner" />
                  <span>Matching face &amp; GPS…</span>
                </div>
              )}
            </div>
          ) : (
            camera.view
          )}

          {!branches.length && <p className="error">No branch is assigned to you.</p>}
          {branches.length > 1 && (
            <div className="scanner-branch">
              <span>Branch</span>
              <select value={effectiveBranchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">Select branch…</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.branchName} ({b.branchCode}){b.latitude == null || b.longitude == null ? ' — no GPS' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          {missingCoords && (
            <p className="error">
              <b>{selectedBranch!.branchName} ({selectedBranch!.branchCode})</b> has no GPS coordinates yet. Ask an administrator to set them under <b>Company → Branches</b>.
            </p>
          )}

          {currentlyIn && (
            <div className="reason-pills" role="group" aria-label="Reason for leaving">
              <button type="button" className={reason === '' ? 'active' : ''} onClick={() => setReason('')}>Going home</button>
              {BREAKS.map(([v, l]) => (
                <button key={v} type="button" className={reason === v ? 'active' : ''} onClick={() => setReason(v)}>
                  {l.replace(' (counts as work)', '')}
                </button>
              ))}
            </div>
          )}

          {selectedBranch && !missingCoords && (
            <p className="scanner-gps-line">
              GPS verified against {selectedBranch.branchCode} ({Number(selectedBranch.latitude).toFixed(4)}, {Number(selectedBranch.longitude).toFixed(4)})
              {lastGps && <> · You: {lastGps.lat.toFixed(4)}, {lastGps.lng.toFixed(4)} (±{Math.round(lastGps.acc)}m)</>}
            </p>
          )}
        </div>

        <div className="scanner-controls">
          {photo ? (
            <div className="scanner-confirm">
              <button type="button" className="retake-btn" disabled={punch.isPending} onClick={() => setPhoto(null)}>Retake</button>
              <button
                type="button"
                className="primary"
                disabled={!effectiveBranchId || missingCoords || needsFaceAuth || punch.isPending}
                onClick={() => punch.mutate()}
              >
                {punch.isPending ? 'Verifying…' : currentlyIn ? '✓ Verify & punch out' : '✓ Verify & punch in'}
              </button>
            </div>
          ) : (
            <div className="shutter-row">
              <label className="cam-alt-btn" style={{ margin: 0 }}>
                <input
                  type="file"
                  accept="image/*"
                  capture="user"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) keep(fileToJpeg(f));
                    e.target.value = '';
                  }}
                />
                📷 Camera
              </label>
              <button
                type="button"
                className="shutter-btn"
                aria-label="Capture selfie"
                disabled={!camera.ready || needsFaceAuth || missingCoords}
                onClick={() => keep(camera.capture())}
              />
              <span />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function MyAttendance() {
  const [month, setMonth] = useState(thisMonth);
  const { from, to } = monthRange(month);
  const [punching, setPunching] = useState(false);
  const [authenticating, setAuthenticating] = useState(false);
  const [result, setResult] = useState<PunchResult | null>(null);
  const [open, setOpen] = useState<AttendanceDay | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const now = useQuery({ queryKey: ['attendance', 'me', 'now', today()], queryFn: async () => ({ row: await fetchToday() }) });
  const days = useQuery({ queryKey: ['attendance', 'me', from, to], queryFn: () => attendanceApi.myAttendance({ from, to, size: 40 }) });
  const holidays = useQuery({ queryKey: ['holidays', from, to], queryFn: () => attendanceApi.holidays({ from, to }) });
  const enrol = useMyEnrolment();
  const rowNow = now.data?.row;
  const currentlyInNow = isIn(rowNow);
  const faceMatchedToday = !!rowNow?.punches?.some((p) => p.matchSimilarity != null);
  useEffect(() => {
    if (faceMatchedToday && enrol.status === 'unavailable') enrol.markEnrolled();
  }, [faceMatchedToday, enrol]);
  useEffect(() => {
    if (!currentlyInNow) return;
    const t = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, [currentlyInNow]);
  // Never override an authoritative `not_enrolled` response from GET /attendance/enrol/me.
  const effectiveFaceStatus =
    enrol.status === 'not_enrolled'
      ? 'not_enrolled'
      : (enrol.status === 'enrolled' || (enrol.status === 'unavailable' && faceMatchedToday) ? 'enrolled' : enrol.status);
  const needsFaceAuth = effectiveFaceStatus === 'not_enrolled';

  return (
    <Page title="My attendance" actions={<MonthPicker month={month} onChange={setMonth} />}>
      <Load q={now}>
        {({ row }) => {
          const currentlyIn = isIn(row);
          const requiredMinutes = row?.requiredMinutes ?? 480;
          const worked = liveWorkedMinutes(row, nowTick);
          const pct = Math.min(100, Math.round((worked / Math.max(1, requiredMinutes)) * 100));
          const fullDayDone = worked >= requiredMinutes;
          return (
            <div className="hero">
              <div className="hero-body">
                <p>{greeting()}</p>
                <div className="clock"><Clock /></div>
                <div className="meta">
                  <div><small>Today</small><b>{shiftStatusLabel(row, currentlyIn, worked, requiredMinutes)}</b></div>
                  <div><small>First in</small><b>{hhmm(row?.firstIn)}</b></div>
                  <div><small>Last out</small><b>{currentlyIn ? 'Working…' : (row?.missingOut ? 'Missing' : hhmm(row?.lastOut))}</b></div>
                  <div><small>Worked</small><b>{row ? duration(worked) : '—'}</b></div>
                  <div>
                    <small>Face ID</small>
                    <b>
                      {effectiveFaceStatus === 'loading' ? '…' : effectiveFaceStatus === 'enrolled' ? <span className="chip good">Verified</span> : effectiveFaceStatus === 'not_enrolled' ? <span className="chip warn">Not set up</span> : <span className="chip">Ready</span>}
                    </b>
                  </div>
                </div>
                {row && (
                  <div className="shift-bar">
                    <div className="shift-bar-head">
                      <span>{fullDayDone ? 'Full day (8h) completed' : `${duration(Math.max(0, requiredMinutes - worked))} left for Full day`}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="shift-track">
                      <div className={`shift-fill ${fullDayDone ? 'done' : ''}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )}
              </div>
              <div className="hero-actions">
                {effectiveFaceStatus !== 'enrolled' && (
                  <button type="button" className={needsFaceAuth ? 'pulse' : undefined} onClick={() => setAuthenticating(true)}>
                    Authenticate face
                  </button>
                )}
                <button
                  className={needsFaceAuth ? undefined : 'pulse'}
                  disabled={needsFaceAuth}
                  title={needsFaceAuth ? 'Authenticate your face first before punching' : undefined}
                  onClick={() => (setResult(null), setPunching(true))}
                >
                  {needsFaceAuth ? '🔒 Punch in' : currentlyIn ? '⏹ Punch out' : '▶ Punch in'}
                </button>
              </div>
            </div>
          );
        }}
      </Load>
      {result && (
        <p className="chip good" style={{ marginBottom: 14 }}>
          {result.message ?? `${result.punchType} recorded at ${hhmm(result.punchedAt)}`}
          {result.matchSimilarity != null ? ` · ${(result.matchSimilarity * 100).toFixed(0)}% face match` : ''}
        </p>
      )}
      <Load q={days}>
        {(d) => {
          const rows = [...d.content].sort((a, b) => b.workDate.localeCompare(a.workDate));
          const count = (s: string) => rows.filter((r) => r.dayStatus === s).length;
          return (
            <>
              <div className="cards">
                <Card label="Present" value={count('PRESENT')} />
                <Card label="Half day" value={count('HALF_DAY')} />
                <Card label="Absent" value={count('ABSENT')} />
                <Card label="On leave" value={count('ON_LEAVE')} />
                <Card label="Fines" value={rupees(rows.reduce((n, r) => n + r.finesPaise, 0))} />
              </div>
              <Table<AttendanceDay>
                rows={rows}
                empty="Nothing recorded this month."
                columns={[
                  { head: 'Date', cell: (r) => <button className="link" onClick={() => setOpen(r)}>{r.workDate}</button> },
                  { head: 'Status', cell: (r) => <><StatusChip code={r.dayStatus} />{r.needsReview ? <> <span className="chip warn">Needs review</span></> : null}</> },
                  { head: 'In', cell: (r) => hhmm(r.firstIn) },
                  { head: 'Out', cell: (r) => (r.missingOut ? 'Missing' : hhmm(r.lastOut)) },
                  { head: 'Worked', cell: (r) => duration(r.productiveMinutes) },
                  { head: 'Late', cell: (r) => (r.lateMinutes ? `${r.lateMinutes} min` : '—') },
                  { head: 'Fine', cell: (r) => (r.fineWaived ? 'Waived' : r.finesPaise ? rupees(r.finesPaise) : '—') },
                ]}
              />
            </>
          );
        }}
      </Load>
      {!!holidays.data?.length && <p className="muted">Holidays: {holidays.data.map((h) => `${h.holidayDate} ${h.name}`).join(', ')}</p>}
      {authenticating && (
        <SelfFaceEnrol
          onCancel={() => setAuthenticating(false)}
          onDone={() => {
            enrol.markEnrolled();
            setAuthenticating(false);
          }}
        />
      )}
      {punching && now.data && (
        <PunchDialog
          currentlyIn={isIn(now.data.row)}
          onClose={() => setPunching(false)}
          onAuthenticate={() => {
            setPunching(false);
            setAuthenticating(true);
          }}
          onDone={(r) => {
            setPunching(false);
            setResult(r);
            void now.refetch();
            void days.refetch();
          }}
        />
      )}
      {open && (
        <Dialog title={`${open.workDate} · ${words(open.dayStatus)}`} onClose={() => setOpen(null)}>
          <div>Branch: {fmt(open.branchName)}</div>
          <div>Worked {duration(open.productiveMinutes)} of {duration(open.requiredMinutes)} · breaks {duration(open.breakMinutes)}</div>
          {!!open.overtimeMinutes && <div>Overtime {duration(open.overtimeMinutes)}</div>}
          {open.fineWaived && <div>Fine waived by {fmt(open.fineWaivedByName)}: {fmt(open.fineWaivedReason)}</div>}
          {open.remarks && <div>{open.remarks}</div>}
          {sortedPunches(open).map((p) => (
            <div key={p.id} className="row">
              <b>{p.punchType}</b> {hhmm(p.punchedAt)}
              <span className="muted">{words(p.method)}{p.breakReason ? ` · ${words(p.breakReason)}` : ''}{p.reviewFlag ? ` · ${p.reviewFlag}` : ''}{p.overrideReason ? ` · ${p.overrideReason}` : ''}</span>
              {p.photoUrl && <a href={p.photoUrl} target="_blank" rel="noreferrer">Photo</a>}
            </div>
          ))}
        </Dialog>
      )}
    </Page>
  );
}

export function Corrections() {
  const user = useSession()!;
  const canDecide = useCan()('ATTENDANCE.OVERRIDE');
  const hasOwn = !isTeamOnly(user.permissions, user.hasEmployeeRecord);
  const [tab, setTab] = useState<'queue' | 'mine'>(canDecide ? 'queue' : 'mine');
  const queue = canDecide && (!hasOwn || tab === 'queue');
  const [state, setState] = useState('');
  const [page, setPage] = useState(0);
  const [asking, setAsking] = useState(false);
  const [deciding, setDeciding] = useState<{ c: Correction; approve: boolean } | null>(null);
  const q = useQuery({
    queryKey: ['corrections', queue, state, page],
    queryFn: () => (queue ? attendanceApi.correctionQueue : attendanceApi.myCorrections)({ state: state || undefined, page, size: 20 }),
    enabled: queue || hasOwn,
  });
  const cancel = useAction((id: string) => attendanceApi.cancelCorrection(id));

  if (!queue && !hasOwn) return <p className="muted">This account has no attendance of its own.</p>;
  return (
    <Page title="Attendance corrections" actions={hasOwn && <button className="primary" onClick={() => setAsking(true)}>Forgot to punch</button>}>
      <div className="tabs">
        {canDecide && hasOwn && (
          <>
            <button className={queue ? 'active' : ''} onClick={() => (setTab('queue'), setPage(0))}>To decide</button>
            <button className={queue ? '' : 'active'} onClick={() => (setTab('mine'), setPage(0))}>Mine</button>
          </>
        )}
        <select aria-label="State" value={state} onChange={(e) => (setState(e.target.value), setPage(0))}>
          <option value="">{queue ? 'Waiting' : 'All'}</option>
          {['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'].map((s) => <option key={s} value={s}>{words(s)}</option>)}
        </select>
      </div>
      <Load q={q}>
        {(d) => (
          <>
            <Table<Correction> paginate={false}
              rows={d.content}
              empty={queue ? 'Nothing is waiting on you.' : 'No correction requests.'}
              columns={[
                ...(queue ? [{ head: 'Who', cell: (c: Correction) => fmt(c.userName) }] : []),
                { head: 'Date', cell: (c) => c.workDate },
                { head: 'Punch', cell: (c) => `${c.punchType} ${hhmm(c.punchedAt)}${c.breakReason ? ` · ${words(c.breakReason)}` : ''}` },
                { head: 'Branch', cell: (c) => fmt(c.branchName) },
                { head: 'Reason', cell: (c) => c.reason },
                { head: 'State', cell: (c) => <>{words(c.state)}<div className="muted">{c.decidedByName}{c.decisionNote ? `: ${c.decisionNote}` : ''}</div></> },
                {
                  head: '',
                  cell: (c) => (
                    <div className="row">
                      {canDecide && c.canDecide && (
                        <>
                          <button onClick={() => setDeciding({ c, approve: true })}>Approve</button>
                          <button className="danger" onClick={() => setDeciding({ c, approve: false })}>Reject</button>
                        </>
                      )}
                      {c.canCancel && <button onClick={() => window.confirm('Withdraw this request?') && cancel.mutate(c.id)}>Withdraw</button>}
                    </div>
                  ),
                },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
      {asking && (
        <FormDialog
          title="Ask for a missed punch"
          submitLabel="Send request"
          initial={{ workDate: today(), branchId: user.branches.length === 1 ? user.branches[0].id : '' }}
          fields={[
            { name: 'branchId', label: 'Branch', type: 'select', required: true, options: user.branches.map((b) => ({ value: b.id, label: b.branchName })) },
            { name: 'workDate', label: 'Date', type: 'date', required: true },
            { name: 'punchType', label: 'Punch', type: 'select', required: true, options: [{ value: 'IN', label: 'In' }, { value: 'OUT', label: 'Out' }] },
            { name: 'time', label: 'Time', type: 'time', required: true },
            { name: 'breakReason', label: 'Break (only for an Out that was a break)', type: 'select', options: BREAKS.map(([value, label]) => ({ value, label })) },
            { name: 'reason', label: 'Reason', type: 'textarea', required: true },
          ]}
          onSubmit={({ time, breakReason, ...v }) =>
            attendanceApi.createCorrection({
              ...(v as CorrectionInput),
              punchedAt: new Date(`${v.workDate}T${time}`).toISOString(),
              breakReason: v.punchType === 'OUT' ? (breakReason as BreakReason | undefined) : undefined,
            })
          }
          onClose={() => setAsking(false)}
        />
      )}
      {deciding && (
        <FormDialog
          title={deciding.approve ? 'Approve correction' : 'Reject correction'}
          submitLabel={deciding.approve ? 'Approve' : 'Reject'}
          fields={[{ name: 'note', label: deciding.approve ? 'Note (optional)' : 'Reason', type: 'textarea', required: !deciding.approve }]}
          onSubmit={(v) => (deciding.approve ? attendanceApi.approveCorrection(deciding.c.id, v.note) : attendanceApi.rejectCorrection(deciding.c.id, v.note))}
          onClose={() => setDeciding(null)}
        />
      )}
    </Page>
  );
}

const mondayOf = (date: string) => {
  const d = new Date(`${date}T00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toLocaleDateString('en-CA');
};

function WeekOffCalendar({ month, selection }: { month: string; selection: WeekOffSelection }) {
  const [picked, setPicked] = useState<string[] | null>(null);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (dates: string[]) => leaveApi.setWeekOffs(`${month}-01`, dates),
    onSuccess: async () => {
      await qc.invalidateQueries();
      setPicked(null);
    },
  });
  const dates = picked ?? selection.dates;
  const days = Number(monthRange(month).to.slice(8));
  const blanks = (new Date(`${month}-01T00:00`).getDay() + 6) % 7;

  const toggle = (date: string) => {
    if (dates.includes(date)) return setPicked(dates.filter((d) => d !== date));
    if (selection.allowedPerWeek > 0 && dates.filter((d) => mondayOf(d) === mondayOf(date)).length >= selection.allowedPerWeek)
      return window.alert(`Only ${selection.allowedPerWeek} day(s) off per week.`);
    setPicked([...dates, date]);
  };

  return (
    <>
      <p>{dates.length} of {selection.allowedThisMonth} picked · up to {selection.allowedPerWeek} per week</p>
      {!dates.length && selection.fallbackDays && <p className="muted">Nothing picked, so your usual days apply: {selection.fallbackDays}</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 44px)', gap: 4, marginBottom: 12 }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d} className="muted">{d}</span>)}
        {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`;
          return (
            <button key={date} aria-pressed={dates.includes(date)} className={dates.includes(date) ? 'primary' : ''} style={{ padding: 6 }} onClick={() => toggle(date)}>
              {i + 1}
            </button>
          );
        })}
      </div>
      <button className="primary" disabled={!picked || save.isPending} onClick={() => save.mutate(dates)}>Save</button>
      {save.error && <p className="error">{errorText(save.error)}</p>}
    </>
  );
}

export function WeekOffs() {
  const [month, setMonth] = useState(thisMonth);
  const q = useQuery({ queryKey: ['week-offs', month], queryFn: () => leaveApi.weekOffs(`${month}-01`) });
  return (
    <Page title="Week offs" actions={<MonthPicker month={month} onChange={setMonth} max="" />}>
      <Load q={q}>
        {(s) => (s ? <WeekOffCalendar key={month} month={month} selection={s} /> : <p className="muted">There is no employee record for this account yet.</p>)}
      </Load>
    </Page>
  );
}

export function ShiftRules() {
  const q = useQuery({ queryKey: ['attendance', 'rules', 'me'], queryFn: attendanceApi.effectiveRules });
  const minutes = (n: number | null) => (n === null ? '—' : `${n} min`);
  return (
    <Page title="Shift rules">
      <Load q={q}>
        {(r) => (
          <>
            <div className="cards">
              <Card label="Shift starts" value={fmt(r.shiftStartTime)} />
              <Card label="Late but present within" value={minutes(r.presentBufferMinutes)} />
              <Card label="Half day window after that" value={minutes(r.halfDayBufferMinutes)} />
              <Card label="Required work" value={duration(r.minProductiveMinutes)} />
              <Card label="Weekly off" value={fmt(r.weeklyOffDays)} />
              <Card label="Offs per week" value={fmt(r.weeklyOffCount)} />
              <Card label="Late fine" value={rupees(r.lateFinePaise)} />
              <Card label="Lunch allowance" value={minutes(r.lunchAllowanceMinutes)} />
              <Card label="Lunch fine after" value={minutes(r.lunchFineAfterMinutes)} />
              <Card label="Lunch fine" value={rupees(r.lunchFinePaise)} />
            </div>
            <p className="muted">Rule applied: {r.appliedRuleName ?? '—'}</p>
          </>
        )}
      </Load>
    </Page>
  );
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Kiosk() {
  const branches = useSession()!.branches;
  // Several branches: the chosen working branch, never a silent first one.
  const [branchId, setBranchId] = useState(() => (branches.length === 1 ? branches[0].id : branches.find((b) => b.id === auth.workingBranch())?.id ?? ''));
  const camera = useCamera();
  const punch = useMutation({
    mutationFn: async (reason?: BreakReason) => {
      const frames: Blob[] = [];
      // Three separate frames: the server refuses if they do not all name the same person.
      for (let i = 0; i < 3; i++) {
        if (i) await wait(350);
        frames.push(await camera.capture());
      }
      return attendanceApi.punchKiosk(branchId, frames, reason);
    },
    // The result clears itself so the next person does not see it.
    onSettled: () => void setTimeout(() => punch.reset(), 8000),
  });
  const disabled = !camera.ready || !branchId || !punch.isIdle;
  const r = punch.data;

  return (
    <Page
      title="Kiosk punch"
      actions={
        branches.length > 1 && (
          <select
            aria-label="Branch"
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              auth.setWorkingBranch(e.target.value);
            }}
          >
            <option value="">Select branch…</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.branchName}</option>)}
          </select>
        )
      }
    >
      {!branches.length && <p className="error">No branch is assigned to this account.</p>}
      {camera.view}
      <div className="row">
        <button className="primary" disabled={disabled} onClick={() => punch.mutate(undefined)}>Punch (arrive / return / go home)</button>
        {BREAKS.map(([v, l]) => <button key={v} disabled={disabled} onClick={() => punch.mutate(v)}>Step out: {l}</button>)}
      </div>
      {punch.isPending && <p className="muted">Checking…</p>}
      {punch.error && <p className="error">{errorText(punch.error)}</p>}
      {r && (
        <div className="card">
          <b>{r.userName}</b>
          {r.punchType} at {hhmm(r.punchedAt)} · {words(r.dayStatus)}
          {r.message && <div>{r.message}</div>}
        </div>
      )}
    </Page>
  );
}
