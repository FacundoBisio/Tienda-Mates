import { randomInt } from 'crypto';
import { getDb } from './mongodb';
import { productsCol } from './productsDb';
import { sendLowStockEmail } from './email';
import { getLowStockThreshold } from './storeQueries';
import type { Order, OrderItem, OrderStatus } from '@/types';

export const ORDER_STATUSES: readonly OrderStatus[] = ['pendiente', 'confirmado', 'entregado', 'cancelado'];

export type Shortage = { productId: string; name: string; requested: number; available: number };

export async function ordersCol() {
  await productsCol(); // asegura índices (incluido orders.id único)
  return (await getDb()).collection<Order>('orders');
}

// Descuenta stock item por item de forma atómica; si uno no alcanza, revierte lo ya descontado y devuelve los faltantes.
export async function takeStock(items: OrderItem[]): Promise<Shortage[]> {
  const c = await productsCol();
  const done: OrderItem[] = [];
  for (const it of items) {
    const r = await c.updateOne({ id: it.productId, stock: { $gte: it.quantity } }, { $inc: { stock: -it.quantity } });
    if (r.modifiedCount === 1) {
      done.push(it);
      continue;
    }
    await returnStock(done);
    const docs = await c.find({ id: { $in: items.map((i) => i.productId) } }, { projection: { _id: 0, id: 1, stock: 1 } }).toArray();
    const stockOf = new Map(docs.map((d) => [d.id, d.stock]));
    const short = (i: OrderItem): Shortage => ({
      productId: i.productId,
      name: i.name,
      requested: i.quantity,
      available: stockOf.get(i.productId) ?? 0,
    });
    const shortages = items.filter((i) => (stockOf.get(i.productId) ?? 0) < i.quantity).map(short);
    // Si el stock cambió entre medio, al menos informamos el item que falló
    return shortages.length ? shortages : [short(it)];
  }
  await alertLowStock(items);
  return [];
}

// Mail al dueño con los productos que este descuento dejó en "últimas unidades" o sin stock (sólo al cruzar el umbral)
async function alertLowStock(items: OrderItem[]): Promise<void> {
  try {
    const [threshold, docs] = await Promise.all([
      getLowStockThreshold(),
      (await productsCol()).find({ id: { $in: items.map((i) => i.productId) } }, { projection: { _id: 0, id: 1, name: 1, stock: 1 } }).toArray(),
    ]);
    const taken = new Map(items.map((i) => [i.productId, i.quantity]));
    const low = docs
      .map((d) => ({ name: d.name, stock: Number(d.stock) || 0, before: (Number(d.stock) || 0) + (taken.get(d.id) ?? 0) }))
      .filter((d) => d.stock <= threshold && d.before > threshold);
    await sendLowStockEmail(low);
  } catch (e) {
    console.error('[orders] aviso de stock bajo', e);
  }
}

export async function returnStock(items: OrderItem[]): Promise<void> {
  if (!items.length) return;
  const c = await productsCol();
  await c.bulkWrite(
    items.map((i) => ({ updateOne: { filter: { id: i.productId }, update: { $inc: { stock: i.quantity } } } })),
    { ordered: false }
  );
}

const ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

// Mismo formato que los ids que genera el carrito (FF- + 6 [A-Z0-9]).
export function newOrderId(): string {
  let s = 'FF-';
  for (let i = 0; i < 6; i++) s += ID_CHARS[randomInt(ID_CHARS.length)];
  return s;
}
