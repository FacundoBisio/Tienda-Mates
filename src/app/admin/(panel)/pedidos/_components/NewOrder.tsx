'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageOff, Minus, Plus, Search, Trash2, TriangleAlert } from 'lucide-react';
import type { Order, Product } from '@/types';
import { orderTotal } from '@/lib/pure';
import { api, ApiError, notify } from '../../../_lib/api';
import { fold, formatARS } from '../../../_lib/format';
import { Button, ConfirmDialog, Dialog, IconButton, Input, Skeleton, Textarea, cn } from '../../../_components/ui';

type NewStatus = 'pendiente' | 'confirmado' | 'entregado';
type Line = { product: Product; quantity: number; price: string };
type Shortage = { productId: string; name: string; requested: number; available: number };

const STATUSES: { key: NewStatus; label: string; hint?: string }[] = [
  { key: 'pendiente', label: 'Pendiente' },
  { key: 'confirmado', label: 'Confirmado' },
  { key: 'entregado', label: 'Entregado' },
];

const clampQty = (n: number) => Math.min(99, Math.max(1, Math.round(n) || 1));
const parsePrice = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

function Thumb({ src }: { src?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- miniatura chica, no vale la pena next/image
    <img src={src} alt="" className="w-10 h-10 shrink-0 rounded-md border border-line object-cover bg-cream" />
  ) : (
    <span className="flex w-10 h-10 shrink-0 items-center justify-center rounded-md bg-cream-100 text-muted">
      <ImageOff className="w-4 h-4" aria-hidden />
    </span>
  );
}

