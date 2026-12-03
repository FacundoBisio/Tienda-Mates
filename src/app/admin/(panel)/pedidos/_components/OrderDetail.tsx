'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ImageOff, MessageCircle, Trash2, TriangleAlert } from 'lucide-react';
import type { Order, OrderCustomer, OrderStatus } from '@/types';
import { waLink } from '@/lib/pure';
import { api, ApiError, notify } from '../../../_lib/api';
import { formatARS, formatDate, ORDER_STATUS_LABELS } from '../../../_lib/format';
import { Badge, Button, ConfirmDialog, Dialog, Input, OrderStatusBadge, Textarea, type ButtonProps } from '../../../_components/ui';

type Shortage = { productId: string; name: string; requested: number; available: number };
type Action = { label: string; to: OrderStatus; variant: ButtonProps['variant']; confirm?: boolean };

const ACTIONS: Record<OrderStatus, Action[]> = {
  pendiente: [
    { label: 'Cancelar', to: 'cancelado', variant: 'ghost', confirm: true },
    { label: 'Confirmar', to: 'confirmado', variant: 'primary' },
  ],
  confirmado: [
    { label: 'Volver a pendiente', to: 'pendiente', variant: 'ghost' },
    { label: 'Cancelar', to: 'cancelado', variant: 'secondary', confirm: true },
    { label: 'Marcar entregado', to: 'entregado', variant: 'primary' },
  ],
  entregado: [{ label: 'Volver a confirmado', to: 'confirmado', variant: 'secondary' }],
  cancelado: [{ label: 'Reabrir como pendiente', to: 'pendiente', variant: 'secondary' }],
};

