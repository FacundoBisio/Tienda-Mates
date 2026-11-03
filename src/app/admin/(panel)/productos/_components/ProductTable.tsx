'use client';

import { ArrowDown, ArrowUp, ArrowUpDown, Star } from 'lucide-react';
import type { FlatProduct } from '@/lib/productsDb';
import { categoryLabel } from '@/app/admin/_lib/format';
import { Badge, cn, IconButton, StockBadge } from '@/app/admin/_components/ui';
import { InlineNumber } from './InlineNumber';
import { RowMenu, type RowAction } from './RowMenu';
import { Thumb } from './Thumb';

export type SortKey = 'name' | 'cat' | 'price' | 'stock' | 'state';
export type SortDir = 'asc' | 'desc';

type Props = {
  rows: FlatProduct[];
  threshold: number;
  selected: Set<string>;
  onToggle: (id: string) => void;
  onToggleAll: (checked: boolean) => void;
  sort: SortKey | '';
  dir: SortDir;
  onSort: (k: SortKey) => void;
  onPatch: (id: string, changes: Partial<FlatProduct>) => Promise<void>;
  onAction: (p: FlatProduct, a: RowAction) => void;
};

const checkbox = 'h-[18px] w-[18px] cursor-pointer accent-brand-dark';

function Name({ p }: { p: FlatProduct }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="truncate font-medium text-ink">{p.name}</span>
      {p.hidden && <Badge>Oculto</Badge>}
    </span>
  );
}

function FeaturedToggle({ p, onAction }: { p: FlatProduct; onAction: Props['onAction'] }) {
  return (
    <IconButton
      aria-label={p.featured ? `Quitar ${p.name} de destacados` : `Destacar ${p.name} en la home`}
      aria-pressed={!!p.featured}
      title={p.featured ? 'Quitar de destacados' : 'Destacar en la home'}
      onClick={() => onAction(p, 'toggleFeatured')}
      className="w-11 h-11 md:w-10 md:h-10 shrink-0"
    >
      <Star className={cn('w-[18px] h-[18px]', p.featured && 'fill-current text-warning')} aria-hidden />
    </IconButton>
  );
}

function SortHeader({ k, label, sort, dir, onSort, align = 'left' }: {
  k: SortKey; label: string; sort: SortKey | ''; dir: SortDir; onSort: (k: SortKey) => void; align?: 'left' | 'right';
}) {
  const active = sort === k;
  const Icon = !active ? ArrowUpDown : dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn('px-3 py-2 font-medium', align === 'right' && 'text-right')}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn('inline-flex items-center gap-1 rounded h-8 hover:text-ink', active ? 'text-ink' : 'text-muted')}
      >
        {label}
        <Icon className={cn('w-3.5 h-3.5', !active && 'opacity-60')} aria-hidden />
      </button>
    </th>
  );
}

export function ProductTable({ rows, threshold, selected, onToggle, onToggleAll, sort, dir, onSort, onPatch, onAction }: Props) {
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someChecked = !allChecked && rows.some((r) => selected.has(r.id));
  const headerProps = { sort, dir, onSort };

  return (
    <>
      {/* Desktop */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-left text-[13px]">
            <tr>
              <th scope="col" className="w-10 pl-4 pr-1 py-2">
                <input
                  type="checkbox"
                  className={checkbox}
                  aria-label="Seleccionar todos los de esta página"
                  checked={allChecked}
                  ref={(el) => { if (el) el.indeterminate = someChecked; }}
                  onChange={(e) => onToggleAll(e.target.checked)}
                />
              </th>
              <SortHeader k="name" label="Producto" {...headerProps} />
              <SortHeader k="cat" label="Categoría" {...headerProps} />
              <SortHeader k="price" label="Precio" {...headerProps} />
              <SortHeader k="stock" label="Stock" {...headerProps} />
              <SortHeader k="state" label="Estado" {...headerProps} />
              <th scope="col" className="w-24 pr-3"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((p) => (
              <tr key={p.id} className={cn('transition-colors duration-150', selected.has(p.id) ? 'bg-brand-wash' : 'hover:bg-cream')}>
                <td className="pl-4 pr-1 py-2">
                  <input type="checkbox" className={checkbox} aria-label={`Seleccionar ${p.name}`} checked={selected.has(p.id)} onChange={() => onToggle(p.id)} />
                </td>
                <td className="px-3 py-2 max-w-[320px]">
                  <div className="flex items-center gap-3">
                    <Thumb src={p.image} />
                    <button type="button" onClick={() => onAction(p, 'edit')} className="min-w-0 text-left hover:underline underline-offset-2">
                      <span className="sr-only">Editar </span>
                      <Name p={p} />
                    </button>
                  </div>
                </td>
                <td className="px-3 py-2 text-muted whitespace-nowrap">{categoryLabel(p._topKey, p._subKey)}</td>
                <td className="px-3 py-2">
                  <InlineNumber kind="price" value={p.price} label={`Precio de ${p.name}`} onSave={(n) => onPatch(p.id, { price: n })} />
                </td>
                <td className="px-3 py-2">
                  <InlineNumber kind="stock" value={p.stock} label={`Stock de ${p.name}`} onSave={(n) => onPatch(p.id, { stock: n })} />
                </td>
                <td className="px-3 py-2"><StockBadge stock={p.stock} threshold={threshold} /></td>
                <td className="pr-3 py-2">
                  <div className="flex items-center justify-end">
                    <FeaturedToggle p={p} onAction={onAction} />
                    <RowMenu product={p} onAction={(a) => onAction(p, a)} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile */}
      <ul className="md:hidden divide-y divide-line">
        {rows.map((p) => (
          <li key={p.id} className={cn('px-3 py-3 transition-colors duration-150', selected.has(p.id) && 'bg-brand-wash')}>
            <div className="flex items-center gap-2">
              <label className="-ml-1 flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center">
                <input type="checkbox" className={checkbox} aria-label={`Seleccionar ${p.name}`} checked={selected.has(p.id)} onChange={() => onToggle(p.id)} />
              </label>
              <Thumb src={p.image} size={44} />
              <button type="button" onClick={() => onAction(p, 'edit')} className="min-w-0 flex-1 text-left">
                      <span className="sr-only">Editar </span>
                <Name p={p} />
                <span className="mt-0.5 flex items-center gap-2 text-[13px] text-muted">
                  <span className="truncate">{categoryLabel(p._topKey, p._subKey)}</span>
                  <StockBadge stock={p.stock} threshold={threshold} />
                </span>
              </button>
              <FeaturedToggle p={p} onAction={onAction} />
              <RowMenu product={p} onAction={(a) => onAction(p, a)} />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <InlineNumber kind="price" value={p.price} label={`Precio de ${p.name}`} onSave={(n) => onPatch(p.id, { price: n })} />
              <InlineNumber kind="stock" value={p.stock} label={`Stock de ${p.name}`} onSave={(n) => onPatch(p.id, { stock: n })} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
