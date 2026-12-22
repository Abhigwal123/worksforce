import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { attendanceApi } from '@/api/endpoints/attendance';
import { useCan } from '@/auth/store';
import type { AttendanceDay, DayCounts, DayPerson, Enrolment } from '@/types/attendance';
import { download, errorText, fmt, FormDialog, Load, Page, Pager, Table, thisMonth, today, useAction } from '@/ui';
import { Cards, hours, Modal, money, nice, opts, time, useBranchOptions, useRun } from './shared';

const STATUSES = ['PRESENT', 'HALF_DAY', 'ABSENT', 'WEEKLY_OFF', 'HOLIDAY', 'ON_LEAVE'];
type Who = { userId: string; name: string; branchId?: string };

function countCards(c: DayCounts): [string, number][] {
  const all: [string, number | undefined][] = [
    ['Headcount', c.headcount], ['Present', c.present], ['Half day', c.halfDay], ['Absent', c.absent], ['Not marked', c.notMarked],
    ['On leave', c.onLeave], ['Week off', c.weeklyOff], ['Holiday', c.holiday],
    ['Late', c.late], ['Working', c.working], ['On break', c.onBreak], ['Not checked out', c.notCheckedOut], ['Flagged', c.flagged],
  ];
  return all.filter((x): x is [string, number] => x[1] !== undefined);
}

function RecordPunch({ who, date, onClose, onDone }: { who: Who; date: string; onClose: () => void; onDone?: (d: AttendanceDay) => void }) {
  const branches = useBranchOptions();
  return (
    <FormDialog
      title={`Record punch for ${who.name}`}
      initial={{ workDate: date, punchType: 'IN', branchId: who.branchId }}
      fields={[
        { name: 'workDate', label: 'Date', type: 'date', required: true },
        { name: 'time', label: 'Time', type: 'time', required: true },
        { name: 'punchType', label: 'Type', type: 'select', options: opts(['IN', 'OUT']), required: true },
        { name: 'breakReason', label: 'Break reason (OUT only, blank = going home)', type: 'select', options: opts(['LUNCH', 'PERSONAL', 'OFFICIAL']) },
        { name: 'branchId', label: 'Branch', type: 'select', options: branches },
        { name: 'reason', label: 'Reason', type: 'textarea', required: true },
      ]}
      onSubmit={async (v) => {
        const day = await attendanceApi.override({
          userId: who.userId, branchId: v.branchId, workDate: v.workDate, punchType: v.punchType, reason: v.reason,
          punchedAt: new Date(`${v.workDate}T${v.time}`).toISOString(),
          breakReason: v.punchType === 'OUT' ? v.breakReason : undefined,
        });
        onDone?.(day);
      }}
      onClose={onClose}
    />
  );
}

/** Webcam captures and/or chosen photos; the server wants at least three. */
function FaceEnrol({ who, onClose }: { who: Who; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [camera, setCamera] = useState(false);
  const [result, setResult] = useState<Enrolment | null>(null);
  const [problem, setProblem] = useState('');
  const save = useAction(() => attendanceApi.enrolFace(who.userId, photos, who.branchId), setResult);
  const remove = useAction(() => attendanceApi.removeEnrolment(who.userId), () => window.alert('Face enrolment removed.'));

  useEffect(() => {
    if (!camera) return;
    let stream: MediaStream | undefined;
    let gone = false;
    setProblem('');
    if (!navigator.mediaDevices) return setProblem('This browser has no camera access (needs https or localhost).');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
      .then((s) => {
        if (gone) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) video.current.srcObject = s;
      })
      .catch((e) => setProblem(errorText(e)));
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [camera]);

  const capture = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const canvas = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight });
    canvas.getContext('2d')!.drawImage(v, 0, 0);
    canvas.toBlob((b) => b && setPhotos((p) => [...p, b]), 'image/jpeg', 0.9);
  };

  return (
    <Modal title={`Face enrolment: ${who.name}`} onClose={onClose}>
      <p className="muted">Take about ten photos (at least three) where the person will punch. Enrolling again replaces the old one.</p>
      <div className="row">
        <button onClick={() => setCamera(!camera)}>{camera ? 'Stop camera' : 'Use webcam'}</button>
        {camera && <button onClick={capture}>Capture</button>}
        <input type="file" accept="image/jpeg,image/png" multiple onChange={(e) => {
          const chosen = [...(e.target.files ?? [])];
          setPhotos((p) => [...p, ...chosen]);
          e.target.value = '';
        }} />
      </div>
      {problem && <p className="error">{problem}</p>}
      {camera && <video ref={video} autoPlay muted playsInline />}
      <div className="row">
        <span>{photos.length} photo(s)</span>
        {photos.length > 0 && <button onClick={() => (setPhotos([]), setResult(null))}>Clear</button>}
      </div>
      {result && (
        <div>
          <p>Enrolled.{result.testMatch && ` Test match ${result.testMatch.passed ? 'passed' : 'failed'} (score ${result.testMatch.score.toFixed(2)}, needs ${result.testMatch.threshold}).`}</p>
          {result.matchableBranchNames && <p className="muted">Recognised at: {result.matchableBranchNames.join(', ') || 'no branch'}</p>}
          {(result.rejectedPhotos ?? []).map((r) => <p key={r.index} className="error">Photo {r.index + 1}: {r.reason}</p>)}
        </div>
      )}
      <div className="row end">
        <button className="danger" disabled={remove.isPending} onClick={() => window.confirm(`Remove ${who.name}'s face enrolment?`) && remove.mutate()}>Remove enrolment</button>
        <button className="primary" disabled={photos.length < 3 || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Uploading…' : 'Enrol'}</button>
      </div>
    </Modal>
  );
}

