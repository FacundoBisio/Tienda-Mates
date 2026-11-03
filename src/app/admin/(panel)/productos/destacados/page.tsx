'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, GripVertical, Plus, Search, Sparkles, Star, X } from 'lucide-react';
import type { FlatProduct } from '@/lib/productsDb';
import { MAX_FEATURED, isShowable } from '@/lib/pure';
import { api, notify, useSlashFocus } from '../../../_lib/api';
import { categoryLabel, fold, formatARS } from '../../../_lib/format';
import { Badge, Button, EmptyState, IconButton, Kbd, PageHeader, Panel, Skeleton, cn } from '../../../_components/ui';
import { Thumb, imageSrc } from '../_components/Thumb';

type State = { items: FlatProduct[]; automatic: boolean; shown: FlatProduct[] };
type Drag = { from: number; to: number; dy: number; startY: number; mids: number[]; h: number };

const MAX_IDS = 12; // mismo límite que valida PUT /api/admin/featured
const backLink = 'inline-flex items-center gap-1.5 text-sm font-medium text-brand-dark hover:underline underline-offset-2';
const ids = (ps: FlatProduct[]) => ps.map((p) => p.id).join();

/** Por qué cada fila no aparece en la home (null = se muestra). */
function reasons(list: FlatProduct[]): (string | null)[] {
  let shown = 0;
  return list.map((p) => {
    if (!isShowable(p)) return p.hidden ? 'Oculto' : 'Sin stock';
    shown += 1;
    return shown > MAX_FEATURED ? `Fuera del límite (la home muestra ${MAX_FEATURED})` : null;
  });
}

