import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { assetsApi } from '@/api/endpoints/assets';
import { useCan } from '@/auth/store';
import { PERMISSIONS as P } from '@/constants/permissions';
import { RETIRED_STATES, type Asset, type AssetBody, type AssetCategory, type AssetCategoryBody } from '@/types/asset';
import { fmt, FormDialog, Load, Page, Pager, Table, today, type Field } from '@/ui';
import { Act, active, fromPaise, Modal, opts, rupees, simple, status, toPaise, useBranches, useEmployees } from './common';

type Dlg = { kind: 'new' } | { kind: 'view' | 'edit' | 'issue' | 'return' | 'retire'; asset: Asset } | null;

const flags = (a: Asset) => [a.warrantyExpired && 'Warranty over', a.amcExpired && 'AMC over', a.serviceDue && 'Service overdue'].filter(Boolean).join(', ');
const useCategories = (activeOnly: boolean) => useQuery({ queryKey: ['co', 'asset-categories', activeOnly], queryFn: () => assetsApi.categories(activeOnly) });

export function Assets() {
  const can = useCan();
  const [term, setTerm] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [page, setPage] = useState(0);
  const [dlg, setDlg] = useState<Dlg>(null);
  const list = useQuery({
    queryKey: ['co', 'assets', term, categoryId, branchId, page],
    queryFn: () => assetsApi.list({ term: term || undefined, categoryId: categoryId || undefined, branchId: branchId || undefined, page, size: 25 }),
  });
  const categories = useCategories(true);
  const branches = useBranches();
  const filter = (label: string, value: string, set: (v: string) => void, o: { value: string; label: string }[]) => (
    <select aria-label={label} value={value} onChange={(e) => (set(e.target.value), setPage(0))}>
      <option value="">{label}</option>
      {o.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
    </select>
  );

  return (
    <Page title="Asset register" actions={can(P.ASSET_CREATE) && <button className="primary" onClick={() => setDlg({ kind: 'new' })}>Add asset</button>}>
      <div className="row" style={{ marginBottom: 12 }}>
        <input placeholder="Search" value={term} onChange={(e) => (setTerm(e.target.value), setPage(0))} />
        {filter('All categories', categoryId, setCategoryId, opts(categories.data, (c) => c.id, (c) => c.categoryName))}
        {filter('All branches', branchId, setBranchId, opts(branches.data, (b) => b.id, (b) => b.branchName))}
      </div>
      <Load q={list}>
        {(d) => (
          <>
            <Table paginate={false}
              rows={d.content}
              empty="No assets found."
              columns={[
                { head: 'Code', cell: (a) => <button className="link" onClick={() => setDlg({ kind: 'view', asset: a })}>{a.assetCode}</button> },
                { head: 'Name', cell: (a) => a.assetName },
                { head: 'Category', cell: (a) => fmt(a.categoryName) },
                { head: 'Serial', cell: (a) => fmt(a.serialNumber) },
                { head: 'Held by', cell: (a) => (a.currentHolder ? `${a.currentHolder.name} (since ${a.currentHolder.since})` : '—') },
                { head: 'State', cell: (a) => fmt(a.assetState) },
                { head: 'Alerts', cell: (a) => <span className="error">{flags(a)}</span> },
                {
                  head: '',
                  cell: (a) => (
                    <div className="row">
                      {can(P.ASSET_UPDATE) && <button onClick={() => setDlg({ kind: 'edit', asset: a })}>Edit</button>}
                      {can(P.ASSET_ASSIGN) && !(RETIRED_STATES as readonly string[]).includes(a.assetState ?? '') && (
                        <>
                          <button onClick={() => setDlg({ kind: 'issue', asset: a })}>{a.currentHolder ? 'Move' : 'Assign'}</button>
                          {a.currentHolder && <button onClick={() => setDlg({ kind: 'return', asset: a })}>Return</button>}
                          <button className="danger" onClick={() => setDlg({ kind: 'retire', asset: a })}>Retire</button>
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
      {dlg?.kind === 'view' && <Detail id={dlg.asset.id} onClose={() => setDlg(null)} />}
      {(dlg?.kind === 'new' || dlg?.kind === 'edit') && <AssetForm asset={dlg.kind === 'edit' ? dlg.asset : undefined} onClose={() => setDlg(null)} />}
      {dlg?.kind === 'issue' && <Issue asset={dlg.asset} onClose={() => setDlg(null)} />}
      {dlg?.kind === 'return' && (
        <FormDialog
          title={`Return ${dlg.asset.assetCode}`}
          fields={[{ name: 'returnedOn', label: 'Returned on', type: 'date' }, { name: 'assetCondition', label: 'Condition' }, { name: 'returnRemarks', label: 'Remarks' }]}
          initial={{ returnedOn: today(), assetCondition: dlg.asset.assetCondition ?? '' }}
          onSubmit={(v) => assetsApi.takeBack(dlg.asset.id, v)}
          onClose={() => setDlg(null)}
        />
      )}
      {dlg?.kind === 'retire' && (
        <FormDialog
          title={`Retire ${dlg.asset.assetCode} (cannot be undone)`}
          submitLabel="Retire"
          // The server takes only Scrapped or Lost.
          fields={[{ name: 'state', label: 'What happened', type: 'select', options: simple('SCRAPPED', 'LOST'), required: true }, { name: 'reason', label: 'Reason' }]}
          onSubmit={(v) => assetsApi.retire(dlg.asset.id, v.state, v.reason)}
          onClose={() => setDlg(null)}
        />
      )}
    </Page>
  );
}

function Detail({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['co', 'asset', id], queryFn: () => assetsApi.get(id) });
  return (
    <Modal title="Asset" onClose={onClose}>
      <Load q={q}>
        {(a) => (
          <>
            <strong>{a.assetCode} · {a.assetName}</strong>
            {flags(a) && <p className="error">{flags(a)}</p>}
            <Table
              rows={[
                ['Holder', a.currentHolder?.name], ['Category', a.categoryName], ['Make', a.make], ['Model', a.modelNumber], ['Serial', a.serialNumber],
                ['Purchased', a.purchaseDate], ['Cost', rupees(a.purchaseCost)], ['Vendor', a.vendorName], ['Invoice', a.invoiceNumber],
                ['Warranty till', a.warrantyExpiry], ['AMC vendor', a.amcVendor], ['AMC till', a.amcExpiry], ['Last service', a.lastServiceDate],
                ['Service due', a.nextServiceDue], ['Condition', a.assetCondition], ['Remarks', a.remarks],
              ]}
              columns={[{ head: 'Field', cell: (r) => r[0] }, { head: 'Value', cell: (r) => fmt(r[1]) }]}
            />
            <h3>Assignment history</h3>
            <Table
              rows={a.history}
              empty="Never assigned."
              columns={[
                { head: 'Holder', cell: (h) => h.holderName },
                { head: 'From', cell: (h) => h.assignedOn },
                { head: 'To', cell: (h) => h.returnedOn ?? '…' },
                { head: 'By', cell: (h) => fmt(h.assignedByName) },
                { head: 'Remarks', cell: (h) => fmt([h.remarks, h.returnRemarks].filter(Boolean).join(' · ')) },
              ]}
            />
          </>
        )}
      </Load>
    </Modal>
  );
}

function AssetForm({ asset, onClose }: { asset?: Asset; onClose: () => void }) {
  const categories = useCategories(true);
  const options = opts(categories.data, (c) => c.id, (c) => c.categoryName);
  if (asset?.categoryId && !options.some((o) => o.value === asset.categoryId)) options.push({ value: asset.categoryId, label: asset.categoryName ?? '—' });
  const f = (name: string, label: string, type?: Field['type']): Field => ({ name, label, type });
  return (
    <FormDialog
      title={asset ? `Edit ${asset.assetCode}` : 'Add asset'}
      fields={[
        { name: 'assetName', label: 'Name', required: true },
        { name: 'categoryId', label: 'Category', type: 'select', options, required: true },
        f('make', 'Make'), f('modelNumber', 'Model number'), f('serialNumber', 'Serial number'), f('purchaseDate', 'Purchase date', 'date'),
        f('purchaseCost', 'Cost (₹)', 'number'), f('vendorName', 'Vendor'), f('invoiceNumber', 'Invoice number'), f('warrantyExpiry', 'Warranty till', 'date'),
        f('nextServiceDue', 'Service due', 'date'), f('amcVendor', 'AMC vendor'), f('amcExpiry', 'AMC till', 'date'), f('assetCondition', 'Condition'), f('remarks', 'Remarks'),
      ]}
      initial={asset ? { ...asset, purchaseCost: fromPaise(asset.purchaseCost) } : {}}
      onSubmit={(v) => {
        const body = { ...v, purchaseCost: toPaise(v.purchaseCost) } as AssetBody;
        return asset ? assetsApi.update(asset.id, body) : assetsApi.create(body);
      }}
      onClose={onClose}
    />
  );
}

function Issue({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const can = useCan();
  const branches = useBranches();
  const employees = useEmployees(can(P.EMPLOYEE_VIEW));
  return (
    <FormDialog
      title={`${asset.currentHolder ? 'Move' : 'Assign'} ${asset.assetCode}`}
      fields={[
        { name: 'branchId', label: 'To a shop', type: 'select', options: opts(branches.data?.filter(active), (b) => b.id, (b) => b.branchName) },
        { name: 'employeeId', label: '…or to a person', type: 'select', options: employees.data ?? [] },
        { name: 'assignedOn', label: 'On', type: 'date' },
        { name: 'remarks', label: 'Remarks' },
      ]}
      initial={{ assignedOn: today() }}
      onSubmit={async (v) => {
        if (!v.branchId === !v.employeeId) throw new Error('Pick either a shop or a person.');
        await assetsApi.assign(asset.id, v);
      }}
      onClose={onClose}
    />
  );
}

export function AssetCategories() {
  const can = useCan();
  const categories = useCategories(false);
  const [editing, setEditing] = useState<AssetCategory | 'new' | null>(null);
  const c = editing === 'new' ? null : editing;
  return (
    <Page title="Asset categories" actions={can(P.ASSET_CREATE) && <button className="primary" onClick={() => setEditing('new')}>Add category</button>}>
      <Load q={categories}>
        {(rows) => (
          <Table
            rows={rows}
            columns={[
              { head: 'Code', cell: (r) => r.categoryCode },
              { head: 'Name', cell: (r) => r.categoryName },
              { head: 'Description', cell: (r) => fmt(r.description) },
              { head: 'Assets', cell: (r) => fmt(r.assetCount) },
              { head: 'Status', cell: status },
              {
                head: '',
                cell: (r) => can(P.ASSET_UPDATE) && (
                  <div className="row">
                    <button onClick={() => setEditing(r)}>Edit</button>
                    <Act label={active(r) ? 'Disable' : 'Enable'} run={() => assetsApi.setCategoryEnabled(r.id, !active(r))} />
                  </div>
                ),
              },
            ]}
          />
        )}
      </Load>
      {editing && (
        <FormDialog
          title={c ? 'Edit category' : 'Add category'}
          fields={[{ name: 'categoryCode', label: 'Code', required: true }, { name: 'categoryName', label: 'Name', required: true }, { name: 'description', label: 'Description' }]}
          initial={c ?? {}}
          onSubmit={(v) => (c ? assetsApi.updateCategory(c.id, v as AssetCategoryBody) : assetsApi.createCategory(v as AssetCategoryBody))}
          onClose={() => setEditing(null)}
        />
      )}
    </Page>
  );
}