export function TeamAttendance() {
  const can = useCan();
  const [date, setDate] = useState(today());
  const [branch, setBranch] = useState('');
  const [punch, setPunch] = useState<Who | null>(null);
  const [face, setFace] = useState<Who | null>(null);
  const q = useQuery({ queryKey: ['summary', date], queryFn: () => attendanceApi.summary(date) });

  const people = (rows: DayPerson[], branchId: string) => (
    <Table rows={rows} columns={[
      { head: 'Name', cell: (p) => p.name },
      { head: 'Status', cell: (p) => [nice(p.bucket), p.late && `late ${p.lateMinutes ?? ''}m`, p.onBreak && 'on break', p.flagged && 'flagged'].filter(Boolean).join(', ') },
      { head: 'In', cell: (p) => time(p.firstIn) },
      { head: 'Out', cell: (p) => time(p.lastOut) },
      { head: '', cell: (p) => (
        <div className="row">
          {can('ATTENDANCE.OVERRIDE') && <button onClick={() => setPunch({ userId: p.userId, name: p.name, branchId })}>Record punch</button>}
          {can('ATTENDANCE.ENROL') && <button onClick={() => setFace({ userId: p.userId, name: p.name, branchId })}>Face</button>}
        </div>
      ) },
    ]} />
  );

  return (
    <Page title="Team attendance" actions={
      <>
        {can('ATTENDANCE.OVERRIDE') && <Link to="/corrections">Correction requests</Link>}
        <input type="date" aria-label="Date" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </>
    }>
      <Load q={q}>{(d) => {
        const shown = d.branches.find((b) => b.branchId === branch);
        return (
          <>
            <Cards items={countCards(shown ?? d.totals)} />
            <p className="muted">Choose a branch to see its people.</p>
            <Table rows={d.branches} empty="No branches to show." columns={[
              { head: 'Branch', cell: (b) => <button className="link" onClick={() => setBranch(b.branchId === branch ? '' : b.branchId)}>{b.branchName}</button> },
              { head: 'Headcount', cell: (b) => b.headcount },
              { head: 'Present', cell: (b) => b.present },
              { head: 'Half day', cell: (b) => b.halfDay },
              { head: 'Absent', cell: (b) => b.absent },
              { head: 'Not marked', cell: (b) => b.notMarked },
              { head: 'On leave', cell: (b) => b.onLeave },
            ]} />
            {shown && <><h3>{shown.branchName}</h3>{people(shown.people, shown.branchId)}</>}
            {!!d.departments?.length && (
              <>
                <h3>By department</h3>
                <Table rows={d.departments} columns={[
                  { head: 'Department', cell: (x) => x.departmentName ?? 'No department' },
                  { head: 'Headcount', cell: (x) => x.headcount },
                  { head: 'Present', cell: (x) => x.present },
                  { head: 'Absent', cell: (x) => x.absent },
                  { head: 'Not marked', cell: (x) => x.notMarked },
                ]} />
              </>
            )}
          </>
        );
      }}</Load>
      {punch && <RecordPunch who={punch} date={date} onClose={() => setPunch(null)} />}
      {face && <FaceEnrol who={face} onClose={() => setFace(null)} />}
    </Page>
  );
}

