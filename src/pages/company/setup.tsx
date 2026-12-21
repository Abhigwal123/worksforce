import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apxApi, type SyncKind } from '@/api/endpoints/apx';
import { attendanceApi } from '@/api/endpoints/attendance';
import { hrApi } from '@/api/endpoints/hr';
import { MCP_URL, mcpApi } from '@/api/endpoints/mcp';
import { payrollApi } from '@/api/endpoints/payroll';
import { salesApi } from '@/api/endpoints/sales';
import { settingsApi, type AppSettings } from '@/api/endpoints/tickets';
import { useCan, useSession } from '@/auth/store';
import { PERMISSIONS as P } from '@/constants/permissions';
import type { SalaryComponent, SalaryComponentInput } from '@/types/employee';
import type { DocumentType, DocumentTypeInput } from '@/types/hr';
import type { McpKeyView } from '@/types/mcp';
import { fmt, FormDialog, Load, Page, Table, today, useAction, type Field, type Values } from '@/ui';
import { Act, active, DAYS, fromPaise, rupees, simple, status, toPaise, useEmployees } from './common';

export function DocumentTypes() {
  const can = useCan();
  const types = useQuery({ queryKey: ['co', 'document-types'], queryFn: () => hrApi.documentTypes() });
  const [editing, setEditing] = useState<DocumentType | 'new' | null>(null);
  const t = editing === 'new' ? null : editing;
  const may = can(P.EMPLOYEE_DOCUMENTS);
  return (
    <Page title="Document types" actions={may && <button className="primary" onClick={() => setEditing('new')}>Add type</button>}>
      <Load q={types}>
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              { head: 'Code', cell: (r) => r.typeCode },
              { head: 'Name', cell: (r) => r.typeName },
              { head: 'Mandatory', cell: (r) => fmt(r.mandatory) },
              { head: 'Staff may upload', cell: (r) => fmt(r.employeeCanUpload) },
              { head: 'Order', cell: (r) => fmt(r.displayOrder) },
              { head: 'Status', cell: status },
              {
                head: '',
                cell: (r) => may && (
                  <div className="row">
                    <button onClick={() => setEditing(r)}>Edit</button>
                    <Act label={active(r) ? 'Disable' : 'Enable'} run={() => hrApi.setDocumentTypeEnabled(r.id, !active(r))} />
                  </div>
                ),
              },
            ]}
          />
        )}
      </Load>
      {editing && (
        <FormDialog
          title={t ? 'Edit document type' : 'Add document type'}
          fields={[
            { name: 'typeCode', label: 'Code', required: true },
            { name: 'typeName', label: 'Name', required: true },
            { name: 'description', label: 'Description' },
            { name: 'mandatory', label: 'Mandatory', type: 'checkbox' },
            { name: 'employeeCanUpload', label: 'Staff may upload it themselves', type: 'checkbox' },
            { name: 'displayOrder', label: 'Display order', type: 'number' },
          ]}
          initial={t ?? {}}
          onSubmit={(v) => (t ? hrApi.updateDocumentType(t.id, v as DocumentTypeInput) : hrApi.createDocumentType(v as DocumentTypeInput))}
          onClose={() => setEditing(null)}
        />
      )}
    </Page>
  );
}