export default function DestacadosPage() {
  const [state, setState] = useState<State | null>(null);
  const [all, setAll] = useState<FlatProduct[]>([]);
  const [error, setError] = useState('');
  const [list, setList] = useState<FlatProduct[]>([]);
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState('');
  const [drag, setDrag] = useState<Drag | null>(null);
  const [announce, setAnnounce] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useSlashFocus<HTMLInputElement>();

  const load = useCallback(async () => {
    setError('');
    setState(null);
    try {
      const [s, { products }] = await Promise.all([
        api<State>('/api/admin/featured'),
        api<{ products: FlatProduct[] }>('/api/admin/products'),
      ]);
      setState(s);
      setList(s.items);
      setAll(products);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los destacados.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const dirty = !!state && ids(list) !== ids(state.items);

  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [dirty]);

  /** Mueve una fila; `focus` = control a re-enfocar (React mueve el nodo y el navegador pierde el foco). */
  function move(from: number, to: number, focus?: 'grip' | 'up' | 'down') {
    if (to < 0 || to >= list.length || from === to) return;
    const next = [...list];
    const [p] = next.splice(from, 1);
    next.splice(to, 0, p);
    setList(next);
    setAnnounce(`${p.name}: posición ${to + 1} de ${next.length}`);
    if (!focus) return;
    // El botón queda deshabilitado en los extremos: el foco pasa al opuesto.
    const target = focus === 'up' && to === 0 ? 'down' : focus === 'down' && to === next.length - 1 ? 'up' : focus;
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-focus="${p.id}:${target}"]`)?.focus());
  }

  function remove(p: FlatProduct) {
    setList((l) => l.filter((x) => x.id !== p.id));
    setAnnounce(`Quitaste ${p.name} de destacados`);
  }

  function add(p: FlatProduct) {
    if (list.length >= MAX_IDS) return notify.error(new Error(`Podés destacar hasta ${MAX_IDS} productos. Quitá alguno primero.`));
    setList((l) => [...l, p]);
    setAnnounce(`Agregaste ${p.name} al final`);
  }

  async function save() {
    setSaving(true);
    try {
      const s = await api<State>('/api/admin/featured', { method: 'PUT', body: { ids: list.map((p) => p.id) } });
      setState(s);
      setList(s.items);
      notify.ok('Destacados guardados. La home se actualiza en unos segundos.');
    } catch (e) {
      notify.error(e);
    } finally {
      setSaving(false);
    }
  }

  /* ── Drag & drop con pointer events (mouse y touch) ── */

  function onGripDown(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (e.button !== 0 || !listRef.current) return;
    const rects = Array.from(listRef.current.children).map((r) => r.getBoundingClientRect());
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ from: i, to: i, dy: 0, startY: e.clientY, mids: rects.map((r) => r.top + r.height / 2), h: rects[i].height });
  }

  function onGripMove(e: PointerEvent<HTMLButtonElement>) {
    if (!drag) return;
    const dy = e.clientY - drag.startY;
    const center = drag.mids[drag.from] + dy;
    const to = drag.mids.filter((m, j) => j !== drag.from && m < center).length;
    setDrag({ ...drag, dy, to });
  }

  function onGripUp() {
    if (!drag) return;
    setDrag(null);
    move(drag.from, drag.to);
  }

  function onGripKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    move(i, e.key === 'ArrowUp' ? i - 1 : i + 1, 'grip');
  }

  function rowShift(i: number): string | undefined {
    if (!drag) return undefined;
    if (i === drag.from) return `translateY(${drag.dy}px)`;
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return `translateY(${-drag.h}px)`;
    if (drag.to < drag.from && i >= drag.to && i < drag.from) return `translateY(${drag.h}px)`;
    return undefined;
  }

  const header = (
    <>
      <Link href="/admin/productos" className={cn(backLink, 'mb-3')}>
        <ArrowLeft className="w-4 h-4" aria-hidden /> Productos
      </Link>
      <PageHeader
        title="Destacados de la home"
        description={`Elegí y ordená qué productos se ven en "Productos destacados". La home muestra los primeros ${MAX_FEATURED} con stock.`}
        actions={
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-brand hover:bg-cream"
          >
            <ExternalLink className="w-4 h-4" aria-hidden /> Ver la home
          </a>
        }
      />
    </>
  );

  if (error) {
    return (
      <>
        {header}
        <Panel>
          <EmptyState
            title="No se pudieron cargar los destacados"
            body={error}
            action={<Button variant="primary" onClick={load}>Reintentar</Button>}
          />
        </Panel>
      </>
    );
  }

  if (!state) return <>{header}<PageSkeleton /></>;

  const why = reasons(list);
  const inList = new Set(list.map((p) => p.id));
  const needle = fold(q.trim());
  const candidates = all
    .filter((p) => !p.hidden && !inList.has(p.id))
    .filter((p) => !needle || fold(`${p.name} ${categoryLabel(p._topKey, p._subKey)}`).includes(needle))
    .slice(0, 8);
  const preview = list.length ? list.filter((_, i) => !why[i]) : state.automatic ? state.shown : [];

  return (
    <>
      {header}
      <p className="sr-only" aria-live="polite">{announce}</p>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="space-y-6 min-w-0">
          {state.automatic && list.length === 0 && (
            <div className="rounded-xl border border-warning/30 bg-warning-wash p-4 md:p-5">
              <div className="flex items-start gap-3">
                <Sparkles className="mt-0.5 w-5 h-5 shrink-0 text-warning" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-ink">
                    No elegiste destacados: la home muestra {state.shown.length === 1 ? 'este producto' : `estos ${state.shown.length}`} automáticamente
                  </p>
                  <ul className="mt-3 space-y-2">
                    {state.shown.map((p) => (
                      <li key={p.id} className="flex items-center gap-3 text-sm">
                        <Thumb src={p.image} size={36} />
                        <span className="min-w-0 flex-1 truncate text-ink">{p.name}</span>
                        <span className="text-muted">{formatARS(p.price)}</span>
                      </li>
                    ))}
                  </ul>
                  {state.shown.length > 0 && (
                    <Button className="mt-4" onClick={() => { setList(state.shown); setAnnounce('Cargaste los automáticos como punto de partida'); }}>
                      Usarlos como punto de partida
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          <Panel title={`Destacados (${list.length})`}>
            {list.length === 0 ? (
              <EmptyState
                icon={<Star className="w-8 h-8" />}
                title="No hay destacados elegidos"
                body={`Buscá productos abajo y agregalos. Se muestran en este orden; la home muestra los primeros ${MAX_FEATURED} con stock.`}
              />
            ) : (
              <>
                <p className="border-b border-line px-4 py-2.5 text-[13px] text-muted md:px-5">
                  Arrastrá desde <GripVertical className="inline w-3.5 h-3.5 align-[-2px]" aria-hidden /> o usá las flechas.
                  <span className="hidden md:inline"> Con el foco en el asa: <Kbd>Alt</Kbd> + <Kbd><ArrowUp className="w-3 h-3" aria-label="flecha arriba" /></Kbd> / <Kbd><ArrowDown className="w-3 h-3" aria-label="flecha abajo" /></Kbd>.</span>
                </p>
                <ul ref={listRef} className="divide-y divide-line">
                  {list.map((p, i) => {
                    const reason = why[i];
                    const dragging = drag?.from === i;
                    return (
                      <li
                        key={p.id}
                        style={{ transform: rowShift(i) }}
                        className={cn(
                          'relative flex items-center gap-2 px-2 py-2 md:px-3', reason ? 'bg-cream' : 'bg-white',
                          drag && !dragging && 'transition-transform duration-150 motion-reduce:transition-none',
                          dragging && 'z-10 rounded-lg shadow-[0_12px_32px_-8px_rgba(28,28,28,0.35)]',
                        )}
                      >
                        <button
                          type="button"
                          data-focus={`${p.id}:grip`}
                          aria-label={`Mover ${p.name} (posición ${i + 1}). Alt + flecha arriba o abajo para reordenar`}
                          onPointerDown={(e) => onGripDown(e, i)}
                          onPointerMove={onGripMove}
                          onPointerUp={onGripUp}
                          onPointerCancel={onGripUp}
                          onKeyDown={(e) => onGripKey(e, i)}
                          className={cn(
                            'flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-cream-100 hover:text-ink',
                            dragging ? 'cursor-grabbing' : 'cursor-grab',
                          )}
                          style={{ touchAction: 'none' }}
                        >
                          <GripVertical className="w-5 h-5" aria-hidden />
                        </button>
                        <span className="w-5 shrink-0 text-center text-[13px] text-muted" aria-hidden>{i + 1}</span>
                        <Thumb src={p.image} size={44} className={cn(reason && 'opacity-60')} />
                        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-ink">{p.name}</p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
                              <span>{formatARS(p.price)}</span>
                              <span>·</span>
                              <span className={cn(p.stock <= 0 && 'text-danger')}>{p.stock} u.</span>
                              {reason && <Badge tone={reason === 'Oculto' ? 'neutral' : reason === 'Sin stock' ? 'danger' : 'warning'}>No se muestra: {reason}</Badge>}
                            </p>
                          </div>
                          <div className="-ml-2 flex shrink-0 items-center sm:ml-0">
                            <IconButton
                              aria-label={`Subir ${p.name}`}
                              data-focus={`${p.id}:up`}
                              disabled={i === 0}
                              onClick={() => move(i, i - 1, 'up')}
                              className="w-11 h-11"
                            >
                              <ArrowUp className="w-[18px] h-[18px]" aria-hidden />
                            </IconButton>
                            <IconButton
                              aria-label={`Bajar ${p.name}`}
                              data-focus={`${p.id}:down`}
                              disabled={i === list.length - 1}
                              onClick={() => move(i, i + 1, 'down')}
                              className="w-11 h-11"
                            >
                              <ArrowDown className="w-[18px] h-[18px]" aria-hidden />
                            </IconButton>
                            <IconButton aria-label={`Quitar ${p.name} de destacados`} onClick={() => remove(p)} className="w-11 h-11 hover:text-danger">
                              <X className="w-[18px] h-[18px]" aria-hidden />
                            </IconButton>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </Panel>

          <Panel title="Agregar producto">
            <div className="p-3 md:p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" aria-hidden />
                <input
                  ref={searchRef}
                  type="search"
                  aria-label="Buscar productos para destacar"
                  placeholder="Buscar por nombre o categoría"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="h-11 md:h-10 w-full rounded-lg border border-line bg-white pl-9 pr-10 text-base md:text-sm text-ink placeholder:text-muted hover:border-brand focus:border-brand focus:outline-none transition-colors duration-150"
                />
                {!q && <span className="hidden md:block absolute right-3 top-1/2 -translate-y-1/2" aria-hidden><Kbd>/</Kbd></span>}
              </div>
              {list.length >= MAX_IDS && (
                <p className="mt-2 text-[13px] text-warning">Llegaste al máximo de {MAX_IDS}. Quitá alguno para agregar otro.</p>
              )}
            </div>
            {candidates.length === 0 ? (
              <p className="border-t border-line px-4 py-4 text-sm text-muted md:px-5" aria-live="polite">
                {needle ? 'Ningún producto publicado coincide con la búsqueda.' : 'Todos los productos publicados ya están destacados.'}
              </p>
            ) : (
              <ul className="divide-y divide-line border-t border-line" aria-live="polite">
                {candidates.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => add(p)}
                      disabled={list.length >= MAX_IDS}
                      className="flex w-full items-center gap-3 px-3 py-2 min-h-[56px] text-left hover:bg-cream transition-colors duration-150 disabled:opacity-50 md:px-4"
                    >
                      <Thumb src={p.image} size={40} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{p.name}</span>
                        <span className="flex items-center gap-2 text-[13px] text-muted">
                          <span className="truncate">{categoryLabel(p._topKey, p._subKey)} · {formatARS(p.price)}</span>
                          {p.stock <= 0 && <Badge tone="danger">Sin stock</Badge>}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-brand-dark">
                        <Plus className="w-4 h-4" aria-hidden /> Agregar
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Panel title="Así se ve en la home" className="lg:sticky lg:top-6">
          <div className="p-4">
            {preview.length === 0 ? (
              <p className="text-sm text-muted">
                {list.length
                  ? 'Ninguno de estos se puede mostrar (ocultos o sin stock): la sección no aparece en la home.'
                  : 'Si guardás sin destacados, la home vuelve a mostrar 3 productos automáticos.'}
              </p>
            ) : (
              <>
                <p className="mb-3 text-center font-serif text-lg text-ink">Productos destacados</p>
                <div
                  className={cn(
                    'mx-auto grid gap-2',
                    preview.length === 1 ? 'max-w-[34%] grid-cols-1' : preview.length === 2 ? 'max-w-[67%] grid-cols-2' : 'grid-cols-3',
                  )}
                >
                  {preview.map((p) => <MiniCard key={p.id} p={p} />)}
                </div>
                <p className="mt-3 text-[13px] text-muted">
                  Vista de computadora. En el celular van uno debajo del otro.
                  {list.length === 0 && ' Son los automáticos: elegí los tuyos para cambiarlos.'}
                </p>
              </>
            )}
          </div>
        </Panel>
      </div>

      {/* Barra de guardado: arriba de los tabs del shell en mobile */}
      <div className="h-20" aria-hidden />
      <div className="fixed inset-x-0 z-20 bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] lg:bottom-6 lg:pl-60 px-3 pointer-events-none">
        <div
          role="region"
          aria-label="Guardar destacados"
          className="pointer-events-auto mx-auto flex max-w-2xl items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 shadow-[0_12px_32px_-8px_rgba(28,28,28,0.3)]"
        >
          <p className="mr-auto px-1 text-sm text-muted" aria-live="polite">
            {dirty ? <span className="font-medium text-ink">Cambios sin guardar</span> : 'Sin cambios'}
          </p>
          <Button variant="ghost" disabled={!dirty || saving} onClick={() => setList(state.items)}>Descartar</Button>
          <Button variant="primary" disabled={!dirty} loading={saving} onClick={save}>Guardar orden</Button>
        </div>
      </div>
    </>
  );
}

function MiniCard({ p }: { p: FlatProduct }) {
  const src = imageSrc(p.image);
  return (
    <div className="relative overflow-hidden rounded-lg bg-brand" style={{ aspectRatio: '3/4' }}>
      {src && <Image src={src} alt="" fill sizes="110px" className="object-cover" unoptimized={!src.startsWith('/')} />}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-1.5">
        <p className="line-clamp-2 text-[11px] font-medium leading-tight text-white">{p.name}</p>
        <p className="text-[10px] text-white/70">{formatARS(p.price)}</p>
      </div>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start" aria-busy>
      <Panel title="Destacados">
        <div className="divide-y divide-line">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-3">
              <Skeleton className="h-8 w-6" />
              <Skeleton className="h-11 w-11 shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-full max-w-[200px]" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="hidden sm:block h-9 w-28" />
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Así se ve en la home">
        <div className="grid grid-cols-3 gap-2 p-4">
          {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="aspect-[3/4] w-full" />)}
        </div>
      </Panel>
    </div>
  );
}