function DayDetail({ day, onClose }: { day: AttendanceDay; onClose: () => void }) {
  const can = useCan();
  const override = can('ATTENDANCE.OVERRIDE');
  const [d, setDay] = useState(day);
  const [punch, setPunch] = useState(false);
  const change = useAction((f: () => Promise<AttendanceDay>) => f(), setDay);
  const ask = (label: string, f: (reason: string) => Promise<AttendanceDay>) => {
    const reason = window.prompt(label)?.trim();
    if (reason) change.mutate(() => f(reason));
  };
  return (
    <Modal title={`${d.userName ?? 'Day'} — ${d.workDate}`} onClose={onClose}>
      <p>
        {nice(d.dayStatus)} · {fmt(d.branchName)} · worked {hours(d.workedMinutes)} · productive {hours(d.productiveMinutes)} · late {d.lateMinutes ?? 0}m
        {d.missingOut && ' · missing OUT'}{d.openBreak && ' · break still open'}
      </p>
      <p>Fines: {money(d.finesPaise)}{d.fineWaived && ` (waived ${money(d.fineWaivedPaise)} by ${d.fineWaivedByName ?? '—'}: ${d.fineWaivedReason ?? ''})`}</p>
      {d.remarks && <p className="muted">{d.remarks}</p>}
      <Table rows={d.punches} empty="No punches." columns={[
        { head: 'Time', cell: (p) => `${p.punchType} ${time(p.punchedAt)}` },
        { head: 'Break', cell: (p) => nice(p.breakReason) },
        { head: 'Method', cell: (p) => `${nice(p.method)}${p.overriddenByName ? ` by ${p.overriddenByName}: ${p.overrideReason ?? ''}` : ''}` },
        { head: 'Flag', cell: (p) => fmt(p.reviewFlag) },
        { head: 'Distance', cell: (p) => (p.distanceMetres == null ? '—' : `${Math.round(p.distanceMetres)} m`) },
        { head: 'Photo', cell: (p) => (p.photoUrl ? <a href={p.photoUrl} target="_blank" rel="noreferrer">View</a> : '—') },
        { head: '', cell: (p) => override && <button className="danger" onClick={() => ask('Reason for removing this punch', (r) => attendanceApi.voidPunch(p.id, r))}>Void</button> },
      ]} />
      {override && (
        <div className="row end">
          {d.finesPaise > 0 && !d.fineWaived && <button onClick={() => ask('Reason for waiving the fine', (r) => attendanceApi.waiveFine(d.id, r))}>Waive fine</button>}
          <button onClick={() => setPunch(true)}>Record punch</button>
        </div>
      )}
      {punch && <RecordPunch who={{ userId: d.userId, name: d.userName ?? 'employee', branchId: d.branchId ?? undefined }} date={d.workDate} onDone={(next) => next.id === d.id && setDay(next)} onClose={() => setPunch(false)} />}
    </Modal>
  );
}

export function Register() {
  const can = useCan();
  const branches = useBranchOptions();
  const [f, setF] = useState({ from: today().slice(0, 8) + '01', to: today(), branchId: '', status: '' });
  const [month, setMonth] = useState(thisMonth());
  const [page, setPage] = useState(0);
  const [day, setDay] = useState<AttendanceDay | null>(null);
  const q = useQuery({
    queryKey: ['register', f, page],
    queryFn: () => attendanceApi.register({ from: f.from, to: f.to, branchId: f.branchId || undefined, status: f.status || undefined, page, size: 30 }),
  });
  const run = useRun();
  const set = (k: keyof typeof f, v: string) => (setF({ ...f, [k]: v }), setPage(0));
  const exportAs = (format: 'xlsx' | 'csv') => download(attendanceApi.exportPath(month, format, f.branchId || undefined), `attendance-${month}.${format}`);

  return (
    <Page title="Attendance register" actions={
      <>
        <input type="month" aria-label="Export month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        <button onClick={() => exportAs('xlsx')}>Export xlsx</button>
        <button onClick={() => exportAs('csv')}>Export csv</button>
        <button onClick={() => download(attendanceApi.finesCsvPath(f.from, f.to, f.branchId || undefined), `fines-${f.from}-${f.to}.csv`)}>Fines csv</button>
        {can('ATTENDANCE.CONFIG') && (
          <button onClick={() => {
            const d = window.prompt('Run the late / missing-out check for date (YYYY-MM-DD)', new Date(Date.now() - 86_400_000).toLocaleDateString('en-CA'));
            if (d) run.mutate(async () => {
              await attendanceApi.runExceptionCheck(d);
              window.alert('Check completed.');
            });
          }}>Run exception check</button>
        )}
      </>
    }>
      <div className="row">
        <label>From <input type="date" value={f.from} onChange={(e) => set('from', e.target.value)} /></label>
        <label>To <input type="date" value={f.to} onChange={(e) => set('to', e.target.value)} /></label>
        <select aria-label="Branch" value={f.branchId} onChange={(e) => set('branchId', e.target.value)}>
          <option value="">All branches</option>
          {branches.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
        </select>
        <select aria-label="Status" value={f.status} onChange={(e) => set('status', e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{nice(s)}</option>)}
        </select>
      </div>
      <Load q={q}>{(d) => (
        <>
          <Table paginate={false} rows={d.content} empty="No records." columns={[
            { head: 'Date', cell: (r) => r.workDate },
            { head: 'Name', cell: (r) => <button className="link" onClick={() => setDay(r)}>{r.userName ?? r.userId}</button> },
            { head: 'Branch', cell: (r) => fmt(r.branchName) },
            { head: 'Status', cell: (r) => `${nice(r.dayStatus)}${r.needsReview ? ' (review)' : ''}` },
            { head: 'In', cell: (r) => time(r.firstIn) },
            { head: 'Out', cell: (r) => (r.missingOut ? 'Missing' : time(r.lastOut)) },
            { head: 'Productive', cell: (r) => hours(r.productiveMinutes) },
            { head: 'Late', cell: (r) => (r.lateMinutes ? `${r.lateMinutes}m` : '—') },
            { head: 'Fine', cell: (r) => (r.fineWaived ? 'Waived' : r.finesPaise ? money(r.finesPaise) : '—') },
          ]} />
          <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
        </>
      )}</Load>
      {day && <DayDetail day={day} onClose={() => setDay(null)} />}
    </Page>
  );
}
