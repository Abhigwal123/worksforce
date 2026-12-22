import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { hrApi } from '@/api/endpoints/hr';
import { useCan } from '@/auth/store';
import { PERMISSIONS as P } from '@/constants/permissions';
import type { Branch, BranchInput, Department, DepartmentInput, PermissionDef, Role } from '@/types/hr';
import { fmt, FormDialog, Load, Page, Pager, Table, useAction } from '@/ui';
import { Act, active, opts, simple, status, Tabs, useBranches, useDepartments } from './common';
import { UploadButton } from './upload';

export function Roles() {
  const can = useCan();
  const roles = useQuery({ queryKey: ['co', 'roles'], queryFn: hrApi.roles });
  const [editing, setEditing] = useState<Role | 'new' | null>(null);

  if (editing) return <RoleEditor role={editing === 'new' ? undefined : editing} roles={roles.data ?? []} onClose={() => setEditing(null)} />;
  return (
    <Page title="Roles" actions={can(P.ROLE_CREATE) && <button className="primary" onClick={() => setEditing('new')}>Add role</button>}>
      <Load q={roles}>
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              { head: 'Role', cell: (r) => <button className="link" onClick={() => setEditing(r)}>{r.roleName}{r.system ? ' (built-in)' : ''}</button> },
              { head: 'Reports to', cell: (r) => r.parentRoleName ?? 'Top level' },
              { head: 'Users', cell: (r) => r.userCount },
              { head: 'Permissions', cell: (r) => r.permissionCount || 'No access' },
              { head: 'Status', cell: status },
              {
                head: '',
                cell: (r) => can(P.ROLE_UPDATE) && r.canEdit && (
                  <div className="row">
                    <Act label={active(r) ? 'Disable' : 'Enable'} run={() => hrApi.setRoleEnabled(r.id, !active(r))} />
                    <Act label="Delete" danger disabled={!r.canDelete} ask={`Delete role ${r.roleName}?`} run={() => hrApi.deleteRole(r.id)} />
                  </div>
                ),
              },
            ]}
          />
        )}
      </Load>
    </Page>
  );
}

