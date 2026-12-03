'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ArrowRight, Bell, ClipboardList, Download, ExternalLink, MessageSquareText, Percent, Plus, CircleCheck,
} from 'lucide-react';
import type { Order, Review, StoreSettings } from '@/types';
import type { FlatProduct } from '@/lib/productsDb';
import { api, notify } from '../_lib/api';
import { waLink } from '@/lib/pure';
import { MAX_FEATURED } from '@/lib/pure';
import { useIsoLayoutEffect } from '@/lib/viewTransition';
import { formatARS, formatDate, stockState } from '../_lib/format';
import { Button, PageHeader, Panel, Skeleton, cn } from '../_components/ui';

type Load<T> = { data?: T; error?: string };
type Loaded<T> = Load<T> & { reload: () => void };

/** Cada bloque carga por separado: si un fetch falla, el resto del resumen sigue andando. */
function useLoad<T>(url: string) {
  const [state, setState] = useState<Load<T>>({});
  const load = useCallback(() => {
    setState({});
    api<T>(url)
      .then((data) => setState({ data }))
      .catch((e: Error) => setState({ error: e.message }));
  }, [url]);
  useEffect(load, [load]);
  return { ...state, reload: load };
}

const btnLink =
  'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg text-sm font-medium whitespace-nowrap transition-colors duration-150';
const btnSecondary = cn(btnLink, 'bg-white text-ink border border-line hover:border-brand hover:bg-cream');

