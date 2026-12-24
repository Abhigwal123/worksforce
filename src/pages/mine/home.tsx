import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { attendanceApi } from '@/api/endpoints/attendance';
import { dashboardApi } from '@/api/endpoints/dashboard';
import { notificationsApi } from '@/api/endpoints/notices';
import { oversightApi } from '@/api/endpoints/oversight';
import { useCan, useSession } from '@/auth/store';
import { hasOwnRecord, isTeamOnly } from '@/constants/permissions';
import type { PunchResult } from '@/types/attendance';
import type { NotificationItem } from '@/types/engagementFeed';
import { fmt, Load, Page, Pager, Table, today, useAction } from '@/ui';
import { fetchToday, isIn, liveWorkedMinutes, PunchDialog, shiftStatusLabel } from './attendance';
import { SelfFaceEnrol, useMyEnrolment } from './faceSetup';
import { Card, duration, hhmm, StatusChip, words } from './shared';
import { Clock, greeting } from './hero';

function TeamToday() {
  const q = useQuery({ queryKey: ['attendance', 'summary', today()], queryFn: () => attendanceApi.summary(today()) });
  return (
    <>
      <h2>Team today</h2>
      <Load q={q}>
        {(d) => {
          const notMarked = d.branches.flatMap((b) => b.people.filter((p) => p.bucket === 'NOT_MARKED').map((p) => ({ id: p.userId, name: p.name, branch: b.branchName })));
          return (
            <>
              <div className="cards">
                <Card label="Staff" value={d.totals.headcount} />
                <Card label="Present" value={d.totals.present} />
                <Card label="Half day" value={d.totals.halfDay} />
                <Card label="Absent" value={d.totals.absent} />
                <Card label="Not marked" value={d.totals.notMarked} />
                <Card label="Week off" value={d.totals.weeklyOff} />
                <Card label="On leave" value={d.totals.onLeave} />
              </div>
              {notMarked.length > 0 && (
                <>
                  <h3>Not marked yet</h3>
                  <Table rows={notMarked} columns={[{ head: 'Name', cell: (p) => p.name }, { head: 'Branch', cell: (p) => p.branch }]} />
                </>
              )}
            </>
          );
        }}
      </Load>
    </>
  );
}

function MyToday() {
  const user = useSession()!;
  const [punching, setPunching] = useState(false);
  const [authenticating, setAuthenticating] = useState(false);
  const [result, setResult] = useState<PunchResult | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const q = useQuery({ queryKey: ['attendance', 'me', 'today', today()], queryFn: fetchToday });
  const enrol = useMyEnrolment();
  const row = q.data;
  const currentlyIn = isIn(row);
  const faceMatchedToday = !!row?.punches?.some((p) => p.matchSimilarity != null);
  useEffect(() => {
    if (faceMatchedToday && enrol.status === 'unavailable') enrol.markEnrolled();
  }, [faceMatchedToday, enrol]);
  useEffect(() => {
    if (!currentlyIn) return;
    const t = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, [currentlyIn]);
  const requiredMinutes = row?.requiredMinutes ?? 480;
  const worked = liveWorkedMinutes(row, nowTick);
  const pct = Math.min(100, Math.round((worked / Math.max(1, requiredMinutes)) * 100));
  const fullDayDone = worked >= requiredMinutes;
  // Never override an authoritative `not_enrolled` response from GET /attendance/enrol/me
  // (e.g. after HR/admin resets a user's face mid-day).
  const effectiveFaceStatus =
    enrol.status === 'not_enrolled'
      ? 'not_enrolled'
      : (enrol.status === 'enrolled' || (enrol.status === 'unavailable' && faceMatchedToday) ? 'enrolled' : enrol.status);
  const needsFaceAuth = effectiveFaceStatus === 'not_enrolled';
  const shiftLabel = shiftStatusLabel(row, currentlyIn, worked, requiredMinutes);
  return (
    <>
      <div className="hero">
        <div className="hero-body">
          <p>{greeting()},</p>
          <h2>{user.fullName}</h2>
          <p className="muted" style={{ margin: '2px 0 6px' }}>
            <Clock /> · {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
          </p>
          <div className="meta">
            <div>
              <small>Today</small>
              <b>{q.isPending ? '…' : shiftLabel}</b>
            </div>
            <div><small>First in</small><b>{hhmm(row?.firstIn)}</b></div>
            <div><small>Last out</small><b>{currentlyIn ? 'Working…' : (row?.missingOut ? 'Missing' : hhmm(row?.lastOut))}</b></div>
            <div><small>Worked</small><b>{row ? duration(worked) : '—'}</b></div>
            <div><small>Punches</small><b>{row?.punches?.length ?? 0}</b></div>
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
            <button
              type="button"
              className={needsFaceAuth ? 'pulse' : undefined}
              onClick={() => setAuthenticating(true)}
            >
              Authenticate face
            </button>
          )}
          <button
            className={needsFaceAuth ? undefined : 'pulse'}
            disabled={q.isPending || needsFaceAuth}
            title={needsFaceAuth ? 'Authenticate your face first before punching' : undefined}
            onClick={() => (setResult(null), setPunching(true))}
          >
            {needsFaceAuth ? '🔒 Punch in' : currentlyIn ? '⏹ Punch out' : '▶ Punch in'}
          </button>
          <Link to="/my-attendance">Full history &amp; corrections →</Link>
        </div>
      </div>
      {needsFaceAuth && (
        <p className="chip warn" style={{ marginBottom: 14 }}>
          Authenticate your face first to enable daily punch in/out.
        </p>
      )}
      {result && (
        <p className="chip good" style={{ marginBottom: 14 }}>
          {result.message ?? `${result.punchType} recorded at ${hhmm(result.punchedAt)}`}
          {result.matchSimilarity != null ? ` · ${(result.matchSimilarity * 100).toFixed(0)}% face match` : ''}
        </p>
      )}
      {q.error && <p className="error">{String((q.error as Error).message)}</p>}
      {authenticating && (
        <SelfFaceEnrol
          onCancel={() => setAuthenticating(false)}
          onDone={() => {
            enrol.markEnrolled();
            setAuthenticating(false);
          }}
        />
      )}
      {punching && (
        <PunchDialog
          currentlyIn={currentlyIn}
          onClose={() => setPunching(false)}
          onAuthenticate={() => {
            setPunching(false);
            setAuthenticating(true);
          }}
          onDone={(r) => {
            setPunching(false);
            setResult(r);
            void q.refetch();
          }}
        />
      )}
    </>
  );
}