export function SalaryComponents() {
  const can = useCan();
  const components = useQuery({ queryKey: ['co', 'salary-components'], queryFn: payrollApi.components });
  const [editing, setEditing] = useState<SalaryComponent | 'new' | null>(null);
  const c = editing === 'new' ? null : editing;
  const may = can(P.PAYROLL_CONFIG);
  return (
    <Page title="Salary components" actions={may && <button className="primary" onClick={() => setEditing('new')}>Add component</button>}>
      <Load q={components}>
        {(rows) => (
          <Table
            rows={[...rows].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))}
            columns={[
              { head: 'Code', cell: (r) => r.componentCode },
              { head: 'Name', cell: (r) => r.componentName },
              { head: 'Type', cell: (r) => (r.componentType === 'DEDUCTION' ? 'Deduction' : 'Earning') },
              { head: 'PF base', cell: (r) => fmt(r.pfBase) },
              { head: 'Order', cell: (r) => fmt(r.displayOrder) },
              { head: 'Status', cell: status },
              {
                head: '',
                cell: (r) => may && (
                  <div className="row">
                    <button onClick={() => setEditing(r)}>Edit</button>
                    {active(r)
                      ? <Act label="Disable" ask={`Disable ${r.componentName}?`} run={() => payrollApi.disableComponent(r.id)} />
                      : <Act label="Enable" run={() => payrollApi.enableComponent(r.id)} />}
                  </div>
                ),
              },
            ]}
          />
        )}
      </Load>
      {editing && (
        <FormDialog
          title={c ? 'Edit component' : 'Add component'}
          fields={[
            { name: 'componentCode', label: 'Code', required: true },
            { name: 'componentName', label: 'Name', required: true },
            { name: 'componentType', label: 'Type', type: 'select', options: simple('EARNING', 'DEDUCTION'), required: true },
            { name: 'pfBase', label: 'Counts for PF (earnings only)', type: 'checkbox' },
            { name: 'displayOrder', label: 'Display order', type: 'number' },
          ]}
          initial={c ?? { componentType: 'EARNING' }}
          onSubmit={(v) => {
            const body = { ...v, pfBase: v.componentType === 'EARNING' && v.pfBase } as SalaryComponentInput;
            return c ? payrollApi.updateComponent(c.id, body) : payrollApi.createComponent(body);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </Page>
  );
}

export function SalesMapping() {
  const unmapped = useQuery({ queryKey: ['co', 'sales-unmapped'], queryFn: salesApi.unmapped });
  const mappings = useQuery({ queryKey: ['co', 'sales-mappings'], queryFn: salesApi.mappings });
  const employees = useEmployees(true, true);
  const [target, setTarget] = useState<Values | null>(null);
  return (
    <Page title="Sales mapping" actions={<button className="primary" onClick={() => setTarget({})}>Add mapping</button>}>
      <p className="muted">Which employee each APX salesperson is. The APX code wins over the name; one person may have several.</p>
      <h2>Not mapped</h2>
      <Load q={unmapped}>
        {(rows) => (
          <Table
            rows={rows}
            empty="Everyone is mapped."
            columns={[
              { head: 'APX name', cell: (u) => fmt(u.apxName) },
              { head: 'APX code', cell: (u) => fmt(u.apxCode) },
              { head: 'Invoices', cell: (u) => u.invoices },
              { head: 'Value', cell: (u) => rupees(u.value) },
              { head: '', cell: (u) => <button onClick={() => setTarget({ apxCode: u.apxCode ?? '', apxName: u.apxName ?? '' })}>Map</button> },
            ]}
          />
        )}
      </Load>
      <h2 style={{ marginTop: 16 }}>Mapped</h2>
      <Load q={mappings}>
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              { head: 'APX', cell: (m) => m.apxLabel ?? m.apxKey },
              { head: 'Matched by', cell: (m) => (m.apxKey.startsWith('C:') ? 'Code' : 'Name') },
              { head: 'Employee', cell: (m) => fmt(m.employeeName) },
              { head: 'Source', cell: (m) => (m.source === 'AUTO' ? 'Auto' : 'Manual') },
              { head: '', cell: (m) => <Act label="Remove" danger ask={`Remove the mapping ${m.apxLabel ?? m.apxKey}?`} run={() => salesApi.unmap(m.id)} /> },
            ]}
          />
        )}
      </Load>
      {target && (
        <FormDialog
          title="Map salesperson"
          fields={[{ name: 'apxCode', label: 'APX code' }, { name: 'apxName', label: 'APX name' }, { name: 'employeeId', label: 'Employee', type: 'select', options: employees.data ?? [], required: true }]}
          initial={target}
          onSubmit={async (v) => {
            if (!v.apxCode && !v.apxName) throw new Error('Enter the APX code or name.');
            await salesApi.map({ apxCode: v.apxCode ?? null, apxName: v.apxName ?? null, employeeId: v.employeeId });
          }}
          onClose={() => setTarget(null)}
        />
      )}
    </Page>
  );
}

