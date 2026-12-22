import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { oversightApi } from '@/api/endpoints/oversight';
import { download, fmt, Load, Page, Pager, Table, today } from '@/ui';
import { simple, Tabs } from './common';

export function Reports() {
  const [tab, setTab] = useState<'top' | 'login' | 'inactive'>('top');
  return (
    <Page title="Reports">
      <Tabs value={tab} onChange={setTab} tabs={[['top', 'Most searched'], ['login', 'Login activity'], ['inactive', 'Inactive users']]} />
      {tab === 'top' ? <Top /> : tab === 'login' ? <Logins /> : <Inactive />}
    </Page>
  );
}

function Top() {
  const [days, setDays] = useState(30);
  const q = useQuery({ queryKey: ['co', 'top-models', days], queryFn: () => oversightApi.topModels(days, 50) });
  return (
    <>
      <p>
        <select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[7, 30, 90].map((d) => <option key={d} value={d}>Last {d} days</option>)}
        </select>
      </p>
      <Load q={q}>
        {(rows) => (
          <Table
            rows={rows}
            columns={[{ head: 'Item', cell: (r) => r.modelName }, { head: 'Brand', cell: (r) => fmt(r.brandName) }, { head: 'Searches', cell: (r) => r.searchCount }]}
          />
        )}
      </Load>
    </>
  );
}

function Logins() {
  const [page, setPage] = useState(0);
  const q = useQuery({ queryKey: ['co', 'logins', page], queryFn: () => oversightApi.loginActivity(page, 50) });
  return (
    <Load q={q}>
      {(d) => (
        <>
          <Table paginate={false}
            rows={d.content}
            columns={[
              { head: 'When', cell: (r) => fmt(r.occurredAt) },
              { head: 'Who', cell: (r) => fmt(r.identifier) },
              { head: 'Role', cell: (r) => fmt(r.role) },
              { head: 'Event', cell: (r) => r.eventType },
              { head: 'IP', cell: (r) => fmt(r.ipAddress) },
              { head: 'Detail', cell: (r) => fmt(r.detail) },
            ]}
          />
          <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
        </>
      )}
    </Load>
  );
}

function Inactive() {
  const [days, setDays] = useState(30);
  const [page, setPage] = useState(0);
  const q = useQuery({ queryKey: ['co', 'inactive', days, page], queryFn: () => oversightApi.inactiveUsers(days, page, 50) });
  return (
    <>
      <p>
        <select aria-label="Inactive for" value={days} onChange={(e) => (setDays(Number(e.target.value)), setPage(0))}>
          {[7, 15, 30, 60, 90].map((d) => <option key={d} value={d}>Inactive {d}+ days</option>)}
        </select>
      </p>
      <Load q={q}>
        {(d) => (
          <>
            <Table paginate={false}
              rows={d.content}
              columns={[
                { head: 'Name', cell: (r) => r.fullName },
                { head: 'Role', cell: (r) => r.role },
                { head: 'Last login', cell: (r) => (r.lastLoginAt ? fmt(r.lastLoginAt) : 'Never') },
                { head: 'Days', cell: (r) => fmt(r.daysSinceLastLogin) },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
    </>
  );
}

export function Audit() {
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(0);
  const q = useQuery({ queryKey: ['co', 'audit', entity, page], queryFn: () => oversightApi.audit(entity || undefined, page, 50) });
  return (
    <Page title="Audit log">
      <p>
        <select aria-label="Type" value={entity} onChange={(e) => (setEntity(e.target.value), setPage(0))}>
          <option value="">All</option>
          {simple('ITEM', 'PRICE', 'BRAND', 'CATEGORY', 'USER', 'ROLE', 'BRANCH', 'UPLOAD', 'DEVICE').map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </p>
      <Load q={q}>
        {(d) => (
          <>
            <Table paginate={false}
              rows={d.content}
              columns={[
                { head: 'When', cell: (r) => fmt(r.occurredAt) },
                { head: 'Who', cell: (r) => fmt(r.actorName) },
                { head: 'Action', cell: (r) => r.action },
                { head: 'Type', cell: (r) => r.entityType },
                { head: 'Item', cell: (r) => fmt(r.entityLabel) },
                { head: 'Change', cell: (r) => <span style={{ overflowWrap: 'anywhere' }}>{[r.oldValue, r.newValue].filter(Boolean).join(' → ') || '—'}</span> },
              ]}
            />
            <Pager page={page} totalPages={d.totalPages} onPage={setPage} />
          </>
        )}
      </Load>
    </Page>
  );
}

export function StaffActivity() {
  const q = useQuery({ queryKey: ['co', 'staff-activity'], queryFn: oversightApi.staffActivity });
  return (
    <Page
      title="Staff activity"
      actions={<button onClick={() => void download(oversightApi.staffActivityExportPath, `staff-activity-${today()}.xlsx`)}>Download Excel</button>}
    >
      <p className="muted">Who has started using the app, phone approvals, app versions, and documents waiting for review. The Excel download lists people (mobile numbers masked) and records an audit entry.</p>
      <Load q={q}>
        {(d) => {
          const stats: [string, number][] = [
            ['Total employees', d.totalEmployees],
            ['Active employees', d.activeEmployees],
            ['Left employees', d.leftEmployees],
            ['Never signed in', d.neverSignedIn],
            ['Signed in (7 days)', d.signedInLast7Days],
            ['Not signed in (30d+)', d.notSignedInFor30Days],
            ['Blocked accounts', d.blockedAccounts],
            ['Approved phones', d.approvedPhones],
            ['Phones waiting approval', d.phonesWaitingForApproval],
            ['Failed sign-ins (7 days)', d.failedSignInsLast7Days],
            ['Documents to review', d.documentsWaitingForReview],
            ['Open doc requests', d.openDocumentRequests],
          ];
          const versions = Object.entries(d.appVersions ?? {}).sort((a, b) => b[1] - a[1]);
          return (
            <>
              <div className="cards">
                {stats.map(([label, value]) => (
                  <div className="card" key={label}><span className="muted">{label}</span><b>{value}</b></div>
                ))}
              </div>
              <h3>By branch</h3>
              <Table
                rows={d.branches ?? []}
                empty="No branches."
                columns={[
                  { head: 'Code', cell: (b) => fmt(b.branchCode) },
                  { head: 'Branch', cell: (b) => b.branchName },
                  { head: 'Active', cell: (b) => b.activeEmployees },
                  { head: 'Never signed in', cell: (b) => b.neverSignedIn },
                  { head: 'Signed in (7d)', cell: (b) => b.signedInLast7Days },
                  { head: 'Phones pending', cell: (b) => b.phonesWaitingForApproval },
                ]}
              />
              <h3>App versions</h3>
              <Table
                rows={versions}
                empty="No app version data."
                columns={[
                  { head: 'Version', cell: ([v]) => v },
                  { head: 'People', cell: ([, count]) => count },
                ]}
              />
            </>
          );
        }}
      </Load>
    </Page>
  );
}
