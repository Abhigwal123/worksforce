import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { itemsApi } from '@/api/endpoints/items';
import { useCan } from '@/auth/store';
import { FormDialog, fmt, Load, Page, Table, useAction, type Values } from '@/ui';
import { BulkUpload } from './upload';

type Row = { id: string; name: string; displayOrder: number | null; status: string; extra: string | null };

function Master({ title, target, queryKey, list, save, toggle, canCreate, canUpdate }: {
  title: string;
  target: 'BRAND' | 'CATEGORY';
  queryKey: string;
  list: () => Promise<unknown[]>;
  /** `extra` (logo / icon) is sent back unchanged, or the PUT would blank it. */
  save: (row: Row | null, v: Values) => Promise<unknown>;
  toggle: (id: string, enabled: boolean) => Promise<unknown>;
  canCreate: boolean;
  canUpdate: boolean;
}) {
  // The cache holds the server's own objects (the item pickers share it), mapped to rows on read.
  const q = useQuery({ queryKey: [queryKey], queryFn: list, select: (d) => d.map(toRow) });
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const flip = useAction((r: Row) => toggle(r.id, r.status !== 'ACTI'));
  const row = editing === 'new' ? null : editing;
  if (importing) return <BulkUpload target={target} title={`Import ${title.toLowerCase()}`} onBack={() => setImporting(false)} />;

  return (
    <Page
      title={title}
      actions={canCreate && (
        <>
          <button onClick={() => setImporting(true)}>Import from Excel</button>
          <button className="primary" onClick={() => setEditing('new')}>Add</button>
        </>
      )}
    >
      <Load q={q}>
        {(rows) => (
          <Table
            rows={[...rows].sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999))}
            columns={[
              { head: 'Name', cell: (r) => r.name },
              { head: 'Display order', cell: (r) => fmt(r.displayOrder) },
              { head: 'Status', cell: (r) => (r.status === 'ACTI' ? 'Active' : 'Disabled') },
              {
                head: '',
                cell: (r) => canUpdate && (
                  <div className="row">
                    <button onClick={() => setEditing(r)}>Edit</button>
                    <button disabled={flip.isPending} onClick={() => flip.mutate(r)}>{r.status === 'ACTI' ? 'Disable' : 'Enable'}</button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </Load>
      {editing && (
        <FormDialog
          title={row ? 'Edit' : 'Add'}
          fields={[{ name: 'name', label: 'Name', required: true }, { name: 'displayOrder', label: 'Display order', type: 'number' }]}
          initial={row ? { name: row.name, displayOrder: row.displayOrder ?? '' } : {}}
          onSubmit={(v) => save(row, v)}
          onClose={() => setEditing(null)}
        />
      )}
    </Page>
  );
}

function toRow(x: unknown): Row {
  const r = x as { id: string; brandName?: string; categoryName?: string; displayOrder: number | null; status: string; logoUrl?: string | null; iconKey?: string | null };
  return { id: r.id, name: r.brandName ?? r.categoryName ?? '', displayOrder: r.displayOrder, status: r.status, extra: r.logoUrl ?? r.iconKey ?? null };
}

export function BrandsPage() {
  const can = useCan();
  return (
    <Master
      title="Brands"
      target="BRAND"
      queryKey="brands"
      list={itemsApi.brands}
      save={(row, v) => {
        const body = { brandName: v.name, displayOrder: v.displayOrder, logoUrl: row?.extra || undefined };
        return row ? itemsApi.updateBrand(row.id, body) : itemsApi.createBrand(body);
      }}
      toggle={itemsApi.setBrandEnabled}
      canCreate={can('BRAND.CREATE')}
      canUpdate={can('BRAND.UPDATE')}
    />
  );
}

export function CategoriesPage() {
  const can = useCan();
  return (
    <Master
      title="Categories"
      target="CATEGORY"
      queryKey="categories"
      list={itemsApi.categories}
      save={(row, v) => {
        const body = { categoryName: v.name, displayOrder: v.displayOrder, iconKey: row?.extra || undefined };
        return row ? itemsApi.updateCategory(row.id, body) : itemsApi.createCategory(body);
      }}
      toggle={itemsApi.setCategoryEnabled}
      canCreate={can('CATEGORY.CREATE')}
      canUpdate={can('CATEGORY.UPDATE')}
    />
  );
}
