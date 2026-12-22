import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { attendanceApi } from '@/api/endpoints/attendance';
import { auth, useSession } from '@/auth/store';
import { AppError } from '@/types/api';
import type { Enrolment } from '@/types/attendance';
import { errorText } from '@/ui';
import { Logo } from '@/ui/brand';
import { checkPhotoQuality, fileToJpeg, useCamera, type PhotoQuality } from './shared';

const MIN_SHOTS = 3;

const ANGLES = [
  { key: 'front', short: 'Front', prompt: '1. Look straight at the camera', required: true },
  { key: 'left', short: 'Left', prompt: '2. Turn your head slightly left', required: true },
  { key: 'right', short: 'Right', prompt: '3. Turn your head slightly right', required: true },
  { key: 'up', short: 'Chin up', prompt: '4. Tilt chin slightly up (optional)', required: false },
  { key: 'natural', short: 'Natural', prompt: '5. Slight smile, eyes open (optional)', required: false },
] as const;

type AngleShot = { blob: Blob; url: string; quality: PhotoQuality };

export type MyEnrolStatus = 'loading' | 'enrolled' | 'not_enrolled' | 'unavailable' | 'error';

/**
 * Shared query for whether the signed-in user has enrolled their own face yet.
 * Maps HTTP 403/404/405 to `unavailable` so older servers without /enrol/me never lock users out silently.
 */
export function useMyEnrolment(enabled = true) {
  const user = useSession();
  const qc = useQueryClient();
  const key = ['attendance', 'enrol', 'me', user?.userId] as const;
  const q = useQuery({
    queryKey: key,
    enabled: enabled && !!user,
    staleTime: 60_000,
    retry: false,
    queryFn: async () => {
      try {
        const res = await attendanceApi.myEnrolment();
        return { unavailable: false as const, data: res };
      } catch (e) {
        if (e instanceof AppError && (e.status === 403 || e.status === 404 || e.status === 405)) {
          return { unavailable: true as const, data: null };
        }
        throw e;
      }
    },
  });

  const localHintKey = user ? `vw.faceEnrolled.${user.userId}` : null;
  let status: MyEnrolStatus = 'loading';
  if (q.isError) status = 'error';
  else if (q.data?.unavailable) {
    status = localHintKey && localStorage.getItem(localHintKey) === '1' ? 'enrolled' : 'unavailable';
  } else if (q.data?.data?.enrolled === true) {
    status = 'enrolled';
    if (localHintKey) localStorage.setItem(localHintKey, '1');
  } else if (q.data?.data?.enrolled === false) {
    status = 'not_enrolled';
    if (localHintKey) localStorage.removeItem(localHintKey);
  }

  const markEnrolled = () => {
    if (!user) return;
    if (localHintKey) localStorage.setItem(localHintKey, '1');
    qc.setQueryData(key, {
      unavailable: false as const,
      data: { ...(q.data?.data ?? { userId: user.userId, userName: user.fullName, photoCount: 0 }), enrolled: true },
    });
  };

  return { status, data: q.data?.data ?? null, refetch: q.refetch, markEnrolled };
}

/**
 * Production multi-angle face registration flow (Aadhaar/eKYC-style):
 * Guides the user through Front, Left, Right (+ optional Chin up & Natural),
 * checks brightness/sharpness locally before upload, and maps server rejections
 * directly to the corresponding angle slot for 1-tap retake.
 */
