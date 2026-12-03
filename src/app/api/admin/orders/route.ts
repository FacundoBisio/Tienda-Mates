import { NextResponse } from 'next/server';
import { ORDER_STATUSES, newOrderId, ordersCol, returnStock, takeStock } from '@/lib/ordersDb';
import { isDupKey, normalize, productsCol, revalidateStore } from '@/lib/productsDb';
import { mergeOrderLines, orderTotal, stockAction, type OrderLineInput } from '@/lib/pure';
import { MAX_PRICE, bool, fail, int, num, oneOf, orderCustomer, readJson, route, slugId, str } from '@/lib/validate';
import type { Order, OrderItem } from '@/types';

export const dynamic = 'force-dynamic';

export const GET = route(async (req) => {
  const status = req.nextUrl.searchParams.get('status');
  const filter = status ? { status: oneOf(status, 'El estado', ORDER_STATUSES) } : {};
  // shortcut: sin paginación (tope 500), suficiente para el volumen actual; paginar si crece.
  const orders = await (await ordersCol())
    .find(filter, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .limit(500)
    .toArray();
  return NextResponse.json({ orders });
});

const NEW_STATUSES = ['pendiente', 'confirmado', 'entregado'] as const;

// Pedido cargado a mano por el dueño (Instagram, en persona, WhatsApp directo).
export const POST = route(async (req) => {
  const body = await readJson(req);
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 50) fail(400, 'El pedido tiene que tener entre 1 y 50 productos');
  const lines = mergeOrderLines(
    (body.items as unknown[]).map((raw): OrderLineInput => {
      const it = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      return {
        id: slugId(it.id, 'El producto'),
        quantity: int(it.quantity, 'La cantidad', 1, 99),
        price: it.price === undefined || it.price === null ? undefined : num(it.price, 'El precio', 0, MAX_PRICE),
      };
    }),
  );
  const status = oneOf(body.status, 'El estado', NEW_STATUSES);
  const customer = body.customer === undefined || body.customer === null ? {} : orderCustomer(body.customer);
  const note = body.note === undefined || body.note === null ? '' : str(body.note, 'La nota', 1000);
  const skipStock = body.skipStock === undefined ? false : bool(body.skipStock, 'skipStock');

  // Los ocultos se permiten: el dueño puede vender algo que no publica.
  const products = await (await productsCol())
    .find({ id: { $in: lines.map((l) => l.id) } }, { projection: { _id: 0, id: 1, name: 1, price: 1, image: 1, compareAtPrice: 1, saleEndsAt: 1 } })
    .toArray();
  const byId = new Map(products.map((p) => [p.id, normalize(p)]));
  const items: OrderItem[] = lines.map((l) => {
    const p = byId.get(l.id);
    if (!p) fail(400, `El producto "${l.id}" ya no existe. Quitalo del pedido.`);
    return { productId: p.id, name: p.name, price: l.price ?? p.price, quantity: l.quantity, image: p.image };
  });

  const stockApplied = !skipStock && stockAction(false, status) === 'apply';
  if (stockApplied) {
    const shortages = await takeStock(items);
    if (shortages.length) {
      const detail = shortages.map((s) => `${s.name} (pedido ${s.requested}, hay ${s.available})`).join(', ');
      fail(409, `No alcanza el stock: ${detail}`, { shortages });
    }
  }

  const now = new Date().toISOString();
  const base: Omit<Order, 'id'> = {
    items,
    total: orderTotal(items),
    status,
    stockApplied,
    createdAt: now,
    updatedAt: now,
    source: 'admin',
    ...(note && { note }),
    ...(Object.keys(customer).length > 0 && { customer }),
  };

  const orders = await ordersCol();
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const order: Order = { id: newOrderId(), ...base };
      try {
        await orders.insertOne({ ...order });
      } catch (e) {
        if (isDupKey(e)) continue; // choque de id: probar con otro
        throw e;
      }
      if (stockApplied) revalidateStore();
      return NextResponse.json({ order }, { status: 201 });
    }
    throw new Error('No se pudo generar un id de pedido libre');
  } catch (e) {
    // Si no quedó guardado, el stock descontado vuelve
    if (stockApplied) await returnStock(items);
    throw e;
  }
});