export default function NewOrder({
  open, onClose, onCreated, discountDefault,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (o: Order) => void;
  discountDefault: boolean;
}) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<NewStatus>('confirmado');
  const [discount, setDiscount] = useState(discountDefault);
  // El ajuste llega async: al abrir se toma el valor actual
  useEffect(() => { if (open) setDiscount(discountDefault); }, [open, discountDefault]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [shortages, setShortages] = useState<Shortage[] | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  function loadProducts() {
    setLoadError(null);
    api<{ products: Product[] }>('/api/admin/products')
      .then((d) => setProducts(d.products))
      .catch((e: Error) => setLoadError(e.message));
  }

  useEffect(() => {
    if (!open) return;
    if (!products) loadProducts();
    // rAF: el Dialog hace showModal en su efecto (después de este) y movería el foco al botón Cerrar
    const raf = requestAnimationFrame(() => nameRef.current?.focus());
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const consumes = status !== 'pendiente' && discount;

  const results = useMemo(() => {
    const term = fold(q.trim());
    if (!term || !products) return [];
    return products.filter((p) => fold(p.name).includes(term)).slice(0, 8);
  }, [q, products]);

  const parsed = lines.map((l) => ({ ...l, unit: parsePrice(l.price) }));
  const invalidPrice = parsed.some((l) => !Number.isFinite(l.unit) || l.unit < 0);
  const total = orderTotal(parsed.map((l) => ({ price: Number.isFinite(l.unit) ? l.unit : 0, quantity: l.quantity })));

  function reset() {
    setQ(''); setLines([]); setName(''); setPhone(''); setStatus('confirmado'); setDiscount(discountDefault); setNote(''); setShortages(null);
    // Se recargan al reabrir para tener el stock al día
    setProducts(null);
  }

  function requestClose() {
    if (busy) return;
    if (lines.length) setDiscarding(true);
    else { reset(); onClose(); }
  }

  function add(p: Product) {
    setLines((prev) => (prev.some((l) => l.product.id === p.id)
      ? prev.map((l) => (l.product.id === p.id ? { ...l, quantity: clampQty(l.quantity + 1) } : l))
      : [...prev, { product: p, quantity: 1, price: String(p.price) }]));
    setQ('');
    searchRef.current?.focus();
  }

  function update(id: string, patch: Partial<Line>) {
    setLines((prev) => prev.map((l) => (l.product.id === id ? { ...l, ...patch } : l)));
  }

  async function submit() {
    if (invalidPrice) return notify.error(new Error('Revisá los precios: tienen que ser números de 0 en adelante.'));
    setBusy(true);
    setShortages(null);
    try {
      const customer = { name: name.trim(), phone: phone.trim() };
      const d = await api<{ order: Order }>('/api/admin/orders', {
        method: 'POST',
        body: {
          // Sólo se manda el precio si es especial: si no, vale el de la tienda al momento de guardar
          items: parsed.map((l) => ({ id: l.product.id, quantity: l.quantity, ...(l.unit !== l.product.price && { price: l.unit }) })),
          ...((customer.name || customer.phone) && { customer }),
          ...(note.trim() && { note: note.trim() }),
          status,
          skipStock: !discount,
        },
      });
      notify.ok(`Pedido ${d.order.id} creado`);
      reset();
      onCreated(d.order);
    } catch (e) {
      const data = e instanceof ApiError ? (e.data as { shortages?: Shortage[] } | undefined) : undefined;
      if (e instanceof ApiError && e.status === 409 && data?.shortages?.length) {
        const avail = new Map(data.shortages.map((s) => [s.productId, s.available]));
        // Se actualiza el stock conocido para que cada línea muestre cuánto hay
        setLines((prev) => prev.map((l) => (avail.has(l.product.id) ? { ...l, product: { ...l.product, stock: avail.get(l.product.id)! } } : l)));
        setShortages(data.shortages);
      } else notify.error(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={requestClose}
        side="right"
        title="Nuevo pedido"
        description="Para ventas por Instagram, en persona o por WhatsApp directo."
        footer={
          <div className="flex w-full flex-wrap items-center gap-3">
            <div className="mr-auto">
              <p className="text-[13px] text-muted">Total</p>
              <p className="text-2xl font-semibold tabular-nums text-ink" aria-live="polite">{formatARS(total)}</p>
            </div>
            <Button variant="ghost" onClick={requestClose} disabled={busy}>Cancelar</Button>
            <Button variant="primary" onClick={submit} loading={busy} disabled={!lines.length}>Crear pedido</Button>
          </div>
        }
      >
        <div className="space-y-6">
          <section className="space-y-3">
            <h3 className="text-[15px] font-semibold text-ink">Cliente</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input ref={nameRef} label="Nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" />
              <Input
                label="Teléfono"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={30}
                pattern="[0-9 +()\-]*"
                autoComplete="off"
              />
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-[15px] font-semibold text-ink">Productos</h3>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" aria-hidden />
              <input
                ref={searchRef}
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar producto por nombre"
                aria-label="Buscar producto para agregar"
                disabled={!products}
                className="w-full h-11 md:h-10 rounded-lg border border-line bg-white pl-9 pr-3 text-base md:text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none disabled:bg-cream-100"
              />
            </div>

            {loadError ? (
              <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-danger">
                No se pudieron cargar los productos: {loadError}
                <Button size="sm" onClick={loadProducts}>Reintentar</Button>
              </div>
            ) : !products ? (
              <div className="space-y-2" aria-busy>
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : q.trim() && (
              <ul className="rounded-lg border border-line divide-y divide-line" aria-label="Resultados">
                {results.length === 0 && <li className="px-3 py-3 text-sm text-muted">Ningún producto coincide con “{q.trim()}”.</li>}
                {results.map((p) => {
                  const out = p.stock <= 0;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => add(p)}
                        disabled={out && consumes}
                        className="flex w-full min-h-[44px] items-center gap-3 px-3 py-2 text-left hover:bg-cream transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                      >
                        <Thumb src={p.image} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink">{p.name}</span>
                          <span className={cn('block text-[13px]', out ? 'text-danger' : 'text-muted')}>
                            {out ? (consumes ? 'Sin stock' : 'Sin stock: queda pendiente, no se descuenta') : `${p.stock} en stock`}
                            {p.hidden && ' · Oculto en la tienda'}
                          </span>
                        </span>
                        <span className="text-sm font-medium text-ink">{formatARS(p.price)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {shortages && (
              <div role="alert" className="rounded-lg border border-danger/30 bg-danger-wash p-3 text-sm">
                <p className="flex items-center gap-2 font-medium text-danger">
                  <TriangleAlert className="w-4 h-4 shrink-0" aria-hidden /> No alcanza el stock
                </p>
                <p className="mt-1 text-[13px] text-ink">Ajustá las cantidades marcadas o crealo como Pendiente.</p>
              </div>
            )}

            {lines.length === 0 ? (
              <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-muted">
                Buscá un producto y tocalo para agregarlo al pedido.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {parsed.map((l) => {
                  const p = l.product;
                  const special = Number.isFinite(l.unit) && l.unit !== p.price;
                  const over = consumes && l.quantity > p.stock;
                  return (
                    <li key={p.id} className="py-3 space-y-2">
                      <div className="flex items-center gap-3">
                        <Thumb src={p.image} />
                        <p className="min-w-0 flex-1 text-sm font-medium text-ink">{p.name}</p>
                        <IconButton aria-label={`Quitar ${p.name}`} onClick={() => setLines((prev) => prev.filter((x) => x.product.id !== p.id))} className="w-11 h-11 hover:text-danger">
                          <Trash2 className="w-4 h-4" aria-hidden />
                        </IconButton>
                      </div>
                      <div className="flex flex-wrap items-end gap-3">
                        <div role="group" aria-label={`Cantidad de ${p.name}`} className="flex items-center">
                          <IconButton aria-label="Restar uno" onClick={() => update(p.id, { quantity: clampQty(l.quantity - 1) })} disabled={l.quantity <= 1} className="w-11 h-11 border border-line rounded-r-none">
                            <Minus className="w-4 h-4" aria-hidden />
                          </IconButton>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={99}
                            value={l.quantity}
                            onChange={(e) => update(p.id, { quantity: clampQty(Number(e.target.value)) })}
                            aria-label={`Cantidad de ${p.name}`}
                            className="h-11 w-14 border-y border-line bg-white text-center text-base md:text-sm text-ink focus:border-brand focus:outline-none"
                          />
                          <IconButton aria-label="Sumar uno" onClick={() => update(p.id, { quantity: clampQty(l.quantity + 1) })} disabled={l.quantity >= 99} className="w-11 h-11 border border-line rounded-l-none">
                            <Plus className="w-4 h-4" aria-hidden />
                          </IconButton>
                        </div>
                        <Input
                          label="Precio unitario"
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="any"
                          value={l.price}
                          onChange={(e) => update(p.id, { price: e.target.value })}
                          error={Number.isFinite(l.unit) && l.unit >= 0 ? undefined : 'Precio inválido'}
                          className="w-32"
                        />
                        <span className="ml-auto pb-2.5 text-sm font-medium text-ink">
                          {formatARS((Number.isFinite(l.unit) ? l.unit : 0) * l.quantity)}
                        </span>
                      </div>
                      {special && (
                        <p className="text-[13px] text-brand-dark">
                          Precio especial · <s className="text-muted">{formatARS(p.price)}</s>
                        </p>
                      )}
                      {over && (
                        <p className="flex items-center gap-1.5 text-[13px] text-danger">
                          <TriangleAlert className="w-3.5 h-3.5 shrink-0" aria-hidden />
                          {p.stock <= 0 ? 'No hay stock' : `Hay ${p.stock} en stock`}: bajá la cantidad o crealo como Pendiente.
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <h3 id="new-order-status" className="text-[15px] font-semibold text-ink">Estado inicial</h3>
            <div role="group" aria-labelledby="new-order-status" className="grid grid-cols-3 gap-1 rounded-lg bg-cream-100 p-1">
              {STATUSES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={status === s.key}
                  onClick={() => setStatus(s.key)}
                  className={cn(
                    'min-h-[44px] rounded-md px-2 py-1.5 text-sm transition-colors duration-150',
                    status === s.key ? 'bg-white font-medium text-ink shadow-sm' : 'text-muted hover:text-ink',
                  )}
                >
                  {s.label}
                  {s.hint && <span className="block text-[11px] leading-tight text-muted">{s.hint}</span>}
                </button>
              ))}
            </div>
            {status !== 'pendiente' && (
              <label className="flex min-h-[44px] items-start gap-3 text-sm text-ink">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-brand-dark" checked={discount} onChange={(e) => setDiscount(e.target.checked)} />
                <span>
                  Descontar stock
                  <span className="block text-[13px] text-muted">Destildalo si el stock de estos productos no está al día.</span>
                </span>
              </label>
            )}
          </section>

          <Textarea
            label="Nota interna"
            hint="Sólo la ves vos: forma de pago, entrega, etc."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
          />
        </div>
      </Dialog>

      <ConfirmDialog
        open={discarding}
        title="¿Descartar este pedido?"
        body="Se pierden los productos y datos que cargaste."
        confirmLabel="Descartar"
        cancelLabel="Seguir editando"
        tone="danger"
        onConfirm={() => { setDiscarding(false); reset(); onClose(); }}
        onCancel={() => setDiscarding(false)}
      />
    </>
  );
}