function Engagement() {
  const q = useQuery({ queryKey: ['me', 'dashboard'], queryFn: dashboardApi.get });
  return (
    <Load q={q}>
      {(d) => (
        <>
          <div className="cards">
            <Card label="My searches (30 days)" value={d.mySearches30d} />
            <Card label="Viewed today" value={d.viewedToday} />
            <Card label="Favourites" value={d.favouriteCount} />
          </div>
          <h2>Most searched</h2>
          <Table
            rows={d.topSearchedModels}
            columns={[
              { head: 'Item', cell: (m) => m.modelName },
              { head: 'Brand', cell: (m) => fmt(m.brandName) },
              { head: 'Searches', cell: (m) => m.searchCount },
            ]}
          />
        </>
      )}
    </Load>
  );
}

export function Dashboard() {
  const can = useCan();
  const user = useSession()!;
  const own = !user.systemRole && !isTeamOnly(user.permissions, user.hasEmployeeRecord);
  const team = can('ATTENDANCE.MODULE') && can('ATTENDANCE.VIEW');
  return (
    <Page
      title="Dashboard"
      actions={
        hasOwnRecord(user.permissions, user.hasEmployeeRecord) && (
          <>
            <Link to="/salary-slips">My salary slips</Link>
            <Link to="/my-documents">My documents</Link>
          </>
        )
      }
    >
      {own && <MyToday />}
      {can('ENGAGEMENT.VIEW') && <Engagement />}
      {team && <TeamToday />}
    </Page>
  );
}

export function AdminDashboard() {
  const can = useCan();
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ['reports', 'dashboard'], queryFn: oversightApi.dashboard });
  const top = useQuery({ queryKey: ['reports', 'top-models', days], queryFn: () => oversightApi.topModels(days, 10) });
  return (
    <Page title="Company overview">
      <Load q={q}>
        {(d) => (
          <>
            <div className="cards">
              {'totalActiveModels' in d && <Card label="Active items" value={d.totalActiveModels} />}
              {'activeUsers' in d && <Card label="Active users" value={d.activeUsers} />}
              <Card label="Last upload" value={d.lastUploadFileName ?? '—'} />
              <Card label="Uploaded by" value={d.lastUploadBy ?? '—'} />
              <Card label="Uploaded at" value={fmt(d.lastUploadAt)} />
            </div>
            {d.activitySeries.length > 0 && (
              <>
                <h2>Activity</h2>
                <div className="cards">{d.activitySeries.map((n, i) => <Card key={i} label={d.activityLabels[i]} value={n} />)}</div>
              </>
            )}
            <h2>Recent activity</h2>
            <Table
              rows={d.recentActivities}
              columns={[
                { head: 'When', cell: (a) => fmt(a.occurredAt) },
                { head: 'Who', cell: (a) => fmt(a.actorName) },
                { head: 'What', cell: (a) => `${words(a.action)} ${words(a.entityType).toLowerCase()}` },
                { head: 'Record', cell: (a) => fmt(a.label) },
              ]}
            />
          </>
        )}
      </Load>
      <div className="page-head">
        <h2>Most searched items</h2>
        <select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[7, 30, 90].map((n) => <option key={n} value={n}>Last {n} days</option>)}
        </select>
      </div>
      <Load q={top}>
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              { head: 'Item', cell: (m) => m.modelName },
              { head: 'Brand', cell: (m) => fmt(m.brandName) },
              { head: 'Searches', cell: (m) => m.searchCount },
            ]}
          />
        )}
      </Load>
      {can('ATTENDANCE.MODULE') && can('ATTENDANCE.VIEW') && <TeamToday />}
    </Page>
  );
}

export function Notifications() {
  const [page, setPage] = useState(0);
  const q = useQuery({ queryKey: ['notifications', 'feed', page], queryFn: () => notificationsApi.feed(page, 20) });
  const unread = useQuery({ queryKey: ['notifications', 'unread'], queryFn: notificationsApi.unreadCount });
  const read = useAction((id: string) => notificationsApi.markRead(id));
  return (
    <Page title="Notifications" actions={!!unread.data && <span className="muted">{unread.data} unread</span>}>
      <Load q={q}>
        {(d) => (
          <>
            <Table<NotificationItem> paginate={false}
              rows={d.content}
              columns={[
                { head: 'When', cell: (n) => fmt(n.createdAt) },
                { head: 'Notification', cell: (n) => <>{n.read ? n.title : <b>● {n.title}</b>}<div className="muted">{n.body}</div></> },
                { head: '', cell: (n) => !n.read && <button onClick={() => read.mutate(n.id)}>Mark read</button> },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
    </Page>
  );
}
