'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Images, Package, Percent, Plus, Search, SearchX, Star, Tag, X } from 'lucide-react';
import type { StoreSettings } from '@/types';
import type { FlatProduct } from '@/lib/productsDb';
import { api, notify, useSlashFocus } from '../../_lib/api';
import { CATEGORY_KEYS, CATEGORY_LABELS, MATES_SUBS, categoryLabel, fold, stockState } from '../../_lib/format';
import { Button, ConfirmDialog, EmptyState, Kbd, PageHeader, Panel, Select, Skeleton } from '../../_components/ui';
import { ProductEditor } from './_components/ProductEditor';
import { ProductTable, type SortDir, type SortKey } from './_components/ProductTable';
import type { RowAction } from './_components/RowMenu';

const PAGE_SIZE = 25;
const STATE_RANK = { agotado: 0, bajo: 1, ok: 2 } as const;
const SORT_KEYS: SortKey[] = ['name', 'cat', 'price', 'stock', 'state'];
const bulkBtn = 'inline-flex h-11 md:h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-white/10 disabled:opacity-50';

export default function ProductosPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Productos />
    </Suspense>
  );
}

function Productos() {
  const router = useRouter();
  const pathname = usePathname() ?? '/admin/productos';
  const searchParams = useSearchParams();
  const params = useMemo(() => new URLSearchParams(searchParams?.toString() ?? ''), [searchParams]);
  const searchRef = useSlashFocus<HTMLInputElement>();

  const [products, setProducts] = useState<FlatProduct[] | null>(null);
  const [threshold, setThreshold] = useState(2);
  const [loadError, setLoadError] = useState('');
  const [q, setQ] = useState(params.get('q') ?? '');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<FlatProduct | null | undefined>(undefined); // undefined = cerrado, null = nuevo
  const [toDelete, setToDelete] = useState<FlatProduct | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const cat = params.get('cat') ?? '';
  const sub = params.get('sub') ?? '';
  const stock = params.get('stock') ?? '';
  const vis = params.get('vis') ?? '';
  const inc = params.get('inc') === '1';
  const dest = params.get('dest') === '1';
  const sortParam = params.get('sort') as SortKey | null;
  const sort: SortKey | '' = sortParam && SORT_KEYS.includes(sortParam) ? sortParam : '';
  const dir: SortDir = params.get('dir') === 'desc' ? 'desc' : 'asc';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const hasFilters = Boolean(q || cat || stock || vis || inc || dest);

  /** Actualiza la URL (filtros/orden/página) sin agregar historial ni scrollear. Vuelve a página 1 salvo que se pida una. */
  const setParams = useCallback((patch: Record<string, string | null>) => {
    const s = new URLSearchParams(params.toString());
    if (!('page' in patch)) s.delete('page');
    for (const [k, v] of Object.entries(patch)) {
      if (v) s.set(k, v); else s.delete(k);
    }
    const qs = s.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  const load = useCallback(async () => {
    setLoadError('');
    setProducts(null);
    try {
      const [{ products }, settings] = await Promise.all([
        api<{ products: FlatProduct[] }>('/api/admin/products'),
        // El umbral no es crítico: si falla usamos el default.
        api<{ settings: StoreSettings }>('/api/admin/settings').catch(() => null),
      ]);
      setProducts(products);
      if (settings) setThreshold(settings.settings.lowStockThreshold);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'No se pudieron cargar los productos.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Links desde otras pantallas: ?editar=<id> o ?nuevo=1 abren el editor al cargar.
  const editarParam = params.get('editar');
  const nuevoParam = params.get('nuevo');
  useEffect(() => {
    if (!products) return;
    if (nuevoParam === '1') setEditing(null);
    else if (editarParam) {
      const p = products.find((x) => x.id === editarParam);
      if (p) setEditing(p);
      else notify.error(new Error('No encontramos ese producto. Puede que lo hayan borrado.'));
    }
    // Sólo al llegar con el parámetro; no reabrir cuando cambia la lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products === null, editarParam, nuevoParam]);

  function closeEditor() {
    setEditing(undefined);
    if (editarParam || nuevoParam) setParams({ editar: null, nuevo: null, page: params.get('page') });
  }

  // Atajo "n": nuevo producto (fuera de campos de texto y sin diálogos abiertos).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'n' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      setEditing(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const subs = useMemo(() => {
    const fromData = (products ?? []).filter((p) => p._topKey === 'MATES' && p._subKey).map((p) => p._subKey as string);
    return Array.from(new Set([...MATES_SUBS, ...fromData]));
  }, [products]);

  const filtered = useMemo(() => {
    if (!products) return [];
    const needle = fold(q.trim());
    const list = products.filter((p) => {
      if (needle && !fold(`${p.name} ${p.id} ${p.description ?? ''}`).includes(needle)) return false;
      if (cat && p._topKey !== cat) return false;
      if (cat === 'MATES' && sub && p._subKey !== sub) return false;
      if (stock && stockState(p.stock, threshold) !== stock) return false;
      if (vis === 'pub' && p.hidden) return false;
      if (vis === 'oculto' && !p.hidden) return false;
      if (inc && p.image?.trim() && p.description?.trim()) return false;
      if (dest && !p.featured) return false;
      return true;
    });
    if (!sort) return list;
    const m = dir === 'asc' ? 1 : -1;
    const key = (p: FlatProduct): string | number => {
      if (sort === 'name') return fold(p.name);
      if (sort === 'cat') return fold(categoryLabel(p._topKey, p._subKey));
      if (sort === 'price') return p.price;
      if (sort === 'stock') return p.stock;
      return STATE_RANK[stockState(p.stock, threshold)];
    };
    return [...list].sort((a, b) => {
      const ka = key(a), kb = key(b);
      return (typeof ka === 'string' ? ka.localeCompare(kb as string, 'es') : ka - (kb as number)) * m;
    });
  }, [products, q, cat, sub, stock, vis, inc, dest, sort, dir, threshold]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const ids = useMemo(() => new Set((products ?? []).map((p) => p.id)), [products]);

  function replaceProduct(id: string, fn: (p: FlatProduct) => FlatProduct) {
    setProducts((ps) => ps && ps.map((p) => (p.id === id ? fn(p) : p)));
  }

  /** PATCH optimista: aplica el cambio ya, y si el servidor falla vuelve sólo esos campos a como estaban. */
  async function patch(id: string, changes: Partial<FlatProduct>, okMsg?: string) {
    const prev = products?.find((p) => p.id === id);
    replaceProduct(id, (p) => ({ ...p, ...changes }));
    try {
      const { product } = await api<{ product: FlatProduct }>(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes });
      replaceProduct(id, () => product);
      if (okMsg) notify.ok(okMsg);
    } catch (e) {
      if (prev) {
        const back = Object.fromEntries(Object.keys(changes).map((k) => [k, prev[k as keyof FlatProduct]]));
        replaceProduct(id, (p) => ({ ...p, ...back }));
      }
      notify.error(e);
      throw e;
    }
  }

  async function onAction(p: FlatProduct, a: RowAction) {
    if (a === 'edit') return setEditing(p);
    if (a === 'delete') return setToDelete(p);
    try {
      if (a === 'toggleHidden') {
        await patch(p.id, { hidden: !p.hidden }, p.hidden ? 'Producto publicado' : 'Producto oculto de la tienda');
      } else if (a === 'toggleFeatured') {
        await patch(p.id, { featured: !p.featured }, p.featured ? 'Quitado de destacados' : 'Marcado como destacado');
      } else if (a === 'duplicate') {
        const { product } = await api<{ product: FlatProduct }>(`/api/admin/products/${encodeURIComponent(p.id)}/duplicate`, { method: 'POST' });
        setProducts((ps) => ps && [product, ...ps]);
        if (sort || current !== 1) setParams({ sort: null, dir: null });
        notify.ok('Copia creada (oculta)');
      }
    } catch (e) {
      // patch ya avisó; el duplicado no.
      if (a === 'duplicate') notify.error(e);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api(`/api/admin/products/${encodeURIComponent(toDelete.id)}`, { method: 'DELETE' });
      setProducts((ps) => ps && ps.filter((p) => p.id !== toDelete.id));
      setSelected((s) => { const n = new Set(s); n.delete(toDelete.id); return n; });
      notify.ok(`Eliminaste "${toDelete.name}"`);
      setToDelete(null);
    } catch (e) {
      notify.error(e);
    } finally {
      setDeleting(false);
    }
  }

  async function bulkHidden(hidden: boolean) {
    const targets = Array.from(selected);
    setBulkBusy(true);
    const results = await Promise.allSettled(
      targets.map((id) => api<{ product: FlatProduct }>(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: { hidden } })),
    );
    results.forEach((r) => { if (r.status === 'fulfilled') replaceProduct(r.value.product.id, () => r.value.product); });
    const failed = results.filter((r) => r.status === 'rejected').length;
    const ok = targets.length - failed;
    if (ok) notify.ok(`${ok} ${ok === 1 ? 'producto' : 'productos'} ${hidden ? 'ocultos' : 'publicados'}`);
    if (failed) notify.error(new Error(`No se pudieron actualizar ${failed} productos. Probá de nuevo.`));
    setSelected(new Set());
    setBulkBusy(false);
  }

  function toggleAll(checked: boolean) {
    setSelected((s) => {
      const n = new Set(s);
      rows.forEach((r) => (checked ? n.add(r.id) : n.delete(r.id)));
      return n;
    });
  }

  function onSort(k: SortKey) {
    setParams({ sort: k, dir: sort === k && dir === 'asc' ? 'desc' : null });
  }

  function clearFilters() {
    setQ('');
    setParams({ q: null, cat: null, sub: null, stock: null, vis: null, inc: null, dest: null });
  }

  const header = (
    <PageHeader
      title="Productos"
      description={products ? `${products.length} en el catálogo` : 'Tu catálogo'}
      actions={
        <>
          <Link
            href="/admin/productos/precios"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-brand hover:bg-cream"
          >
            <Percent className="w-4 h-4" aria-hidden /> Ajustar precios
          </Link>
          <Link
            href="/admin/productos/destacados"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-brand hover:bg-cream"
          >
            <Star className="w-4 h-4" aria-hidden /> Destacados
            {products && <span className="rounded-md bg-cream-100 px-1.5 text-[13px] text-muted">{products.filter((p) => p.featured).length}</span>}
          </Link>
          <Link
            href="/admin/productos/fotos"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-brand hover:bg-cream"
          >
            <Images className="w-4 h-4" aria-hidden /> Unificar fotos
          </Link>
          <Button variant="primary" onClick={() => setEditing(null)}>
            <Plus className="w-4 h-4" aria-hidden /> Nuevo producto
          </Button>
        </>
      }
    />
  );

  if (loadError) {
    return (
      <>
        {header}
        <Panel>
          <EmptyState
            title="No se pudieron cargar los productos"
            body={loadError}
            action={<Button variant="primary" onClick={load}>Reintentar</Button>}
          />
        </Panel>
      </>
    );
  }

  if (!products) return <>{header}<ListSkeleton /></>;

  const from = filtered.length ? (current - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(current * PAGE_SIZE, filtered.length);

  return (
    <>
      {header}

      {products.length === 0 ? (
        <Panel>
          <EmptyState
            icon={<Package className="w-8 h-8" />}
            title="Todavía no cargaste productos"
            body="Creá el primero con nombre, precio, stock y una foto. Podés dejarlo oculto hasta que esté listo."
            action={<Button variant="primary" onClick={() => setEditing(null)}><Plus className="w-4 h-4" aria-hidden /> Nuevo producto</Button>}
          />
        </Panel>
      ) : (
        <Panel>
          {/* Barra de búsqueda y filtros */}
          <div className="space-y-3 border-b border-line p-3 md:p-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" aria-hidden />
              <input
                ref={searchRef}
                type="search"
                aria-label="Buscar productos"
                placeholder="Buscar por nombre, código o descripción"
                value={q}
                onChange={(e) => { setQ(e.target.value); setParams({ q: e.target.value || null }); }}
                className="h-11 md:h-10 w-full rounded-lg border border-line bg-white pl-9 pr-10 text-base md:text-sm text-ink placeholder:text-muted hover:border-brand focus:border-brand focus:outline-none transition-colors duration-150"
              />
              {!q && <span className="hidden md:block absolute right-3 top-1/2 -translate-y-1/2" aria-hidden><Kbd>/</Kbd></span>}
            </div>
            <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center">
              <Select aria-label="Categoría" value={cat} onChange={(e) => setParams({ cat: e.target.value || null, sub: null })} className="md:w-44">
                <option value="">Todas las categorías</option>
                {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}
              </Select>
              {cat === 'MATES' && (
                <Select aria-label="Subcategoría" value={sub} onChange={(e) => setParams({ sub: e.target.value || null })} className="md:w-44">
                  <option value="">Todas las subcategorías</option>
                  {subs.map((s) => <option key={s} value={s}>{s}</option>)}
                </Select>
              )}
              <Select aria-label="Stock" value={stock} onChange={(e) => setParams({ stock: e.target.value || null })} className="md:w-40">
                <option value="">Todo el stock</option>
                <option value="ok">En stock</option>
                <option value="bajo">Stock bajo</option>
                <option value="agotado">Agotados</option>
              </Select>
              <Select aria-label="Visibilidad" value={vis} onChange={(e) => setParams({ vis: e.target.value || null })} className="md:w-40">
                <option value="">Publicados y ocultos</option>
                <option value="pub">Sólo publicados</option>
                <option value="oculto">Sólo ocultos</option>
              </Select>
              <label className="col-span-2 flex min-h-11 md:min-h-10 cursor-pointer items-center gap-2 text-sm text-ink md:px-1">
                <input type="checkbox" className="h-[18px] w-[18px] accent-brand-dark" checked={inc} onChange={(e) => setParams({ inc: e.target.checked ? '1' : null })} />
                Sin imagen o sin descripción
              </label>
              <label className="col-span-2 flex min-h-11 md:min-h-10 cursor-pointer items-center gap-2 text-sm text-ink md:px-1">
                <input type="checkbox" className="h-[18px] w-[18px] accent-brand-dark" checked={dest} onChange={(e) => setParams({ dest: e.target.checked ? '1' : null })} />
                Destacados
              </label>
            </div>
            <div className="flex min-h-9 items-center justify-between gap-3">
              <p className="text-[13px] text-muted" aria-live="polite">
                {filtered.length === products.length
                  ? `${products.length} productos`
                  : `${filtered.length} de ${products.length} productos`}
              </p>
              {hasFilters && (
                <Button size="sm" variant="ghost" onClick={clearFilters}>
                  <X className="w-4 h-4" aria-hidden /> Limpiar filtros
                </Button>
              )}
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<SearchX className="w-8 h-8" />}
              title="Ningún producto coincide"
              body="Probá con otra búsqueda o sacá algún filtro."
              action={<Button onClick={clearFilters}>Limpiar filtros</Button>}
            />
          ) : (
            <>
              <ProductTable
                rows={rows}
                threshold={threshold}
                selected={selected}
                onToggle={(id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; })}
                onToggleAll={toggleAll}
                sort={sort}
                dir={dir}
                onSort={onSort}
                onPatch={(id, c) => patch(id, c)}
                onAction={onAction}
              />
              <nav aria-label="Paginación" className="flex items-center justify-between gap-3 border-t border-line px-3 py-3 md:px-4">
                <p className="text-[13px] text-muted">Mostrando {from}–{to} de {filtered.length}</p>
                {pages > 1 && (
                  <div className="flex items-center gap-2">
                    <Button disabled={current <= 1} onClick={() => setParams({ page: current - 1 > 1 ? String(current - 1) : null })} className="md:h-9">
                      <ChevronLeft className="w-4 h-4" aria-hidden /> Anterior
                    </Button>
                    <Button disabled={current >= pages} onClick={() => setParams({ page: String(current + 1) })} className="md:h-9">
                      Siguiente <ChevronRight className="w-4 h-4" aria-hidden />
                    </Button>
                  </div>
                )}
              </nav>
            </>
          )}
        </Panel>
      )}

      {/* Acciones masivas: arriba de los tabs del shell en mobile */}
      {selected.size > 0 && (
        <>
          <div className="h-20" aria-hidden />
          <div className="fixed inset-x-0 z-20 bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] lg:bottom-6 lg:pl-60 px-3 pointer-events-none">
            <div
              role="region"
              aria-label="Acciones para los productos seleccionados"
              className="on-dark pointer-events-auto mx-auto flex max-w-2xl flex-wrap items-center gap-2 rounded-xl bg-brand-night px-3 py-2 text-white shadow-[0_12px_32px_-8px_rgba(28,28,28,0.45)]"
            >
              <p className="mr-auto px-1 text-sm font-medium" aria-live="polite">
                {selected.size} {selected.size === 1 ? 'seleccionado' : 'seleccionados'}
              </p>
              <button type="button" className={bulkBtn} disabled={bulkBusy} onClick={() => bulkHidden(true)}>
                <EyeOff className="w-4 h-4" aria-hidden /> Ocultar
              </button>
              <button type="button" className={bulkBtn} disabled={bulkBusy} onClick={() => bulkHidden(false)}>
                <Eye className="w-4 h-4" aria-hidden /> Publicar
              </button>
              <Link
                href={`/admin/productos/precios?ids=${Array.from(selected).map(encodeURIComponent).join(',')}`}
                className={bulkBtn}
              >
                <Percent className="w-4 h-4" aria-hidden /> Ajustar precios
              </Link>
              <Link
                href={`/admin/productos/precios?accion=oferta&ids=${Array.from(selected).map(encodeURIComponent).join(',')}`}
                className={bulkBtn}
              >
                <Tag className="w-4 h-4" aria-hidden /> Poner en oferta
              </Link>
              <button type="button" className={bulkBtn} onClick={() => setSelected(new Set())}>
                <X className="w-4 h-4" aria-hidden /> Deseleccionar
              </button>
            </div>
          </div>
        </>
      )}

      {editing !== undefined && (
        <ProductEditor
          product={editing}
          subs={subs}
          ids={ids}
          onClose={closeEditor}
          onSaved={(p, isNew) => {
            if (isNew) setProducts((ps) => ps && [p, ...ps]);
            else replaceProduct(p.id, () => p);
            notify.ok(isNew ? 'Producto creado' : 'Cambios guardados');
            closeEditor();
          }}
        />
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="¿Eliminar este producto?"
        body={toDelete && <>Vas a borrar <strong className="text-ink">{toDelete.name}</strong> del catálogo, con sus reseñas y sus fotos. No se puede deshacer.</>}
        confirmLabel="Eliminar producto"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}

function ListSkeleton() {
  return (
    <Panel>
      <div className="space-y-3 border-b border-line p-3 md:p-4">
        <Skeleton className="h-10 w-full" />
        <div className="flex gap-2"><Skeleton className="h-10 w-40" /><Skeleton className="h-10 w-40" /><Skeleton className="h-10 w-40" /></div>
      </div>
      <div className="divide-y divide-line">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="h-10 w-10 shrink-0" />
            <Skeleton className="h-4 flex-1 max-w-[220px]" />
            <Skeleton className="hidden md:block h-4 w-24" />
            <Skeleton className="hidden md:block h-9 w-28" />
            <Skeleton className="hidden md:block h-9 w-32" />
            <Skeleton className="h-5 w-16" />
          </div>
        ))}
      </div>
    </Panel>
  );
}