export function ApxSync() {
  const can = useCan();
  const system = !!useSession()?.systemRole;
  return (
    <Page title="APX sync">
      <p className="muted">Fetch prices, stock and sales from APX now instead of waiting for the scheduled run. Manual runs are spaced at least 5 minutes apart.</p>
      <div className="cards" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))' }}>
        {(system || can('APX.SYNC_PRICE')) && <SyncCard kind="prices" title="Prices" />}
        {(system || can('APX.SYNC_STOCK')) && <SyncCard kind="stock" title="Stock" />}
        {system && <SyncCard kind="sales" title="Sales" withRange />}
      </div>
    </Page>
  );
}

function SyncCard({ kind, title, withRange }: { kind: SyncKind; title: string; withRange?: boolean }) {
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 2);
    return d.toLocaleDateString('en-CA');
  });
  const [to, setTo] = useState(() => today());
  const latest = useQuery({ queryKey: ['co', 'apx', kind], queryFn: () => apxApi.latest(kind), refetchInterval: (q) => (q.state.data?.outcome === 'RUNNING' ? 4000 : false) });
  const start = useAction(() => apxApi.sync(kind, withRange ? { from, to } : undefined));
  return (
    <div className="card">
      <h2>{title}</h2>
      <Load q={latest}>
        {(run) => {
          const running = start.isPending || run?.outcome === 'RUNNING';
          return (
            <>
              {run ? (
                <p>
                  {run.outcome} · {fmt(run.startedAt)} · {run.triggeredBy === 'MANUAL' ? 'manual' : 'scheduled'}<br />
                  <span className="muted">{Object.entries(run.summary ?? {}).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ')}</span>
                  {run.message && <><br /><span className="error">{run.message}</span></>}
                </p>
              ) : <p className="muted">Never run.</p>}
              {withRange && (
                <div className="row" style={{ marginBottom: 8 }}>
                  <input type="date" aria-label="From" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
                  <input type="date" aria-label="To" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
                </div>
              )}
              <button className="primary" disabled={running} onClick={() => start.mutate()}>{running ? 'Running…' : 'Sync now'}</button>
            </>
          );
        }}
      </Load>
    </div>
  );
}

