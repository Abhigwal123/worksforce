import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { attendanceApi } from '@/api/endpoints/attendance';
import { hrApi } from '@/api/endpoints/hr';
import { useCan } from '@/auth/store';
import { MIN_PASSWORD } from '@/constants/password';
import { PERMISSIONS as P } from '@/constants/permissions';
import type { Enrolment } from '@/types/attendance';
import type { UserAccount } from '@/types/hr';
import { fmt, FormDialog, Load, Page, Pager, Table, useAction, type Values } from '@/ui';
import { Act, Modal, opts, useBranches, useEmployees } from './common';
import { UploadButton } from './upload';

type Dlg = { kind: 'new' } | { kind: 'edit' | 'role' | 'password' | 'block' | 'face'; user: UserAccount } | null;

const checkPassword = (p: string) => {
  if (p.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters.`);
};

export function Users() {
  const can = useCan();
  const create = can(P.USER_CREATE);
  const update = can(P.USER_UPDATE);
  const [term, setTerm] = useState('');
  const [roleId, setRoleId] = useState('');
  const [page, setPage] = useState(0);
  const [dlg, setDlg] = useState<Dlg>(null);
  const users = useQuery({
    queryKey: ['co', 'users', term, roleId, page],
    queryFn: () => hrApi.searchUsers({ term: term || undefined, roleId: roleId || undefined, page, size: 25 }),
  });
  // HR may lack ROLE.VIEW: they are offered only the roles they may give.
  const all = useQuery({ queryKey: ['co', 'roles'], queryFn: hrApi.roles, enabled: can(P.ROLE_VIEW) });
  const givable = useQuery({ queryKey: ['co', 'roles', 'assignable'], queryFn: hrApi.assignableRoles, enabled: create });
  const roles = opts<{ id: string; roleName: string }>(givable.data ?? all.data, (r) => r.id, (r) => r.roleName);
  const filterRoles = all.data ? opts(all.data, (r) => r.id, (r) => r.roleName) : roles;

  return (
    <Page
      title="Users"
      actions={
        <>
          {create && <UploadButton target="USER" label="Import users" />}
          {update && <UploadButton target="USER_BRANCH" label="Assign branches (file)" />}
          {create && <button className="primary" onClick={() => setDlg({ kind: 'new' })}>Add user</button>}
        </>
      }
    >
      <div className="row" style={{ marginBottom: 12 }}>
        <input placeholder="Search name or mobile" value={term} onChange={(e) => (setTerm(e.target.value), setPage(0))} />
        <select aria-label="Role" value={roleId} onChange={(e) => (setRoleId(e.target.value), setPage(0))}>
          <option value="">All roles</option>
          {filterRoles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </div>
      <Load q={users}>
        {(d) => (
          <>
            <Table paginate={false}
              rows={d.content}
              empty="No users found."
              columns={[
                { head: 'Name', cell: (u) => u.fullName },
                { head: 'Mobile', cell: (u) => u.mobile },
                { head: 'Role', cell: (u) => u.roleName },
                { head: 'Branches', cell: (u) => fmt(u.branches.map((b) => b.branchName).join(', ')) },
                { head: 'Last login', cell: (u) => fmt(u.lastLoginAt) },
                { head: 'Devices', cell: (u) => `${u.approvedDeviceCount ?? 0} / ${u.maxDevices ?? '—'}` },
                { head: 'State', cell: (u) => (u.blocked ? <span className="error">Blocked{u.blockedReason ? `: ${u.blockedReason}` : ''}</span> : u.systemRole ? 'Built-in' : 'Active') },
                {
                  head: '',
                  cell: (u) => (
                    <div className="row">
                      {update && <button onClick={() => setDlg({ kind: 'edit', user: u })}>Edit</button>}
                      {!u.systemRole && (
                        <>
                          {update && roles.length > 0 && <button onClick={() => setDlg({ kind: 'role', user: u })}>Change role</button>}
                          {update && <button onClick={() => setDlg({ kind: 'password', user: u })}>Reset password</button>}
                          {update && (u.blocked
                            ? <Act label="Unblock" run={() => hrApi.unblockUser(u.id)} />
                            : <button className="danger" onClick={() => setDlg({ kind: 'block', user: u })}>Block</button>)}
                          {update && <Act label="Log out everywhere" danger ask={`Sign ${u.fullName} out of every device?`} run={() => hrApi.remoteLogoutUser(u.id)} />}
                          {can(P.ATTENDANCE_ENROL) && (
                            <>
                              <button onClick={() => (u.roleName === 'Kiosk' ? window.alert('A shop login cannot have a face enrolled.') : setDlg({ kind: 'face', user: u }))}>Enrol face</button>
                              <Act label="Remove face" danger ask={`Remove ${u.fullName}'s enrolled face and photos?`} run={() => attendanceApi.removeEnrolment(u.id)} />
                            </>
                          )}
                          {can(P.DEVICE_UPDATE) && <Act label="Clear devices" danger ask={`Forget all of ${u.fullName}'s devices?`} run={() => hrApi.resetUserDevices(u.id)} />}
                        </>
                      )}
                    </div>
                  ),
                },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>

      {(dlg?.kind === 'new' || dlg?.kind === 'edit') && <UserForm user={dlg.kind === 'edit' ? dlg.user : undefined} roles={roles} onClose={() => setDlg(null)} />}
      {dlg?.kind === 'role' && (
        <FormDialog
          title={`Role of ${dlg.user.fullName} (signs them out)`}
          fields={[{ name: 'roleId', label: 'Role', type: 'select', options: roles, required: true }]}
          initial={{ roleId: dlg.user.roleId }}
          onSubmit={(v) => hrApi.changeUserRole(dlg.user.id, v.roleId)}
          onClose={() => setDlg(null)}
        />
      )}
      {dlg?.kind === 'password' && (
        <FormDialog
          title={`Reset password: ${dlg.user.fullName}`}
          submitLabel="Reset"
          fields={[{ name: 'password', label: 'New password', type: 'password', required: true }, { name: 'force', label: 'Must change at next login', type: 'checkbox' }]}
          initial={{ force: true }}
          onSubmit={async (v) => {
            checkPassword(v.password);
            await hrApi.resetUserPassword(dlg.user.id, v.password, v.force);
          }}
          onClose={() => setDlg(null)}
        />
      )}
      {dlg?.kind === 'block' && (
        <FormDialog
          title={`Block ${dlg.user.fullName}`}
          submitLabel="Block"
          fields={[{ name: 'reason', label: 'Reason' }]}
          onSubmit={(v) => hrApi.blockUser(dlg.user.id, v.reason)}
          onClose={() => setDlg(null)}
        />
      )}
      {dlg?.kind === 'face' && <Enrol user={dlg.user} onClose={() => setDlg(null)} />}
    </Page>
  );
}

