import { NextResponse } from 'next/server';
import { ORDER_STATUSES, ordersCol, returnStock, takeStock } from '@/lib/ordersDb';
import { revalidateStore } from '@/lib/productsDb';
import { stockAction } from '@/lib/pure';
import { bool, fail, oneOf, orderCustomer, readJson, route, str } from '@/lib/validate';
import type { Order } from '@/types';

export const PATCH = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const { id } = await params;
  const body = await readJson(req);
  const status = body.status === undefined ? undefined : oneOf(body.status, 'El estado', ORDER_STATUSES);
  const note = body.note === undefined ? undefined : str(body.note, 'La nota', 1000);
  const customer = body.customer === undefined ? undefined : orderCustomer(body.customer);
  // skipStock: cambia el estado sin tocar el stock (el stock todavía no se controla bien)
  const skipStock = body.skipStock === undefined ? false : bool(body.skipStock, 'skipStock');
  if (status === undefined && note === undefined && customer === undefined) fail(400, 'No hay cambios para guardar');

  const orders = await ordersCol();
  const order = await orders.findOne({ id: id });
  if (!order) fail(404, 'Pedido no encontrado');

  let stockChanged = false;
  const action = status && !skipStock ? stockAction(order.stockApplied, status) : null;
  if (action === 'apply') {
    // Se toma el flag primero para que dos confirmaciones simultáneas no descuenten dos veces
    const claimed = await orders.updateOne({ id: order.id, stockApplied: false }, { $set: { stockApplied: true } });
    if (claimed.modifiedCount) {
      const shortages = await takeStock(order.items);
      if (shortages.length) {
        await orders.updateOne({ id: order.id }, { $set: { stockApplied: false } });
        const detail = shortages.map((s) => `${s.name} (pedido ${s.requested}, hay ${s.available})`).join(', ');
        fail(409, `No alcanza el stock para confirmar: ${detail}`, { shortages });
      }
      stockChanged = true;
    }
  } else if (action === 'restore') {
    const claimed = await orders.updateOne({ id: order.id, stockApplied: true }, { $set: { stockApplied: false } });
    if (claimed.modifiedCount) {
      await returnStock(order.items);
      stockChanged = true;
    }
  }

  const $set: Partial<Order> = { updatedAt: new Date().toISOString() };
  if (status) $set.status = status;
  if (note !== undefined) $set.note = note;
  if (customer !== undefined) $set.customer = customer;
  const updated = await orders.findOneAndUpdate({ id: order.id }, { $set }, { returnDocument: 'after', projection: { _id: 0 } });
  if (stockChanged) revalidateStore();
  return NextResponse.json({ order: updated });
});

// ?restock=1 devuelve al stock lo que el pedido había descontado antes de borrarlo
export const DELETE = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const { id } = await params;
  const restock = req.nextUrl.searchParams.get('restock') === '1';
  const orders = await ordersCol();
  const order = await orders.findOneAndDelete({ id: id });
  if (!order) fail(404, 'Pedido no encontrado');
  if (restock && order.stockApplied) {
    await returnStock(order.items);
    revalidateStore();
  }
  return NextResponse.json({ ok: true });
});