export default function OrderDetail({
  order, onClose, onChange, onDelete, discountDefault,
}: {
  order: Order | null;
  onClose: () => void;
  onChange: (o: Order) => void;
  onDelete: (id: string) => void;
  discountDefault: boolean;
}) {
  const [note, setNote] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [shortages, setShortages] = useState<Shortage[] | null>(null);
  const [confirming, setConfirming] = useState<Action | null>(null);
  // Si el pedido no descontó: ¿descontar al confirmar/entregar? Si ya descontó: ¿devolver al cancelar/volver a pendiente?
  const [moveStock, setMoveStock] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [restock, setRestock] = useState(true);

  // Al abrir otro pedido se resetea el estado local del panel.
  const id = order?.id;
  useEffect(() => {
    setNote(order?.note ?? '');
    setName(order?.customer?.name ?? '');
    setPhone(order?.customer?.phone ?? '');
    setShortages(null);
    setConfirming(null);
    setMoveStock(order?.stockApplied ? true : discountDefault);
    setDeleting(false);
    setRestock(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function patch(body: { status?: OrderStatus; note?: string; customer?: OrderCustomer; skipStock?: boolean }, key: string) {
    if (!order) return;
    setBusy(key);
    setShortages(null);
    try {
      const d = await api<{ order: Order }>(`/api/admin/orders/${encodeURIComponent(order.id)}`, { method: 'PATCH', body });
      onChange(d.order);
      notify.ok(body.status ? `Pedido ${ORDER_STATUS_LABELS[body.status].toLowerCase()}` : body.customer ? 'Cliente guardado' : 'Nota guardada');
    } catch (e) {
      const data = e instanceof ApiError ? (e.data as { shortages?: Shortage[] } | undefined) : undefined;
      if (e instanceof ApiError && e.status === 409 && data?.shortages?.length) setShortages(data.shortages);
      else notify.error(e);
    } finally {
      setBusy(null);
      setConfirming(null);
    }
  }

  async function remove() {
    if (!order) return;
    setBusy('delete');
    try {
      await api(`/api/admin/orders/${encodeURIComponent(order.id)}?restock=${order.stockApplied && restock ? 1 : 0}`, { method: 'DELETE' });
      notify.ok(`Pedido ${order.id} eliminado`);
      onDelete(order.id);
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(null);
      setDeleting(false);
    }
  }

  const changeStatus = (to: OrderStatus) => patch({ status: to, skipStock: !moveStock }, to);
  const units = order?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;

  return (
    <>
      <Dialog
        open={!!order}
        onClose={onClose}
        side="right"
        title={order ? `Pedido ${order.id}` : 'Pedido'}
        description={order && (
          <span className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} />
            {order.source === 'admin' && <Badge>Cargado a mano</Badge>}
            <span>{formatDate(order.createdAt)}</span>
          </span>
        )}
        footer={order && ACTIONS[order.status].map((a) => (
          <Button
            key={a.to}
            variant={a.variant}
            loading={busy === a.to}
            disabled={!!busy}
            onClick={() => (a.confirm ? setConfirming(a) : changeStatus(a.to))}
            className="flex-1 sm:flex-none"
          >
            {a.label}
          </Button>
        ))}
      >
        {order && (
          <div className="space-y-6">
            {order.status !== 'entregado' && (
              <label className="flex min-h-[44px] items-start gap-3 rounded-lg border border-line bg-cream px-3 py-2.5 text-sm text-ink">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 shrink-0 accent-brand-dark"
                  checked={moveStock}
                  onChange={(e) => setMoveStock(e.target.checked)}
                />
                <span>
                  {order.stockApplied ? 'Devolver el stock si lo cancelás o volvés a pendiente' : 'Descontar stock al confirmar'}
                  <span className="block text-[13px] text-muted">
                    {order.stockApplied ? 'Este pedido ya descontó stock.' : 'Destildalo si el stock de estos productos no está al día.'}
                  </span>
                </span>
              </label>
            )}

            {shortages && (
              <div role="alert" className="rounded-lg border border-danger/30 bg-danger-wash p-3 text-sm">
                <p className="flex items-center gap-2 font-medium text-danger">
                  <TriangleAlert className="w-4 h-4 shrink-0" aria-hidden /> No alcanza el stock para confirmar
                </p>
                <ul className="mt-2 space-y-1.5">
                  {shortages.map((s) => (
                    <li key={s.productId} className="flex flex-wrap items-baseline justify-between gap-x-3 text-ink">
                      <Link href={`/admin/productos?q=${encodeURIComponent(s.name)}`} className="font-medium underline underline-offset-2 hover:text-brand-dark">
                        {s.name}
                      </Link>
                      <span className="text-[13px] text-muted">pide {s.requested}, hay {s.available}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[13px] text-muted">Actualizá el stock del producto o ajustá el pedido con el cliente.</p>
              </div>
            )}

            <section>
              <h3 className="text-[15px] font-semibold text-ink">
                {units} {units === 1 ? 'producto' : 'productos'}
              </h3>
              <ul className="mt-2 divide-y divide-line">
                {order.items.map((i) => (
                  <li key={i.productId} className="flex items-center gap-3 py-3">
                    {i.image ? (
                      // eslint-disable-next-line @next/next/no-img-element -- miniatura chica, no vale la pena next/image
                      <img src={i.image} alt="" className="w-12 h-12 shrink-0 rounded-md border border-line object-cover bg-cream" />
                    ) : (
                      <span className="flex w-12 h-12 shrink-0 items-center justify-center rounded-md bg-cream-100 text-muted">
                        <ImageOff className="w-4 h-4" aria-hidden />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink">{i.name}</p>
                      <p className="text-[13px] text-muted">{i.quantity} × {formatARS(i.price)}</p>
                    </div>
                    <span className="text-sm font-medium text-ink">{formatARS(i.price * i.quantity)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-baseline justify-between border-t border-line pt-3">
                <span className="text-sm font-medium text-ink">Total</span>
                <span className="text-lg font-semibold text-ink">{formatARS(order.total)}</span>
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="text-[15px] font-semibold text-ink">Cliente</h3>
              {order.customer?.delivery && (
                <p className="text-sm text-ink">
                  {order.customer.delivery === 'retiro' ? 'Retira en persona' : `Envío a ${order.customer.city ?? '—'}`}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Nombre" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="off" />
                <Input label="Teléfono" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} autoComplete="off" />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  size="sm"
                  onClick={() => patch({ customer: { ...order.customer, name: name.trim(), phone: phone.trim() } }, 'customer')}
                  loading={busy === 'customer'}
                  disabled={!!busy || (name.trim() === (order.customer?.name ?? '') && phone.trim() === (order.customer?.phone ?? ''))}
                >
                  Guardar cliente
                </Button>
                {order.customer?.phone && (
                  <a
                    href={waLink(order.customer.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-brand-dark underline underline-offset-2 hover:text-brand-contrast"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden /> Escribir por WhatsApp
                  </a>
                )}
              </div>
            </section>

            <section className="space-y-2">
              <Textarea
                label="Nota interna"
                hint="Sólo la ves vos: datos de entrega, forma de pago, etc."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={1000}
              />
              <Button
                size="sm"
                onClick={() => patch({ note }, 'note')}
                loading={busy === 'note'}
                disabled={!!busy || note === (order.note ?? '')}
              >
                Guardar nota
              </Button>
            </section>

            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
              <dt className="text-muted">Creado</dt>
              <dd className="text-ink">{formatDate(order.createdAt)}</dd>
              <dt className="text-muted">Última actualización</dt>
              <dd className="text-ink">{formatDate(order.updatedAt)}</dd>
              <dt className="text-muted">Stock</dt>
              <dd className="text-ink">{order.stockApplied ? 'Descontado' : 'Sin descontar'}</dd>
            </dl>

            <div className="border-t border-line pt-4">
              <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-wash" onClick={() => setDeleting(true)} disabled={!!busy}>
                <Trash2 className="w-4 h-4" aria-hidden /> Eliminar pedido
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={!!confirming}
        title={`¿Cancelar el pedido ${order?.id ?? ''}?`}
        body={order?.stockApplied && moveStock
          ? 'El stock que se había descontado vuelve a quedar disponible. Podés reabrirlo después.'
          : 'El pedido queda como cancelado, sin tocar el stock. Podés reabrirlo después.'}
        confirmLabel="Sí, cancelar pedido"
        tone="danger"
        loading={busy === 'cancelado'}
        onConfirm={() => confirming && changeStatus(confirming.to)}
        onCancel={() => setConfirming(null)}
      />

      <ConfirmDialog
        open={deleting}
        title={`¿Eliminar el pedido ${order?.id ?? ''}?`}
        body={
          <div className="space-y-3">
            <p>Se borra para siempre del listado y de las ventas del mes. No se puede deshacer.</p>
            {order?.stockApplied && (
              <label className="flex items-start gap-3 text-ink">
                <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-brand-dark" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
                <span>Devolver al stock las {units} {units === 1 ? 'unidad' : 'unidades'} que descontó</span>
              </label>
            )}
          </div>
        }
        confirmLabel="Sí, eliminar"
        cancelLabel="No, volver"
        tone="danger"
        loading={busy === 'delete'}
        onConfirm={remove}
        onCancel={() => setDeleting(false)}
      />
    </>
  );
}
