import { useEffect, useState, type FormEvent } from 'react';
import { authApi } from '@/api/endpoints/auth';
import { auth } from '@/auth/store';
import { errorText } from '@/ui';
import { AppError } from '@/types/api';

const device = () => ({ deviceLabel: navigator.userAgent.slice(0, 60), platform: 'WEB' });

type Mode = 'password' | 'code' | 'forgot';

// Three ways in: password, or an SMS code (which also sets a new password in "forgot" mode).
export function Login() {
  const [mode, setMode] = useState<Mode>('password');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [wait, setWait] = useState(0);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  function go(next: Mode) {
    setMode(next);
    setSent(false);
    setCode('');
    setError('');
    setInfo('');
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (err) {
      // A new device waiting for approval gets its id back: keep it for the next try.
      const id = err instanceof AppError ? (err.data as { deviceId?: string } | null)?.deviceId : undefined;
      if (id) localStorage.setItem('vw.device', id);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const sendCode = () =>
    run(async () => {
      const r = await authApi.otpRequest(mobile);
      setSent(true);
      setWait(r?.resendAfterSeconds ?? 30);
      setInfo('If this number has an account, a code has been sent by SMS.');
    });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (mode !== 'password' && !sent) return void sendCode();
    run(async () => {
      const deviceId = auth.deviceId();
      if (mode === 'password') auth.signIn(await authApi.login({ mobile, password, ...(deviceId ? { deviceId } : {}), ...device() }));
      else if (mode === 'code') auth.signIn(await authApi.otpVerify({ phone: mobile, code, ...device() }, deviceId));
      else auth.signIn(await authApi.forgotPassword({ phone: mobile, code, newPassword, ...device() }, deviceId));
    });
  }

  const title = mode === 'password' ? 'Sign in' : mode === 'code' ? 'Sign in with SMS code' : 'Set a new password';
  const button = mode === 'password' ? 'Sign in' : !sent ? 'Send code' : mode === 'code' ? 'Verify and sign in' : 'Set password and sign in';

  return (
    <div className="login">
      <form className="dialog" onSubmit={submit}>
        <h1>Vinit Workforce</h1>
        <h2>{title}</h2>
        <label>
          <span>Mobile number</span>
          <input inputMode="numeric" required pattern="[0-9]{10}" maxLength={10} title="10 digits, without +91" value={mobile} disabled={sent} onChange={(e) => setMobile(e.target.value.trim())} autoComplete="username" />
        </label>
        {mode === 'password' && (
          <label>
            <span>Password</span>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
        )}
        {mode !== 'password' && sent && (
          <label>
            <span>6-digit code from SMS</span>
            <input inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.trim())} autoComplete="one-time-code" autoFocus />
          </label>
        )}
        {mode === 'forgot' && sent && (
          <label>
            <span>New password (8+ characters)</span>
            <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
          </label>
        )}
        {info && <p className="muted">{info}</p>}
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Please wait…' : button}</button>
        {mode !== 'password' && sent && (
          <button type="button" className="link" disabled={busy || wait > 0} onClick={sendCode}>
            {wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
          </button>
        )}
        <p className="muted">
          {mode === 'password' ? (
            <>
              <button type="button" className="link" onClick={() => go('code')}>Sign in with SMS code</button>
              {' · '}
              <button type="button" className="link" onClick={() => go('forgot')}>Forgot password?</button>
            </>
          ) : (
            <button type="button" className="link" onClick={() => go('password')}>Back to password sign-in</button>
          )}
        </p>
      </form>
    </div>
  );
}

export function ChangePassword({ forced, onDone }: { forced?: boolean; onDone?: () => void }) {
  const session = auth.session();
  const askCurrent = session?.currentPasswordRequired !== false;
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await authApi.changePassword(askCurrent ? current : undefined, next);
      window.alert('Password changed. Please sign in again.');
      auth.signOut();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <div className={forced ? 'login' : 'overlay'}>
      <form className="dialog" onSubmit={submit}>
        <h2>{forced ? 'Set a new password to continue' : 'Change password'}</h2>
        {askCurrent && (
          <label>
            <span>Current password</span>
            <input type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          </label>
        )}
        <label>
          <span>New password</span>
          <input type="password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="row end">
          <button type="button" onClick={() => (forced ? auth.signOut() : onDone?.())}>{forced ? 'Sign out' : 'Cancel'}</button>
          <button className="primary">Save</button>
        </div>
      </form>
    </div>
  );
}
