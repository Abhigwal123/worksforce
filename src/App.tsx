import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { attendanceApi } from '@/api/endpoints/attendance';
import { authApi } from '@/api/endpoints/auth';
import { ChangePassword, Login } from '@/auth/Login';
import { auth, useSession } from '@/auth/store';
import { isKioskAccount, isTeamOnly } from '@/constants/permissions';
import { SelfFaceEnrol } from '@/pages/mine/faceSetup';
import { AppError } from '@/types/api';
import { GROUPS, mayOpen, SCREENS } from '@/screens';
import { Avatar, GroupIcon, Logo } from '@/ui/brand';

export function App() {
  const user = useSession();
  const qc = useQueryClient();

  // Nothing cached for one person may show to the next one.
  useEffect(() => {
    if (!user) qc.clear();
  }, [user, qc]);

  // Sign out after the idle time the server sets (0 means never).
  useEffect(() => {
    if (!user || isKioskAccount(user.permissions)) return; // a shop tablet stays signed in
    const seconds = user.inactivityTimeoutSeconds ?? 1800;
    if (seconds <= 0) return;
    const ms = seconds * 1000;
    let timer = window.setTimeout(auth.signOut, ms);
    const reset = () => (window.clearTimeout(timer), (timer = window.setTimeout(auth.signOut, ms)));
    const events = ['pointerdown', 'keydown'];
    events.forEach((e) => window.addEventListener(e, reset));
    return () => (window.clearTimeout(timer), events.forEach((e) => window.removeEventListener(e, reset)));
  }, [user]);

  // No screen is rendered without a signed-in account.
  if (!user) return <Login />;
  if (user.mustChangePassword) return <ChangePassword forced />;
  return (
    <FaceGate>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </FaceGate>
  );
}

/**
 * First-time face setup gate: for ordinary staff accounts with an employee record,
 * checks GET /attendance/enrol/me and captures their face once before opening the app.
 * Fails open on 404/405 so older servers without /enrol/me never lock anyone out.
 */
function FaceGate({ children }: { children: React.ReactNode }) {
  const user = useSession()!;
  const qc = useQueryClient();
  const needsCheck = !user.systemRole && !isKioskAccount(user.permissions) && !isTeamOnly(user.permissions, user.hasEmployeeRecord);
  const q = useQuery({
    queryKey: ['attendance', 'enrol', 'me', user.userId],
    enabled: needsCheck,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      try {
        return await attendanceApi.myEnrolment();
      } catch (e) {
        if (e instanceof AppError && (e.status === 404 || e.status === 405)) return null;
        throw e;
      }
    },
  });

  if (!needsCheck) return <>{children}</>;
  if (q.isPending) {
    return (
      <div className="login">
        <div className="dialog" style={{ textAlign: 'center' }}>
          <Logo height={42} />
          <p className="muted">Checking face verification…</p>
        </div>
      </div>
    );
  }
  if (q.data && q.data.enrolled === false) {
    return (
      <SelfFaceEnrol
        onDone={() => void qc.setQueryData(['attendance', 'enrol', 'me', user.userId], { ...q.data, enrolled: true })}
      />
    );
  }
  return <>{children}</>;
}

function Shell() {
  const user = useSession()!;
  const [menuOpen, setMenuOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const { pathname } = useLocation();
  const open = SCREENS.filter((s) => mayOpen(s, user));
  useEffect(() => setMenuOpen(false), [pathname]);

  const signOut = () => {
    void authApi.logout(auth.refreshToken()).catch(() => undefined);
    auth.signOut();
  };

  return (
    <div className="shell">
      <div className={`backdrop ${menuOpen ? 'open' : ''}`} onClick={() => setMenuOpen(false)} />
      <aside className={menuOpen ? 'open' : ''}>
        <div className="brand-block">
          <Logo height={46} />
          <span className="tag">Attendance &amp; Staff</span>
        </div>
        {GROUPS.map((g) => {
          const items = open.filter((s) => s.group === g);
          return items.length ? (
            <nav key={g}>
              <h3><GroupIcon group={g} />{g}</h3>
              {items.map((s) => <NavLink key={s.path} to={s.path} end>{s.label}</NavLink>)}
            </nav>
          ) : null;
        })}
      </aside>
      <main>
        <div className="top">
          <button className="menu" aria-label="Menu" onClick={() => setMenuOpen((v) => !v)}>☰ Menu</button>
          <div className="who">
            <Avatar name={user.fullName} />
            <span><b>{user.fullName}</b><small>{user.roleName}</small></span>
          </div>
          <div className="row">
            {user.branches.length > 1 && (
              <select aria-label="Working branch" value={auth.workingBranch() ?? ''} onChange={(e) => (auth.setWorkingBranch(e.target.value), location.reload())}>
                <option value="">All branches</option>
                {user.branches.map((b) => <option key={b.id} value={b.id}>{b.branchName}</option>)}
              </select>
            )}
            <button onClick={() => setChanging(true)}>Change password</button>
            <button onClick={signOut}>Sign out</button>
          </div>
        </div>
        <Routes>
          {open.map((s) => <Route key={s.path} path={s.path} element={s.element} />)}
          <Route path="*" element={open[0] ? <Navigate to={open[0].path} replace /> : <p>Your account has no screens yet.</p>} />
        </Routes>
      </main>
      {changing && <ChangePassword onDone={() => setChanging(false)} />}
    </div>
  );
}
