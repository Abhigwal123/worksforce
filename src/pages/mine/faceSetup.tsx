import { useEffect, useState } from 'react';
import { attendanceApi } from '@/api/endpoints/attendance';
import { auth, useSession } from '@/auth/store';
import type { Enrolment } from '@/types/attendance';
import { errorText } from '@/ui';
import { Logo } from '@/ui/brand';
import { fileToJpeg, useCamera } from './shared';

const MIN_SHOTS = 3;
const MAX_SHOTS = 5;

/**
 * First-time self face registration screen.
 * Captures 3-5 selfie photos and uploads them to POST /attendance/enrol/me
 * (stored in S3/Tigris + face embeddings). Once enrolled, every self punch
 * matches against this face.
 */
export function SelfFaceEnrol({ onDone }: { onDone: () => void }) {
  const user = useSession()!;
  const camera = useCamera();
  const [branchId, setBranchId] = useState(
    () => (user.branches.length === 1 ? user.branches[0].id : user.branches.find((b) => b.id === auth.workingBranch())?.id ?? user.branches[0]?.id ?? ''),
  );
  const [shots, setShots] = useState<{ blob: Blob; url: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rejected, setRejected] = useState<{ index: number; code: string; reason: string }[]>([]);
  const [result, setResult] = useState<Enrolment | null>(null);

  useEffect(() => () => shots.forEach((s) => URL.revokeObjectURL(s.url)), [shots]);

  const capture = async () => {
    setError('');
    try {
      const blob = await camera.capture();
      const url = URL.createObjectURL(blob);
      setShots((old) => [...old, { blob, url }]);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const resetShots = () => {
    shots.forEach((s) => URL.revokeObjectURL(s.url));
    setShots([]);
    setRejected([]);
    setResult(null);
    setError('');
  };

  const submit = async () => {
    if (shots.length < MIN_SHOTS) return;
    setBusy(true);
    setError('');
    setRejected([]);
    try {
      const res = await attendanceApi.enrolSelf(shots.map((s) => s.blob), branchId || undefined);
      setResult(res);
      if (res.rejectedPhotos?.length) setRejected(res.rejectedPhotos);
      if (res.testMatch && !res.testMatch.passed) {
        setError('Your photos did not match each other consistently. Please retake in better light.');
        return;
      }
      window.setTimeout(onDone, 900);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="dialog" style={{ width: 'min(480px, 100%)' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <Logo height={38} />
          <button type="button" onClick={auth.signOut}>Sign out</button>
        </div>
        <h2>Set up face verification</h2>
        <p className="muted" style={{ margin: 0 }}>
          Welcome, <b>{user.fullName}</b>. Before your first punch, capture <b>{MIN_SHOTS} clear photos</b> of your face in good light. They are stored securely in the backend so every future punch matches your face.
        </p>
        {user.branches.length > 1 && (
          <label>
            <span>Branch</span>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              {user.branches.map((b) => <option key={b.id} value={b.id}>{b.branchName}</option>)}
            </select>
          </label>
        )}
        {camera.view}
        <div className="row">
          <button type="button" disabled={!camera.ready || busy || shots.length >= MAX_SHOTS} onClick={() => void capture()}>
            Capture photo ({shots.length}/{MIN_SHOTS})
          </button>
          <label style={{ display: 'inline-flex', alignItems: 'center', margin: 0, cursor: busy || shots.length >= MAX_SHOTS ? 'default' : 'pointer' }}>
            <input
              type="file"
              accept="image/*"
              capture="user"
              disabled={busy || shots.length >= MAX_SHOTS}
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  setError('');
                  void fileToJpeg(f)
                    .then((blob) => setShots((old) => [...old, { blob, url: URL.createObjectURL(blob) }]))
                    .catch((err) => setError(errorText(err)));
                }
                e.target.value = '';
              }}
            />
            <span style={{ border: '1px solid var(--line)', borderRadius: 6, padding: '6px 12px', background: 'var(--card)' }}>
              Open phone camera
            </span>
          </label>
          {shots.length > 0 && (
            <button type="button" disabled={busy} onClick={resetShots}>Retake all</button>
          )}
        </div>
        {shots.length > 0 && (
          <div className="row" style={{ gap: 8 }}>
            {shots.map((s, i) => (
              <img
                key={s.url}
                src={s.url}
                alt={`Shot ${i + 1}`}
                width={64}
                height={64}
                style={{ objectFit: 'cover', borderRadius: 8, border: '2px solid var(--line)' }}
              />
            ))}
          </div>
        )}
        {rejected.map((r) => (
          <p key={r.index} className="error" style={{ margin: 0 }}>Photo {r.index + 1}: {r.reason}</p>
        ))}
        {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
        {result && (!result.testMatch || result.testMatch.passed) && (
          <p className="chip good" style={{ margin: 0 }}>Face saved! Opening your dashboard…</p>
        )}
        <button
          type="button"
          className="primary"
          disabled={shots.length < MIN_SHOTS || busy}
          onClick={() => void submit()}
        >
          {busy ? 'Saving to server…' : 'Save & verify my face'}
        </button>
      </div>
    </div>
  );
}