export function McpAccess() {
  const system = !!useSession()?.systemRole;
  const mine = useQuery({ queryKey: ['co', 'mcp', 'mine'], queryFn: mcpApi.mine });
  const all = useQuery({ queryKey: ['co', 'mcp', 'all'], queryFn: mcpApi.all, enabled: system });
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const create = useAction(() => mcpApi.create(name.trim() || 'Claude'), (k) => (setKey(k.key), setName('')));
  const keys = (rows: McpKeyView[], owner: boolean) => (
    <Table
      rows={rows}
      empty="No keys."
      columns={[
        ...(owner ? [{ head: 'Owner', cell: (k: McpKeyView) => fmt(k.userName) }] : []),
        { head: 'Name', cell: (k) => k.name },
        { head: 'Key', cell: (k) => `${k.keyPrefix}…` },
        { head: 'Created', cell: (k) => fmt(k.createdAt) },
        { head: 'Last used', cell: (k) => fmt(k.lastUsedAt) },
        { head: '', cell: (k) => <Act label="Revoke" danger ask={`Revoke ${k.name}?`} run={() => mcpApi.revoke(k.id)} /> },
      ]}
    />
  );
  const command = `claude mcp add --transport http vinit-workforce ${MCP_URL} --header "Authorization: Bearer ${key}"`;
  return (
    <Page title="MCP access">
      <p className="muted">A key lets an AI assistant act as you, with your permissions. Changes it makes are real at once. Server: {MCP_URL}</p>
      {key ? (
        <div className="card" style={{ marginBottom: 12, overflowWrap: 'anywhere' }}>
          <p><strong>Copy now — the key is shown only once.</strong></p>
          <p>{key}</p>
          <p className="muted">{command}</p>
          <div className="row">
            <button onClick={() => navigator.clipboard.writeText(key)}>Copy key</button>
            <button onClick={() => navigator.clipboard.writeText(command)}>Copy command</button>
            <button onClick={() => setKey('')}>Done</button>
          </div>
        </div>
      ) : (
        <div className="row" style={{ marginBottom: 12 }}>
          <input placeholder="Key name (Claude)" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="primary" disabled={create.isPending} onClick={() => create.mutate()}>Create key</button>
        </div>
      )}
      <h2>Your keys</h2>
      <Load q={mine}>{(rows) => keys(rows, false)}</Load>
      {system && <><h2 style={{ marginTop: 16 }}>Everyone's keys</h2><Load q={all}>{(rows) => keys(rows, true)}</Load></>}
    </Page>
  );
}

type SettingsField = Field & { money?: boolean };
const num = (name: string, label: string): SettingsField => ({ name, label, type: 'number' });
const money = (name: string, label: string): SettingsField => ({ name, label: `${label} (₹)`, type: 'number', money: true });

type Section = { key: 'day' | 'escalation' | 'system' | 'attendance' | 'mail' | 'statutory'; title: string; fields: SettingsField[] };
const SECTIONS: Section[] = [
  {
    key: 'day',
    title: 'The working day',
    fields: [
      { name: 'shiftStartTime', label: 'Shift start', type: 'time', required: true },
      num('targetHours', 'Target hours'), num('presentBufferMinutes', 'Present buffer (min)'), num('halfDayBufferMinutes', 'Half-day buffer (min)'),
      { name: 'weeklyOffDays', label: 'Weekly off', type: 'select', options: DAYS },
      money('lateFinePaise', 'Late fine'), num('lunchAllowanceMinutes', 'Lunch allowance (min)'), num('lunchFineAfterMinutes', 'Lunch fine after (min)'), money('lunchFinePaise', 'Lunch fine'),
    ],
  },
  { key: 'escalation', title: 'Tickets', fields: [{ ...num('ticketEscalationDays', 'Escalation days'), required: true }] },
  {
    key: 'system',
    title: 'System values',
    fields: [
      num('geofenceRadiusMetres', 'Geofence radius (m)'), num('faceMatchThreshold', 'Face match threshold'), num('faceMatchMargin', 'Face match margin'),
      num('minPunchGapMinutes', 'Minimum punch gap (min)'), num('photoRetentionDays', 'Photo retention (days)'), num('weeklyOffCount', 'Week-offs a week'),
    ],
  },
  {
    key: 'attendance',
    title: 'Attendance policy',
    fields: [
      { name: 'outsideGeofencePolicy', label: 'Punch outside the shop area', type: 'select', options: [{ value: 'BLOCK', label: 'Block' }, { value: 'ALLOW_AND_FLAG', label: 'Allow and flag' }] },
      num('locationJumpKmh', 'Location jump (km/h)'), num('correctionWindowDays', 'Correction window (days)'), num('overtimeMinMinutes', 'Overtime minimum (min)'),
      money('overtimeRatePaisePerHour', 'Overtime rate per hour'),
      { name: 'deductAttendanceFines', label: 'Deduct fines from salary', type: 'checkbox' },
    ],
  },
  {
    key: 'mail',
    title: 'Email (SMTP)',
    fields: [
      { name: 'smtpHost', label: 'Host' }, num('smtpPort', 'Port'), { name: 'smtpUsername', label: 'Username' },
      { name: 'smtpPassword', label: 'Password (blank keeps the saved one)', type: 'password' },
      { name: 'removePassword', label: 'Remove the saved password', type: 'checkbox' },
      { name: 'smtpFrom', label: 'From address' }, { name: 'smtpFromName', label: 'From name' },
      { name: 'smtpStarttls', label: 'Use STARTTLS', type: 'checkbox' },
    ],
  },
  {
    key: 'statutory',
    title: 'PF and ESI',
    fields: [
      num('pfEmployeePercent', 'PF employee %'), num('pfEmployerPercent', 'PF employer %'), money('pfWageCeiling', 'PF wage ceiling'),
      num('esiEmployeePercent', 'ESI employee %'), num('esiEmployerPercent', 'ESI employer %'), money('esiWageLimit', 'ESI wage limit'),
    ],
  },
];

const targetHours = (m?: number | null) => (m == null ? undefined : m / 60);

export function Settings() {
  const can = useCan();
  const settings = useQuery({ queryKey: ['co', 'settings'], queryFn: settingsApi.get });
  const rules = useQuery({ queryKey: ['co', 'rules'], queryFn: attendanceApi.rules, retry: false });
  const [editing, setEditing] = useState<Section | null>(null);
  // A company-wide rule overrides the working-day settings, so editing them would change nothing.
  const global = rules.data?.find((r) => !r.employeeId && !r.departmentId && !r.branchId && !r.gender);

  return (
    <Page title="Settings">
      <Load q={settings}>
        {(s) => {
          const show = (sec: Section, f: SettingsField) => {
            if (f.name === 'smtpPassword') return s.smtpPasswordSet ? '••••••••' : '—';
            const src: Values = { ...s };
            const ruleValue = sec.key === 'day' ? (global as Values | undefined) : undefined;
            const pick = (k: string) => ruleValue?.[k] ?? src[k];
            const x = f.name === 'targetHours' ? targetHours(pick('minProductiveMinutes')) : f.name === 'shiftStartTime' ? pick(f.name)?.slice(0, 5) : pick(f.name);
            return fmt(f.money ? rupees(x) : (f.options?.find((o) => o.value === x)?.label ?? x));
          };
          return (
            <div className="cards" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(300px,1fr))' }}>
              {SECTIONS.map((sec) => {
                const day = sec.key === 'day';
                const may = can(P.SETTINGS_UPDATE) && (!day || (!global && can(P.ATTENDANCE_RULES)));
                return (
                  <div className="card" key={sec.key}>
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <h2>{sec.title}</h2>
                      {may && <button onClick={() => setEditing(sec)}>Edit</button>}
                    </div>
                    {day && global && <p className="muted">Set by the company-wide attendance rule — change it under Attendance rules.</p>}
                    {sec.key === 'mail' && <p className="muted">{s.mailConfigured ? 'Email is working.' : 'Email is not set up.'}</p>}
                    {sec.fields.filter((f) => f.name !== 'removePassword').map((f) => (
                      <div key={f.name}><span className="muted">{f.label}:</span> {show(sec, f)}</div>
                    ))}
                  </div>
                );
              })}
            </div>
          );
        }}
      </Load>
      {editing && settings.data && <SettingsForm section={editing} s={settings.data} onClose={() => setEditing(null)} />}
    </Page>
  );
}

