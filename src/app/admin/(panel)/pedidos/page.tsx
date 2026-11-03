'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronRight, ClipboardList, Plus, Search } from 'lucide-react';
import type { Order, OrderStatus, StoreSettings } from '@/types';
import { api, useSlashFocus } from '../../_lib/api';
import { fold, formatARS, formatDate } from '../../_lib/format';
import { Badge, Button, EmptyState, Kbd, OrderStatusBadge, PageHeader, Panel, Skeleton, cn } from '../../_components/ui';
import NewOrder from './_components/NewOrder';
import OrderDetail from './_components/OrderDetail';

const TABS: { key: OrderStatus | 'todos'; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'pendiente', label: 'Pendientes' },
  { key: 'confirmado', label: 'Confirmados' },
  { key: 'entregado', label: 'Entregados' },
  { key: 'cancelado', label: 'Cancelados' },
];

export default function PedidosPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Pedidos />
    </Suspense>
  );
}

function Pedidos() {
  const router = useRouter();
  const pathname = usePathname() ?? '/admin/pedidos';
  const params = useSearchParams() ?? new URLSearchParams();
  const status = (TABS.some((t) => t.key === params.get('status')) ? params.get('status') : 'todos') as OrderStatus | 'todos';
  const openId = params.get('id');

  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const searchRef = useSlashFocus<HTMLInputElement>();
  const [creating, setCreating] = useState(false);
  const [discountDefault, setDiscountDefault] = useState(true);
  useEffect(() => {
    api<{ settings: StoreSettings }>('/api/admin/settings').then((d) => setDiscountDefault(d.settings.discountStock)).catch(() => {});
  }, []);

  // Atajo "n" para cargar un pedido, salvo que se esté escribiendo o haya un diálogo abierto
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'n' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      setCreating(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const load = useCallback(() => {
    setError(null);
    setOrders(null);
    api<{ orders: Order[] }>('/api/admin/orders')
      .then((d) => setOrders(d.orders))
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = { todos: orders?.length ?? 0 };
    for (const o of orders ?? []) c[o.status] = (c[o.status] ?? 0) + 1;
    return c;
  }, [orders]);

  const visible = useMemo(() => {
    const term = fold(q.trim());
    const digits = q.replace(/\D/g, '');
    return (orders ?? []).filter((o) =>
      (status === 'todos' || o.status === status)
      && (!term
        || fold(o.id).includes(term)
        || o.items.some((i) => fold(i.name).includes(term))
        || fold(o.customer?.name ?? '').includes(term)
        || (!!digits && (o.customer?.phone ?? '').replace(/\D/g, '').includes(digits))),
    );
  }, [orders, status, q]);

  const selected = orders?.find((o) => o.id === openId) ?? null;

  return (
    <>
      <PageHeader
        title="Pedidos"
        description="Confirmá, entregá o cancelá los pedidos, y cargá los que vendés por Instagram o en persona."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)} aria-keyshortcuts="n">
            <Plus className="w-4 h-4" aria-hidden /> Nuevo pedido <span className="hidden md:inline-flex"><Kbd>n</Kbd></span>
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div role="group" aria-label="Filtrar por estado" className="-mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0">
          {TABS.map((t) => {
            const active = status === t.key;
            return (
              <button
                key={t.key}
                type="button"
                aria-pressed={active}
                onClick={() => setParam('status', t.key === 'todos' ? null : t.key)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 h-10 rounded-lg px-3 text-sm transition-colors duration-150',
                  active ? 'bg-brand-dark text-white font-medium' : 'bg-white border border-line text-ink hover:border-brand',
                )}
              >
                {t.label}
                {orders && <span className={cn('text-[13px]', active ? 'text-brand-mist' : 'text-muted')}>{counts[t.key] ?? 0}</span>}
              </button>
            );
          })}
        </div>
        <div className="relative md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" aria-hidden />
          <input
            ref={searchRef}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por número, producto o cliente"
            aria-label="Buscar pedidos por número, producto o cliente"
            className="w-full h-11 md:h-10 rounded-lg border border-line bg-white pl-9 pr-9 text-base md:text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 hidden md:block"><Kbd>/</Kbd></span>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{orders ? `${visible.length} pedidos` : ''}</p>

      {error ? (
        <Panel>
          <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <p className="text-sm text-danger">No se pudieron cargar los pedidos: {error}</p>
            <Button onClick={load}>Reintentar</Button>
          </div>
        </Panel>
      ) : !orders ? (
        <ListSkeleton />
      ) : visible.length === 0 ? (
        <Panel>
          {orders.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="w-8 h-8" />}
              title="Todavía no hay pedidos"
              body="Se registran solos cuando un cliente toca “Finalizar por WhatsApp” en el carrito. Si vendiste por otro lado, cargalo a mano."
              action={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="w-4 h-4" aria-hidden /> Nuevo pedido</Button>}
            />
          ) : (
            <EmptyState
              icon={<Search className="w-8 h-8" />}
              title="Ningún pedido coincide"
              body={q ? 'Probá con otro número, producto o cliente.' : 'No hay pedidos en este estado.'}
              action={q ? <Button onClick={() => setQ('')}>Limpiar búsqueda</Button> : undefined}
            />
          )}
        </Panel>
      ) : (
        <Panel>
          <ul className="divide-y divide-line">
            {visible.map((o) => {
              const units = o.items.reduce((s, i) => s + i.quantity, 0);
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => setParam('id', o.id)}
                    className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-cream transition-colors duration-150 md:grid-cols-[13rem_1fr_7rem_7rem_auto] md:px-5"
                  >
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-medium text-ink">{o.id}</span>
                      {o.source === 'admin' && <Badge>Cargado a mano</Badge>}
                    </span>
                    <span className="justify-self-end md:order-4 md:justify-self-start"><OrderStatusBadge status={o.status} /></span>
                    <span className="text-[13px] text-muted md:order-1">
                      {o.customer?.name && <span className="font-medium text-ink">{o.customer.name} · </span>}
                      {formatDate(o.createdAt)} · {units} {units === 1 ? 'producto' : 'productos'}
                    </span>
                    <span className="justify-self-end font-medium text-ink md:order-2">{formatARS(o.total)}</span>
                    <ChevronRight className="hidden w-4 h-4 text-muted md:block md:order-5" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      <NewOrder
        open={creating}
        onClose={() => setCreating(false)}
        discountDefault={discountDefault}
        onCreated={(o) => {
          setCreating(false);
          setOrders((prev) => (prev ? [o, ...prev] : [o]));
          setParam('id', o.id);
        }}
      />

      <OrderDetail
        order={selected}
        onClose={() => setParam('id', null)}
        onChange={(o) => setOrders((prev) => prev?.map((x) => (x.id === o.id ? o : x)) ?? prev)}
        onDelete={(id) => {
          setOrders((prev) => prev?.filter((x) => x.id !== id) ?? prev);
          setParam('id', null);
        }}
        discountDefault={discountDefault}
      />
    </>
  );
}

function ListSkeleton() {
  return (
    <Panel>
      <div className="divide-y divide-line" aria-busy>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-4 md:px-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-36" />
            <Skeleton className="ml-auto h-4 w-20" />
            <Skeleton className="h-5 w-20" />
          </div>
        ))}
      </div>
    </Panel>
  );
}
