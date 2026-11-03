import { NextResponse } from 'next/server';
import type { Filter } from 'mongodb';
import { productsCol, revalidateStore, normalize, type FlatProduct } from '@/lib/productsDb';
import { computeNewPrice, type PriceMode } from '@/lib/pure';
import { fail, MAX_PRICE, num, oneOf, readJson, route, slugId, str, TOP_KEYS } from '@/lib/validate';

const ROUNDS = [0, 10, 100, 500, 1000];

export const POST = route(async (req) => {
  const body = await readJson(req);
  const scope = body.scope as Record<string, unknown> | undefined;
  if (!scope || typeof scope !== 'object') fail(400, 'Falta indicar a qué productos aplicar el cambio');

  let filter: Filter<FlatProduct>;
  if (scope.type === 'category') {
    filter = { _topKey: oneOf(scope.topKey, 'La categoría', TOP_KEYS) };
    if (scope.subKey !== undefined && scope.subKey !== null && scope.subKey !== '') {
      filter._subKey = str(scope.subKey, 'La subcategoría', 40, 1);
    }
  } else if (scope.type === 'ids') {
    if (!Array.isArray(scope.ids) || !scope.ids.length || scope.ids.length > 1000) {
      fail(400, 'Elegí entre 1 y 1000 productos');
    }
    filter = { id: { $in: scope.ids.map((id) => slugId(id)) } };
  } else {
    fail(400, 'El alcance tiene que ser "category" o "ids"');
  }

  const mode = oneOf(body.mode, 'El modo', ['percent', 'amount'] as const) as PriceMode;
  const value = mode === 'percent' ? num(body.value, 'El porcentaje', -100, 1000) : num(body.value, 'El monto', -MAX_PRICE, MAX_PRICE);
  if (!ROUNDS.includes(body.round as number)) fail(400, 'El redondeo tiene que ser 0, 10, 100, 500 o 1000');
  const round = body.round as number;
  if (typeof body.apply !== 'boolean') fail(400, 'Falta indicar si se aplica (apply)');

  const c = await productsCol();
  const products = (await c.find(filter, { projection: { _id: 0, id: 1, name: 1, price: 1 } }).toArray()).map(normalize);
  if (!products.length) fail(404, 'No hay productos en esa selección');

  const changes = products.map((p) => {
    const after = computeNewPrice(p.price, mode, value, round);
    if (after < 0) fail(400, `"${p.name}" quedaría con precio negativo (${after.toLocaleString('es-AR')}). Ajustá el valor.`);
    if (after > MAX_PRICE) fail(400, `"${p.name}" superaría el precio máximo permitido.`);
    return { id: p.id, name: p.name, before: p.price, after };
  });

  if (body.apply) {
    const ops = changes
      .filter((ch) => ch.after !== ch.before)
      .map((ch) => ({ updateOne: { filter: { id: ch.id }, update: { $set: { price: ch.after } } } }));
    if (ops.length) await c.bulkWrite(ops, { ordered: false });
    revalidateStore();
  }
  return NextResponse.json({ changes, applied: body.apply });
});