function UserForm({ user, roles, onClose }: { user?: UserAccount; roles: { value: string; label: string }[]; onClose: () => void }) {
  const can = useCan();
  const branches = useBranches();
  const employees = useEmployees(can(P.EMPLOYEE_VIEW));
  const branchOptions = opts(branches.data?.filter((b) => b.status === 'ACTI' || user?.branches.some((u) => u.id === b.id)), (b) => b.id, (b) => b.branchName);
  // The role somebody already has stays on show, even when the editor may not give it.
  const roleOptions = user && !roles.some((r) => r.value === user.roleId) ? [...roles, { value: user.roleId, label: user.roleName }] : roles;
  const employeeOptions = employees.data && user?.employeeId && !employees.data.some((e) => e.value === user.employeeId)
    ? [...employees.data, { value: user.employeeId, label: 'Current record' }]
    : employees.data;
  const ids = user?.branches.map((b) => b.id) ?? [];

  const save = async (v: Values) => {
    if (!/^\d{10,15}$/.test(v.mobile)) throw new Error('Mobile must be 10 to 15 digits.');
    // Index 0 is the primary branch; keep the existing order for the rest.
    const rest: string[] = v.branchIds.filter((id: string) => id !== v.primary);
    const body = {
      fullName: v.fullName,
      mobile: v.mobile,
      roleId: v.roleId,
      employeeId: employeeOptions ? v.employeeId : (user?.employeeId ?? undefined),
      branchIds: [v.primary, ...ids.filter((id) => rest.includes(id)), ...rest.filter((id) => !ids.includes(id))],
      maxDevices: v.maxDevices,
    };
    if (!user) {
      checkPassword(v.password);
      await hrApi.createUser({ ...body, password: v.password });
      return;
    }
    // Profile first with the old role; a role change is its own call (it ends live sessions).
    await hrApi.updateUser(user.id, { ...body, roleId: user.roleId });
    if (v.roleId !== user.roleId) await hrApi.changeUserRole(user.id, v.roleId);
  };

  return (
    <FormDialog
      title={user ? `Edit ${user.fullName}` : 'Add user'}
      fields={[
        { name: 'fullName', label: 'Name', required: true },
        { name: 'mobile', label: 'Mobile', required: true },
        ...(user ? [] : [{ name: 'password', label: 'Temporary password', type: 'password' as const, required: true }]),
        { name: 'roleId', label: 'Role', type: 'select', options: roleOptions, required: true },
        ...(employeeOptions ? [{ name: 'employeeId', label: 'Employee record', type: 'select' as const, options: employeeOptions }] : []),
        { name: 'primary', label: 'Primary branch', type: 'select', options: branchOptions, required: true },
        { name: 'branchIds', label: 'All branches (Ctrl+click for more)', type: 'multiselect', options: branchOptions },
        { name: 'maxDevices', label: 'Devices allowed', type: 'number', required: true },
      ]}
      initial={user
        ? { fullName: user.fullName, mobile: user.mobile, roleId: user.roleId, employeeId: user.employeeId ?? '', primary: ids[0], branchIds: ids, maxDevices: user.maxDevices ?? 1 }
        : { maxDevices: 1 }}
      onSubmit={save}
      onClose={onClose}
    />
  );
}

function Enrol({ user, onClose }: { user: UserAccount; onClose: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [result, setResult] = useState<Enrolment | null>(null);
  const enrol = useAction(() => attendanceApi.enrolFace(user.id, files), setResult);
  return (
    <Modal title={`Enrol face: ${user.fullName}`} onClose={onClose}>
      <p className="muted">Choose clear photos of this person, ideally taken on the kiosk tablet. Re-enrolling replaces the old ones.</p>
      <input type="file" accept="image/jpeg,image/png" multiple onChange={(e) => (setFiles([...(e.target.files ?? [])]), setResult(null))} />
      <div className="row"><button className="primary" disabled={!files.length || enrol.isPending} onClick={() => enrol.mutate()}>{enrol.isPending ? 'Uploading…' : 'Enrol'}</button></div>
      {result && (
        <>
          <p>Enrolled.{result.matchableBranchNames && ` Can punch at: ${result.matchableBranchNames.join(', ') || 'no branch'}.`}</p>
          {result.testMatch && <p className={result.testMatch.passed ? undefined : 'error'}>Test match {result.testMatch.passed ? 'passed' : 'failed'} ({result.testMatch.score.toFixed(2)} / {result.testMatch.threshold.toFixed(2)})</p>}
          {(result.rejectedPhotos ?? []).map((r) => <p key={r.index} className="error">Photo {r.index + 1}: {r.reason}</p>)}
        </>
      )}
    </Modal>
  );
}
