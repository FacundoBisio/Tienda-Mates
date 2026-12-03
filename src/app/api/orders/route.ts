import { NextResponse } from 'next/server';
import { sendOrderEmail } from '@/lib/email';
import { ordersCol } from '@/lib/ordersDb';
import { isDupKey, normalize, productsCol } from '@/lib/productsDb';
import { clientIp, limit } from '@/lib/rateLimit';
import { fail, int, orderCustomer, readJson, route, slugId } from '@/lib/validate';
import type { Order, OrderItem } from '@/types';

const ORDER_ID_RE = /^FF-[A-Z0-9]{6}$/;

// Público: lo llama el carrito al tocar "Finalizar por WhatsApp". Precio y nombre salen siempre de la DB.
export const POST = route(async (req) => {
  const rl = await limit(clientIp(req.headers), 'order');
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Hiciste muchos pedidos seguidos. Esperá unos minutos o escribinos por WhatsApp.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfter ?? 600) } }
    );
  }
  const body = await readJson(req);
  if (typeof body.id !== 'string' || !ORDER_ID_RE.test(body.id)) fail(400, 'Id de pedido inválido');
  const id = body.id;
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 30) fail(400, 'El pedido tiene que tener entre 1 y 30 productos');

  // Sin customer: carritos abiertos antes de este cambio (se aceptan igual)
  const customer = body.customer === undefined ? {} : orderCustomer(body.customer);
  if (body.customer !== undefined && (!customer.name || !customer.delivery || (customer.delivery === 'envio' && !customer.city))) {
    fail(400, 'Completá tu nombre, la forma de entrega y la localidad');
  }
  delete customer.phone; // el teléfono lo da WhatsApp

  const qty = new Map<string, number>();
  for (const raw of body.items as unknown[]) {
    const it = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const pid = slugId(it.id, 'El producto');
    qty.set(pid, Math.min(99, (qty.get(pid) ?? 0) + int(it.quantity, 'La cantidad', 1, 99)));
  }

  const orders = await ordersCol();
  const existing = await orders.findOne({ id }, { projection: { _id: 0 } });
  if (existing) return NextResponse.json({ order: existing }); // idempotente: doble tap / reintento

  const products = await (await productsCol())
    .find({ id: { $in: [...qty.keys()] }, hidden: { $ne: true } }, { projection: { _id: 0, id: 1, name: 1, price: 1, image: 1, compareAtPrice: 1, saleEndsAt: 1 } })
    .toArray();
  const items: OrderItem[] = products.map((p) => ({
    productId: p.id,
    name: p.name,
    price: normalize(p).price,
    quantity: qty.get(p.id)!,
    image: p.image,
  }));
  if (!items.length) fail(400, 'Ninguno de los productos del pedido está disponible');

  const now = new Date().toISOString();
  const order: Order = {
    id,
    items,
    total: Math.round(items.reduce((s, i) => s + i.price * i.quantity, 0) * 100) / 100,
    status: 'pendiente',
    stockApplied: false,
    ...(Object.keys(customer).length > 0 && { customer }),
    createdAt: now,
    updatedAt: now,
  };
  try {
    await orders.insertOne({ ...order });
  } catch (e) {
    if (!isDupKey(e)) throw e;
    return NextResponse.json({ order: await orders.findOne({ id }, { projection: { _id: 0 } }) });
  }

  // shortcut: el email no se espera para no demorar la respuesta; en serverless puede cortarse. Usar after()/cola si se pierden.
  void sendOrderEmail(order).catch((e) => console.error('[orders] email', e));
  return NextResponse.json({ order }, { status: 201 });
});