function RoleEditor({ role, roles, onClose }: { role?: Role; roles: Role[]; onClose: () => void }) {
  const can = useCan();
  const catalogue = useQuery({ queryKey: ['co', 'permissions'], queryFn: hrApi.permissionCatalogue });
  const [name, setName] = useState(role?.roleName ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [parent, setParent] = useState(role?.parentRoleId ?? '');
  const [granted, setGranted] = useState(() => new Set(role?.permissions));
  const readOnly = !!role && (role.system || !role.canEdit || !can(P.ROLE_UPDATE));
  const locked = readOnly || !can(P.ROLE_ASSIGN_PERMISSIONS);
  const save = useAction(() => {
    const body = { roleName: name.trim(), description: description.trim() || undefined, parentRoleId: parent || null, permissions: [...granted] };
    return role ? hrApi.updateRole(role.id, body) : hrApi.createRole(body);
  }, onClose);

  // A role cannot report to itself or to anything below it.
  const below = (r: Role) => {
    let x: Role | undefined = r;
    for (let i = 0; x && i <= roles.length; i++) {
      if (x.id === role?.id) return true;
      const up: string | null = x.parentRoleId;
      x = roles.find((y) => y.id === up);
    }
    return false;
  };
  const set = (codes: string[], on: boolean) => setGranted((g) => {
    const next = new Set(g);
    codes.forEach((c) => (on ? next.add(c) : next.delete(c)));
    return next;
  });
  const box = (p: PermissionDef) => (
    <label key={p.code} title={p.description} style={{ display: 'block' }}>
      <input type="checkbox" disabled={locked} checked={granted.has(p.code)} onChange={(e) => set([p.code], e.target.checked)} /> {p.label}
    </label>
  );

  return (
    <Page
      title={role ? role.roleName : 'Add role'}
      actions={
        <>
          <button onClick={onClose}>Back</button>
          {!readOnly && <button className="primary" disabled={!name.trim() || save.isPending} onClick={() => save.mutate()}>Save</button>}
        </>
      }
    >
      <div className="row" style={{ marginBottom: 12 }}>
        <input placeholder="Role name" disabled={readOnly} value={name} onChange={(e) => setName(e.target.value)} />
        <input placeholder="Description" disabled={readOnly} value={description} onChange={(e) => setDescription(e.target.value)} />
        <label>Reports to{' '}
          <select disabled={readOnly} value={parent} onChange={(e) => setParent(e.target.value)}>
            <option value="">Top level</option>
            {opts(roles.filter((r) => !role || !below(r)), (r) => r.id, (r) => r.roleName).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      </div>
      {readOnly && <p className="muted">This role is read-only for you.</p>}
      {!readOnly && locked && <p className="muted">You may not change permissions.</p>}
      <Load q={catalogue}>
        {(modules) => (
          <div className="cards">
            {modules.map((m) => {
              const codes = m.permissions.map((p) => p.code);
              const n = codes.filter((c) => granted.has(c)).length;
              const fields = m.permissions.filter((p) => p.action === 'FIELD');
              return (
                <div className="card" key={m.module} title={m.description}>
                  <label>
                    <input
                      type="checkbox"
                      disabled={locked}
                      checked={n > 0 && n === codes.length}
                      ref={(el) => { if (el) el.indeterminate = n > 0 && n < codes.length; }}
                      onChange={(e) => set(codes, e.target.checked)}
                    />{' '}
                    <strong>{m.label}</strong>
                  </label>
                  {m.permissions.filter((p) => p.action !== 'FIELD').map(box)}
                  {fields.length > 0 && <><h3>Visible fields</h3>{fields.map(box)}</>}
                </div>
              );
            })}
          </div>
        )}
      </Load>
    </Page>
  );
}

export function Branches() {
  const can = useCan();
  const branches = useBranches();
  const [term, setTerm] = useState('');
  const [show, setShow] = useState<'ACTI' | 'INAC'>('ACTI');
  const [editing, setEditing] = useState<Branch | 'new' | null>(null);
  const b = editing === 'new' ? null : editing;
  const q = term.trim().toLowerCase();

  return (
    <Page
      title="Branches"
      actions={can(P.BRANCH_CREATE) && <><UploadButton target="BRANCH" label="Import branches" /><button className="primary" onClick={() => setEditing('new')}>Add branch</button></>}
    >
      <Tabs value={show} onChange={setShow} tabs={[['ACTI', 'Active'], ['INAC', 'Inactive']]} />
      <p><input placeholder="Search" value={term} onChange={(e) => setTerm(e.target.value)} /></p>
      <Load q={branches}>
        {(rows) => (
          <Table
            rows={rows.filter((r) => active(r) === (show === 'ACTI') && `${r.branchName} ${r.branchCode} ${r.city ?? ''}`.toLowerCase().includes(q))}
            empty="No branches found."
            columns={[
              { head: 'Code', cell: (r) => r.branchCode },
              { head: 'Name', cell: (r) => r.branchName },
              { head: 'Type', cell: (r) => (r.branchType === 'FRANCHISE' ? 'Franchise' : 'Own store') },
              { head: 'City', cell: (r) => fmt(r.city) },
              { head: 'Contact', cell: (r) => fmt([r.contactPerson, r.phone].filter(Boolean).join(' · ')) },
              {
                head: 'Map location',
                cell: (r) => (r.latitude != null && r.longitude != null ? `${Number(r.latitude).toFixed(5)}, ${Number(r.longitude).toFixed(5)}` : 'Not set'),
              },
              {
                head: '',
                cell: (r) => can(P.BRANCH_UPDATE) && (
                  <div className="row">
                    <button onClick={() => setEditing(r)}>Edit</button>
                    <Act
                      label="Set GPS here"
                      run={async () => {
                        if (!('geolocation' in navigator)) throw new Error('Location is not supported in this browser.');
                        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
                          navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }),
                        );
                        const lat = Number(pos.coords.latitude.toFixed(6));
                        const lng = Number(pos.coords.longitude.toFixed(6));
                        const ok = window.confirm(`Save ${r.branchName} (${r.branchCode}) GPS to ${lat}, ${lng} (±${Math.round(pos.coords.accuracy)}m)?`);
                        if (!ok) return;
                        await hrApi.updateBranch(r.id, {
                          branchCode: r.branchCode,
                          branchName: r.branchName,
                          branchType: r.branchType,
                          location: r.location ?? undefined,
                          city: r.city ?? undefined,
                          state: r.state ?? undefined,
                          pincode: r.pincode ?? undefined,
                          contactPerson: r.contactPerson ?? undefined,
                          phone: r.phone ?? undefined,
                          latitude: lat,
                          longitude: lng,
                        });
                      }}
                    />
                    <Act
                      label={active(r) ? 'Disable' : 'Enable'}
                      danger={active(r)}
                      ask={active(r) ? `Turn off ${r.branchName}? Its staff and kiosk can no longer punch there.` : undefined}
                      run={() => hrApi.setBranchEnabled(r.id, !active(r))}
                    />
                  </div>
                ),
              },
            ]}
          />
        )}
      </Load>
      {editing && (
        <FormDialog
          title={b ? 'Edit branch' : 'Add branch'}
          fields={[
            { name: 'branchCode', label: 'Code', required: true },
            { name: 'branchName', label: 'Name', required: true },
            { name: 'branchType', label: 'Type', type: 'select', options: simple('OWN_STORE', 'FRANCHISE'), required: true },
            { name: 'location', label: 'Address' },
            { name: 'city', label: 'City' },
            { name: 'state', label: 'State' },
            { name: 'pincode', label: 'Pincode' },
            { name: 'contactPerson', label: 'Contact person' },
            { name: 'phone', label: 'Phone' },
            { name: 'latitude', label: 'Latitude', type: 'number' },
            { name: 'longitude', label: 'Longitude', type: 'number' },
          ]}
          initial={b ?? { branchType: 'OWN_STORE' }}
          onSubmit={(v) => (b ? hrApi.updateBranch(b.id, v as BranchInput) : hrApi.createBranch(v as BranchInput))}
          onClose={() => setEditing(null)}
        />
      )}
    </Page>
  );
}