function SettingsForm({ section, s, onClose }: { section: Section; s: AppSettings; onClose: () => void }) {
  const initial: Values = {
    ...s,
    shiftStartTime: s.shiftStartTime?.slice(0, 5),
    targetHours: targetHours(s.minProductiveMinutes),
    smtpStarttls: s.smtpStarttls ?? true,
  };
  for (const f of section.fields) if (f.money) initial[f.name] = fromPaise(initial[f.name]);

  return (
    <FormDialog
      title={section.title}
      fields={section.fields.filter((f) => f.name !== 'removePassword' || s.smtpPasswordSet)}
      initial={initial}
      onSubmit={async (v) => {
        if (section.key === 'escalation') return settingsApi.setEscalationDays(v.ticketEscalationDays);
        const { targetHours: hours, removePassword, ...body } = v;
        for (const f of section.fields) if (f.money) body[f.name] = toPaise(body[f.name]);
        if (hours !== undefined) body.minProductiveMinutes = Math.round(hours * 60);
        // Choosing no weekly off must be sent as "", because blank means unchanged.
        if (section.key === 'day' && body.weeklyOffDays === undefined && s.weeklyOffDays) body.weeklyOffDays = '';
        if (removePassword) body.smtpPassword = '';
        return settingsApi.update(body);
      }}
      onClose={onClose}
    />
  );
}