export function SelfFaceEnrol({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const user = useSession()!;
  const [branchId, setBranchId] = useState(
    () => (user.branches.length === 1 ? user.branches[0].id : user.branches.find((b) => b.id === auth.workingBranch())?.id ?? user.branches[0]?.id ?? ''),
  );
  const [slots, setSlots] = useState<(AngleShot | null)[]>(() => ANGLES.map(() => null));
  const [activeIdx, setActiveIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rejectedBySlot, setRejectedBySlot] = useState<Record<number, string>>({});
  const [result, setResult] = useState<Enrolment | null>(null);

  const activeAngle = ANGLES[activeIdx];
  const capturedCount = slots.filter(Boolean).length;
  const requiredReady = ANGLES.slice(0, MIN_SHOTS).every((_, i) => slots[i] !== null);
  const hasQualityWarn = slots.some((s) => s && !s.quality.ok);
  const camera = useCamera({ label: activeAngle.prompt, showOval: true });

  // Clean up object URLs on unmount only.
  useEffect(() => {
    return () => {
      slots.forEach((s) => s && URL.revokeObjectURL(s.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveIntoSlot = async (idx: number, blob: Blob) => {
    const quality = await checkPhotoQuality(blob);
    const url = URL.createObjectURL(blob);
    setSlots((old) => {
      const next = [...old];
      if (next[idx]) URL.revokeObjectURL(next[idx]!.url);
      next[idx] = { blob, url, quality };
      return next;
    });
    setRejectedBySlot((old) => {
      const copy = { ...old };
      delete copy[idx];
      return copy;
    });
    setResult(null);
    setError('');
    // Advance to the next empty angle slot automatically (required first).
    const nextEmpty = ANGLES.findIndex((_, i) => i > idx && slots[i] === null);
    if (nextEmpty !== -1) setActiveIdx(nextEmpty);
    else {
      const anyEmpty = ANGLES.findIndex((_, i) => i !== idx && slots[i] === null);
      if (anyEmpty !== -1) setActiveIdx(anyEmpty);
    }
  };

  const capture = async () => {
    setError('');
    try {
      const blob = await camera.capture();
      await saveIntoSlot(activeIdx, blob);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const resetShots = () => {
    slots.forEach((s) => s && URL.revokeObjectURL(s.url));
    setSlots(ANGLES.map(() => null));
    setActiveIdx(0);
    setRejectedBySlot({});
    setResult(null);
    setError('');
  };

  const submit = async () => {
    const submittedEntries = slots
      .map((shot, slotIdx) => (shot ? { shot, slotIdx } : null))
      .filter((x): x is { shot: AngleShot; slotIdx: number } => x !== null);
    if (submittedEntries.length < MIN_SHOTS) return;
    setBusy(true);
    setError('');
    setRejectedBySlot({});
    const blobs = submittedEntries.map((e) => e.shot.blob);
    const chosenBranch = branchId || undefined;
    const canEnrolSelfById = user.systemRole || user.permissions.includes('ATTENDANCE.ENROL');
    try {
      let res: Enrolment;
      try {
        res = await attendanceApi.enrolSelf(blobs, chosenBranch);
      } catch (e) {
        if (canEnrolSelfById && e instanceof AppError && (e.status === 403 || e.status === 404 || e.status === 405)) {
          // Older live server (1.5-0a5b36e) routes /enrol/me to /enrol/{userId}; managers/HR/admin can enrol themselves directly.
          res = await attendanceApi.enrolFace(user.userId, blobs, chosenBranch);
        } else {
          throw e;
        }
      }
      setResult(res);
      if (res.rejectedPhotos?.length) {
        const mapped: Record<number, string> = {};
        for (const r of res.rejectedPhotos) {
          const entry = submittedEntries[r.index];
          if (entry) mapped[entry.slotIdx] = r.reason;
        }
        setRejectedBySlot(mapped);
        const firstBadSlot = Number(Object.keys(mapped)[0]);
        if (!Number.isNaN(firstBadSlot)) setActiveIdx(firstBadSlot);
      }
      if (res.testMatch && !res.testMatch.passed) {
        setError('Your angle shots did not match each other consistently. Retake the flagged/blurry angle in even light.');
        return;
      }
      window.setTimeout(onDone, 900);
    } catch (e) {
      if (e instanceof AppError && (e.errorCode === 'OWN_RECORD' || e.errorCode === 'ALREADY_ENROLLED')) {
        // Face is already enrolled on the server; replacing it requires another manager/HR/admin.
        setError('');
        setResult({
          userId: user.userId,
          userName: user.fullName,
          photoCount: submittedEntries.length,
          enrolled: true,
        });
        window.setTimeout(onDone, 900);
      } else if (e instanceof AppError && (e.status === 404 || e.status === 405 || e.errorCode === 'ACCESS_DENIED' || e.errorCode === 'USER_NOT_FOUND')) {
        setError('Self face authentication for regular staff needs backend update 1.6-c7d5cee on api.vinitmobile.com. Until it is deployed, ask your manager, HR, or Admin to enrol your face under Company → Users.');
      } else {
        setError(errorText(e));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login" style={onCancel ? { position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(15,23,42,0.55)', padding: 16, display: 'grid', placeItems: 'center' } : undefined}>
      <div className="dialog" style={{ width: 'min(520px, 100%)' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <Logo height={36} />
          {onCancel ? <button type="button" onClick={onCancel}>Close</button> : <button type="button" onClick={auth.signOut}>Sign out</button>}
        </div>
        <div>
          <h2 style={{ margin: '0 0 2px' }}>Multi-angle face verification</h2>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            Welcome, <b>{user.fullName}</b>. Capture <b>Front, Left &amp; Right</b> angles inside the oval (plus 2 optional for higher accuracy). All daily punches match against this encrypted SFace profile.
          </p>
        </div>
        {user.branches.length > 1 && (
          <label>
            <span>Branch</span>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              {user.branches.map((b) => <option key={b.id} value={b.id}>{b.branchName}</option>)}
            </select>
          </label>
        )}

        <div className="angle-grid">
          {ANGLES.map((angle, i) => {
            const shot = slots[i];
            const badReason = rejectedBySlot[i];
            const cls = [
              'angle-slot',
              i === activeIdx ? 'active' : '',
              badReason ? 'bad' : shot ? (shot.quality.ok ? 'done' : 'warn') : '',
            ].filter(Boolean).join(' ');
            return (
              <button
                key={angle.key}
                type="button"
                className={cls}
                disabled={busy}
                onClick={() => setActiveIdx(i)}
                title={badReason ?? (shot ? shot.quality.message : angle.prompt)}
              >
                {shot ? (
                  <img src={shot.url} alt={angle.short} className="angle-thumb" />
                ) : (
                  <span className="angle-thumb">{i + 1}</span>
                )}
                <span>{angle.short}{angle.required ? '*' : ''}</span>
                {badReason ? (
                  <span className="angle-badge bad">!</span>
                ) : shot ? (
                  <span className={`angle-badge ${shot.quality.ok ? '' : 'warn'}`}>{shot.quality.ok ? '✓' : '!'}</span>
                ) : null}
              </button>
            );
          })}
        </div>

        {camera.view}

        <div className="row">
          <button type="button" disabled={!camera.ready || busy} onClick={() => void capture()}>
            {slots[activeIdx] ? `Retake ${activeAngle.short}` : `Capture ${activeAngle.short}`}
          </button>
          <label style={{ display: 'inline-flex', alignItems: 'center', margin: 0, cursor: busy ? 'default' : 'pointer' }}>
            <input
              type="file"
              accept="image/*"
              capture="user"
              disabled={busy}
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setError('');
                  void fileToJpeg(f)
                    .then((blob) => saveIntoSlot(activeIdx, blob))
                    .catch((err) => setError(errorText(err)));
                }
                e.target.value = '';
              }}
            />
            <span style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '7px 12px', background: 'var(--card)' }}>
              Open phone camera
            </span>
          </label>
          {capturedCount > 0 && (
            <button type="button" disabled={busy} onClick={resetShots}>Retake all</button>
          )}
        </div>

        {slots[activeIdx] && !slots[activeIdx]!.quality.ok && (
          <p className="chip warn" style={{ margin: 0 }}>
            {activeAngle.short}: {slots[activeIdx]!.quality.message} — retake recommended.
          </p>
        )}
        {hasQualityWarn && requiredReady && (
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            Tip: Tap any amber thumbnail above to retake it for the best match rate.
          </p>
        )}
        {Object.entries(rejectedBySlot).map(([slotIdx, reason]) => (
          <p key={slotIdx} className="error" style={{ margin: 0 }}>
            <b>{ANGLES[Number(slotIdx)].short}:</b> {reason}
          </p>
        ))}
        {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
        {result && (!result.testMatch || result.testMatch.passed) && (
          <p className="chip good" style={{ margin: 0 }}>
            Face verified &amp; saved ({result.photoCount} angles)!
            {result.testMatch ? ` Self-match ${(result.testMatch.score * 100).toFixed(0)}%.` : ''} Opening your dashboard…
          </p>
        )}
        <button
          type="button"
          className="primary"
          disabled={!requiredReady || busy}
          onClick={() => void submit()}
        >
          {busy ? 'Verifying & saving angles…' : `Verify & save my face (${capturedCount}/${ANGLES.length})`}
        </button>
      </div>
    </div>
  );
}