export function Departments() {
  const can = useCan();
  const departments = useDepartments();
  const [editing, setEditing] = useState<Department | 'new' | null>(null);
  const d = editing === 'new' ? null : editing;
  return (
    <Page
      title="Departments"
      actions={can(P.DEPARTMENT_CREATE) && <><UploadButton target="DEPARTMENT" label="Import departments" /><button className="primary" onClick={() => setEditing('new')}>Add department</button></>}
    >
      <Load q={departments}>
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              { head: 'Code', cell: (r) => r.departmentCode },
              { head: 'Name', cell: (r) => r.departmentName },
              { head: 'Description', cell: (r) => fmt(r.description) },
              { head: 'Employees', cell: (r) => fmt(r.employeeCount) },
              { head: 'Status', cell: status },
              {
                head: '',
                cell: (r) => can(P.DEPARTMENT_UPDATE) && (
                  <div className="row">
                    <button onClick={() => setEditing(r)}>Edit</button>
                    <Act label={active(r) ? 'Disable' : 'Enable'} run={() => hrApi.setDepartmentEnabled(r.id, !active(r))} />
                  </div>
                ),
              },
            ]}
          />
        )}
      </Load>
      {editing && (
        <FormDialog
          title={d ? 'Edit department' : 'Add department'}
          fields={[{ name: 'departmentCode', label: 'Code', required: true }, { name: 'departmentName', label: 'Name', required: true }, { name: 'description', label: 'Description', type: 'textarea' }]}
          initial={d ?? {}}
          onSubmit={(v) => (d ? hrApi.updateDepartment(d.id, v as DepartmentInput) : hrApi.createDepartment(v as DepartmentInput))}
          onClose={() => setEditing(null)}
        />
      )}
    </Page>
  );
}

const DEVICE_STATE: Record<string, string> = { PEND: 'Waiting', APPR: 'Allowed', REVO: 'Not allowed' };

export function Devices() {
  const can = useCan();
  const [state, setState] = useState<'PEND' | 'APPR' | 'REVO' | 'ALL'>('PEND');
  const [page, setPage] = useState(0);
  const devices = useQuery({ queryKey: ['co', 'devices', state, page], queryFn: () => hrApi.devices(state === 'ALL' ? undefined : state, page, 25) });
  const pending = useQuery({ queryKey: ['co', 'devices', 'pending'], queryFn: hrApi.pendingDeviceCount });
  return (
    <Page title="Devices">
      <Tabs value={state} onChange={(v) => (setState(v), setPage(0))} tabs={[['PEND', `Waiting${pending.data ? ` (${pending.data})` : ''}`], ['APPR', 'Allowed'], ['REVO', 'Not allowed'], ['ALL', 'All']]} />
      <Load q={devices}>
        {(d) => (
          <>
            <Table paginate={false}
              rows={d.content}
              empty="No devices."
              columns={[
                { head: 'User', cell: (r) => fmt(r.userName) },
                { head: 'Role', cell: (r) => fmt(r.userRole) },
                { head: 'Device', cell: (r) => fmt([r.deviceLabel, r.platform].filter(Boolean).join(' · ')) },
                { head: 'Last seen', cell: (r) => fmt(r.lastSeenAt) },
                { head: 'IP', cell: (r) => fmt(r.lastIp) },
                { head: 'State', cell: (r) => DEVICE_STATE[r.approvalStatus] ?? r.approvalStatus },
                {
                  head: '',
                  cell: (r) => can(P.DEVICE_UPDATE) && (
                    <div className="row">
                      {r.approvalStatus === 'APPR'
                        ? <Act label="Revoke" danger ask={`Stop allowing this device of ${r.userName}?`} run={() => hrApi.revokeDevice(r.id)} />
                        : <Act label="Approve" run={() => hrApi.approveDevice(r.id)} />}
                      <Act label="Reset all" danger ask={`Forget ALL devices of ${r.userName}?`} run={() => hrApi.resetUserDevices(r.userId)} />
                    </div>
                  ),
                },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
    </Page>
  );
}
