import { NextResponse } from 'next/server';
import { productsCol } from '@/lib/productsDb';
import { route, slugId } from '@/lib/validate';
import { waitlistCol } from '@/lib/waitlistDb';

export const dynamic = 'force-dynamic';

// Interesados agrupados por producto, con nombre y stock actual
export const GET = route(async () => {
  const entries = await (await waitlistCol()).find({}, { projection: { _id: 0 } }).sort({ createdAt: 1 }).toArray();
  const ids = [...new Set(entries.map((e) => e.productId))];
  const products = await (await productsCol())
    .find({ id: { $in: ids } }, { projection: { _id: 0, id: 1, name: 1, stock: 1, href: 1 } })
    .toArray();
  const byId = new Map(products.map((p) => [p.id, p]));
  const groups = ids.map((id) => ({
    productId: id,
    name: byId.get(id)?.name ?? id,
    href: byId.get(id)?.href ?? id,
    stock: Number(byId.get(id)?.stock ?? 0),
    phones: entries.filter((e) => e.productId === id).map((e) => e.phone),
  }));
  return NextResponse.json({ groups });
});

// ?productId=x → "Ya avisé": borra la lista de ese producto
export const DELETE = route(async (req) => {
  const productId = slugId(req.nextUrl.searchParams.get('productId'), 'El producto');
  await (await waitlistCol()).deleteMany({ productId });
  return NextResponse.json({ ok: true });
});
