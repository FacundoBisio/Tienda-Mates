import { NextResponse } from 'next/server';
import { getProduct } from '@/lib/productsDb';
import { clientIp, limit } from '@/lib/rateLimit';
import { fail, phone, readJson, route, slugId } from '@/lib/validate';
import { waitlistCol } from '@/lib/waitlistDb';

// Público: "Avisame cuando vuelva" en productos sin stock.
export const POST = route(async (req) => {
  const rl = await limit(clientIp(req.headers), 'waitlist');
  if (!rl.ok) fail(429, 'Probá de nuevo en unos minutos.');
  const body = await readJson(req);
  const productId = slugId(body.productId, 'El producto');
  const tel = phone(body.phone);
  if (tel.replace(/\D/g, '').length < 8) fail(400, 'Revisá el número de WhatsApp');

  const product = await getProduct(productId);
  if (!product || product.hidden) fail(404, 'Producto no encontrado');

  // Mismo número dos veces = una sola entrada
  await (await waitlistCol()).updateOne(
    { productId, phone: tel },
    { $setOnInsert: { productId, phone: tel, createdAt: new Date().toISOString() } },
    { upsert: true }
  );
  return NextResponse.json({ ok: true }, { status: 201 });
});