export default function ResumenPage() {
  const products = useLoad<{ products: FlatProduct[] }>('/api/admin/products');
  const orders = useLoad<{ orders: Order[] }>('/api/admin/orders');
  const settings = useLoad<{ settings: StoreSettings }>('/api/admin/settings');
  const reviews = useLoad<{ reviews: Review[] }>('/api/admin/reviews?status=pending');
  const featured = useLoad<FeaturedState>('/api/admin/featured');
  const waitlist = useLoad<{ groups: WaitGroup[] }>('/api/admin/waitlist');

  const threshold = settings.data?.settings.lowStockThreshold ?? 2;

  // Entrada escalonada sólo al llegar desde el login; en la navegación interna no (herramienta de trabajo)
  const [intro, setIntro] = useState(false);
  useIsoLayoutEffect(() => {
    if (sessionStorage.getItem('ff-admin-intro')) {
      sessionStorage.removeItem('ff-admin-intro');
      setIntro(true);
    }
  }, []);

  return (
    <div className={intro ? 'admin-intro' : undefined}>
      <PageHeader
        title="Resumen"
        description="Lo que tenés pendiente hoy y cómo está el catálogo."
        actions={
          <>
            <Link href="/admin/productos?nuevo=1" className={cn(btnLink, 'bg-brand-dark text-white hover:bg-brand-contrast')}>
              <Plus className="w-4 h-4" aria-hidden /> Nuevo producto
            </Link>
            <Link href="/admin/productos/precios" className={btnSecondary}>
              <Percent className="w-4 h-4" aria-hidden /> Ajustar precios
            </Link>
            <a href="/api/admin/products/export" className={btnSecondary}>
              <Download className="w-4 h-4" aria-hidden /> Exportar CSV
            </a>
            <a href="/" target="_blank" rel="noreferrer" className={btnSecondary}>
              <ExternalLink className="w-4 h-4" aria-hidden /> Ver tienda
            </a>
          </>
        }
      />

      <div className="space-y-6">
        <PendingWork orders={orders} reviews={reviews} />
        <Waitlist waitlist={waitlist} />

        <div className="grid gap-6 lg:grid-cols-[3fr_2fr] lg:items-start">
          <Inventory products={products} threshold={threshold} />
          <div className="space-y-6">
            <MonthSales orders={orders} />
            <CatalogQuality products={products} />
            <HomeFeatured featured={featured} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Lo accionable ─────────────────────────────────────── */

function PendingWork({
  orders, reviews,
}: {
  orders: Loaded<{ orders: Order[] }>;
  reviews: Loaded<{ reviews: Review[] }>;
}) {
  const pending = orders.data?.orders.filter((o) => o.status === 'pendiente') ?? [];
  const reviewCount = reviews.data?.reviews.length ?? 0;

  return (
    <Panel>
      <div className="p-4 md:p-6">
        <div className="flex items-start gap-3">
          <ClipboardList className="mt-1 w-6 h-6 shrink-0 text-brand-dark" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold text-ink">Pedidos para confirmar</h2>
            {orders.error ? (
              <BlockError message={orders.error} onRetry={orders.reload} />
            ) : !orders.data ? (
              <div className="mt-3 space-y-3" aria-busy>
                <Skeleton className="h-9 w-40" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : pending.length === 0 ? (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                <CircleCheck className="w-4 h-4 text-success" aria-hidden /> No hay pedidos pendientes. Todo al día.
              </p>
            ) : (
              <>
                <p className="mt-1 text-3xl font-semibold tracking-tight text-ink">
                  {pending.length} <span className="text-base font-normal text-muted">{pending.length === 1 ? 'pendiente' : 'pendientes'}</span>
                </p>
                <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
                  {pending.slice(0, 3).map((o) => (
                    <li key={o.id}>
                      <Link
                        href={`/admin/pedidos?status=pendiente&id=${encodeURIComponent(o.id)}`}
                        className="flex items-center gap-3 px-3 min-h-[52px] text-sm hover:bg-cream transition-colors duration-150"
                      >
                        <span className="font-medium text-ink">{o.id}</span>
                        <span className="text-[13px] text-muted">{formatDate(o.createdAt)}</span>
                        <span className="ml-auto font-medium text-ink">{formatARS(o.total)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link href="/admin/pedidos?status=pendiente" className="mt-3 inline-flex items-center gap-1 min-h-[44px] text-sm font-medium text-brand-dark hover:underline">
                  Ver todos los pendientes <ArrowRight className="w-4 h-4" aria-hidden />
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {reviewCount > 0 && (
        <Link
          href="/admin/resenas?status=pending"
          className="flex items-center gap-3 border-t border-line px-4 md:px-6 min-h-[56px] text-sm hover:bg-cream transition-colors duration-150"
        >
          <MessageSquareText className="w-5 h-5 shrink-0 text-brand-dark" aria-hidden />
          <span className="text-ink">
            <span className="font-semibold">{reviewCount}</span> {reviewCount === 1 ? 'reseña espera' : 'reseñas esperan'} moderación
          </span>
          <ArrowRight className="ml-auto w-4 h-4 text-muted" aria-hidden />
        </Link>
      )}
    </Panel>
  );
}

/* ── Avisame cuando vuelva ─────────────────────────────── */

type WaitGroup = { productId: string; name: string; href: string; stock: number; phones: string[] };

function Waitlist({ waitlist }: { waitlist: Loaded<{ groups: WaitGroup[] }> }) {
  const [busy, setBusy] = useState('');
  const groups = waitlist.data?.groups ?? [];
  if (!groups.length) return null; // sin interesados (o error de carga): no ocupa lugar

  async function clear(productId: string) {
    setBusy(productId);
    try {
      await api(`/api/admin/waitlist?productId=${encodeURIComponent(productId)}`, { method: 'DELETE' });
      notify.ok('Lista borrada');
      waitlist.reload();
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy('');
    }
  }

  return (
    <Panel>
      <div className="p-4 md:p-6">
        <div className="flex items-start gap-3">
          <Bell className="mt-1 w-6 h-6 shrink-0 text-brand-dark" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold text-ink">Esperan que vuelva</h2>
            <p className="mt-0.5 text-[13px] text-muted">Clientes que pidieron aviso en productos sin stock. Cuando repongas, tocá cada número para escribirles.</p>
            <ul className="mt-4 space-y-3">
              {groups.map((g) => {
                const msg = encodeURIComponent(`¡Hola! Te escribimos de FFMates: volvió a entrar ${g.name}. https://tienda-mates.vercel.app/producto/${g.href}`);
                return (
                  <li key={g.productId} className="rounded-lg border border-line p-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-medium text-ink">{g.name}</span>
                      <span className={cn('text-[13px]', g.stock > 0 ? 'text-success' : 'text-muted')}>
                        {g.stock > 0 ? `Ya hay stock (${g.stock})` : 'Sin stock'}
                      </span>
                      <Button size="sm" variant="ghost" className="ml-auto" loading={busy === g.productId} disabled={!!busy} onClick={() => clear(g.productId)}>
                        Ya avisé, borrar lista
                      </Button>
                    </div>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {g.phones.map((p) => (
                        <li key={p}>
                          <a
                            href={`${waLink(p)}?text=${msg}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center rounded-lg border border-line px-3 text-sm text-brand-dark hover:border-brand hover:bg-cream"
                          >
                            {p}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </Panel>
  );
}

/* ── Inventario ────────────────────────────────────────── */

function Inventory({ products, threshold }: { products: Loaded<{ products: FlatProduct[] }>; threshold: number }) {
  if (products.error) {
    return <Panel title="Inventario"><div className="p-4 md:p-5"><BlockError message={products.error} onRetry={products.reload} /></div></Panel>;
  }
  if (!products.data) return <Panel title="Inventario"><DefinitionSkeleton rows={4} /></Panel>;

  const all = products.data.products;
  const published = all.filter((p) => !p.hidden);
  const value = published.reduce((s, p) => s + p.price * Math.max(0, p.stock), 0);
  const units = published.reduce((s, p) => s + Math.max(0, p.stock), 0);
  const out = all.filter((p) => stockState(p.stock, threshold) === 'agotado');
  const low = all.filter((p) => stockState(p.stock, threshold) === 'bajo').sort((a, b) => a.stock - b.stock);

  return (
    <Panel title="Inventario">
      <dl className="divide-y divide-line">
        <Row term="Valor del inventario" hint="Precio × stock de lo publicado">
          {formatARS(value)} <span className="font-normal text-muted">· {units} {units === 1 ? 'unidad' : 'unidades'}</span>
        </Row>
        <Row term="Productos">
          {published.length} publicados <span className="font-normal text-muted">· {all.length - published.length} ocultos</span>
        </Row>
      </dl>
      <StockList title="Agotados" tone="danger" items={out} href="/admin/productos?stock=agotado" />
      <StockList title={`Stock bajo (${threshold} o menos)`} tone="warning" items={low} href="/admin/productos?stock=bajo" />
    </Panel>
  );
}

function StockList({ title, tone, items, href }: { title: string; tone: 'danger' | 'warning'; items: FlatProduct[]; href: string }) {
  return (
    <div className="border-t border-line px-4 py-3 md:px-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-ink">
          {title} <span className={cn('ml-1 font-semibold', tone === 'danger' ? 'text-danger' : 'text-warning')}>{items.length}</span>
        </h3>
        {items.length > 0 && (
          <Link href={href} className="inline-flex items-center gap-1 min-h-[44px] text-[13px] font-medium text-brand-dark hover:underline">
            Ver todos <ArrowRight className="w-3.5 h-3.5" aria-hidden />
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <p className="pb-1 text-[13px] text-muted">Ninguno.</p>
      ) : (
        <ul className="mt-1">
          {items.slice(0, 5).map((p) => (
            <li key={p.id}>
              <Link
                href={`/admin/productos?q=${encodeURIComponent(p.name)}`}
                className="-mx-2 flex items-center gap-3 rounded-md px-2 min-h-[44px] text-sm hover:bg-cream transition-colors duration-150"
              >
                <span className="min-w-0 flex-1 truncate text-ink">{p.name}</span>
                {p.hidden && <span className="text-[13px] text-muted">Oculto</span>}
                <span className={cn('font-medium', tone === 'danger' ? 'text-danger' : 'text-warning')}>
                  {p.stock} u.
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ── Ventas y calidad ──────────────────────────────────── */

function MonthSales({ orders }: { orders: Loaded<{ orders: Order[] }> }) {
  const now = new Date();
  const month = new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(now);
  const sold = orders.data?.orders.filter((o) => {
    const d = new Date(o.createdAt);
    return (o.status === 'confirmado' || o.status === 'entregado')
      && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }) ?? [];

  return (
    <Panel title={`Ventas de ${month}`}>
      {orders.error ? (
        <div className="p-4 md:p-5"><BlockError message={orders.error} onRetry={orders.reload} /></div>
      ) : !orders.data ? (
        <DefinitionSkeleton rows={1} />
      ) : (
        <dl>
          <Row term="Confirmados y entregados">
            {formatARS(sold.reduce((s, o) => s + o.total, 0))}
            <span className="font-normal text-muted"> · {sold.length} {sold.length === 1 ? 'pedido' : 'pedidos'}</span>
          </Row>
        </dl>
      )}
    </Panel>
  );
}

function CatalogQuality({ products }: { products: Loaded<{ products: FlatProduct[] }> }) {
  if (products.error) return null; // el error ya se muestra en Inventario
  if (!products.data) return <Panel title="Calidad del catálogo"><DefinitionSkeleton rows={2} /></Panel>;

  const all = products.data.products;
  const noImage = all.filter((p) => !p.image?.trim()).length;
  const noDesc = all.filter((p) => !p.description?.trim()).length;

  return (
    <Panel
      title="Calidad del catálogo"
      actions={(noImage > 0 || noDesc > 0) && (
        <Link href="/admin/productos?incompletos=1" className="inline-flex items-center gap-1 min-h-[44px] text-[13px] font-medium text-brand-dark hover:underline">
          Completar <ArrowRight className="w-3.5 h-3.5" aria-hidden />
        </Link>
      )}
    >
      <dl className="divide-y divide-line">
        <Row term="Sin imagen">{noImage}</Row>
        <Row term="Sin descripción">{noDesc}</Row>
      </dl>
    </Panel>
  );
}

type FeaturedState = { automatic: boolean; shown: FlatProduct[] };

function HomeFeatured({ featured }: { featured: Loaded<FeaturedState> }) {
  return (
    <Panel>
      {featured.error ? (
        <div className="p-4 md:p-5"><BlockError message={featured.error} onRetry={featured.reload} /></div>
      ) : !featured.data ? (
        <DefinitionSkeleton rows={1} />
      ) : (
        <div className="flex items-center justify-between gap-3 px-4 py-1.5 md:px-5">
          <p className="text-sm text-muted">
            Destacados en la home:{' '}
            <span className="font-semibold text-ink">
              {featured.data.automatic ? `${featured.data.shown.length} automáticos` : `${featured.data.shown.length} de ${MAX_FEATURED}`}
            </span>
          </p>
          <Link href="/admin/productos/destacados" className="inline-flex items-center gap-1 min-h-[44px] text-[13px] font-medium text-brand-dark hover:underline">
            Editar <ArrowRight className="w-3.5 h-3.5" aria-hidden />
          </Link>
        </div>
      )}
    </Panel>
  );
}

/* ── Piezas ────────────────────────────────────────────── */

function Row({ term, hint, children }: { term: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-3 md:px-5">
      <dt className="text-sm text-muted">
        {term}
        {hint && <span className="block text-[13px]">{hint}</span>}
      </dt>
      <dd className="text-sm font-semibold text-ink">{children}</dd>
    </div>
  );
}

function DefinitionSkeleton({ rows }: { rows: number }) {
  return (
    <div className="divide-y divide-line" aria-busy>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center justify-between px-4 py-3.5 md:px-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-24" />
        </div>
      ))}
    </div>
  );
}

function BlockError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mt-1 flex flex-wrap items-center gap-3 text-sm text-danger">
      <span>No se pudo cargar: {message}</span>
      <Button size="sm" onClick={onRetry}>Reintentar</Button>
    </div>
  );
}
