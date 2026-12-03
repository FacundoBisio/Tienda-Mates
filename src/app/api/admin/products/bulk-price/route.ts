import { NextResponse } from 'next/server';
import type { AnyBulkWriteOperation, Filter } from 'mongodb';
import { productsCol, revalidateStore, normalize, type FlatProduct } from '@/lib/productsDb';
import { computeNewPrice, type PriceMode } from '@/lib/pure';
import { fail, MAX_PRICE, num, oneOf, readJson, route, saleEndDay, slugId, str, TOP_KEYS } from '@/lib/validate';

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

  // price = ajuste normal; offer = descuento sobre el precio original (lo guarda tachado); clear = vuelve al original
  const action = body.action === undefined ? 'price' : oneOf(body.action, 'La acción', ['price', 'offer', 'clear'] as const);
  if (typeof body.apply !== 'boolean') fail(400, 'Falta indicar si se aplica (apply)');
  let mode: PriceMode = 'percent';
  let value = 0;
  let round = 0;
  let label = '';
  let endsAt = '';
  if (action !== 'clear') {
    if (!ROUNDS.includes(body.round as number)) fail(400, 'El redondeo tiene que ser 0, 10, 100, 500 o 1000');
    round = body.round as number;
  }
  if (action === 'price') {
    mode = oneOf(body.mode, 'El modo', ['percent', 'amount'] as const) as PriceMode;
    value = mode === 'percent' ? num(body.value, 'El porcentaje', -100, 1000) : num(body.value, 'El monto', -MAX_PRICE, MAX_PRICE);
  } else if (action === 'offer') {
    value = -num(body.value, 'El descuento', 1, 99);
    label = body.label ? str(body.label, 'El motivo de la oferta', 30) : '';
    endsAt = body.endsAt ? saleEndDay(body.endsAt) : '';
  }

  const c = await productsCol();
  const products = (await c.find(filter, { projection: { _id: 0, id: 1, name: 1, price: 1, compareAtPrice: 1, saleEndsAt: 1 } }).toArray()).map(normalize);
  if (!products.length) fail(404, 'No hay productos en esa selección');

  if (action !== 'price') {
    // Precio original: el tachado si ya estaba en oferta (re-aplicar no acumula descuentos)
    const changes = products.map((p) => {
      const original = p.compareAtPrice && p.compareAtPrice > p.price ? p.compareAtPrice : p.price;
      const after = action === 'clear' ? original : computeNewPrice(original, 'percent', value, round);
      return { id: p.id, name: p.name, before: p.price, after, original, onSale: original !== p.price };
    });
    if (body.apply) {
      const ops = changes
        .filter((ch) => (action === 'clear' ? ch.onSale || ch.after !== ch.before : true))
        .map((ch): AnyBulkWriteOperation<FlatProduct> => ({
          updateOne: {
            filter: { id: ch.id },
            update: action === 'clear'
              ? { $set: { price: ch.after }, $unset: { compareAtPrice: '' as const, saleLabel: '' as const, saleEndsAt: '' as const } }
              : {
                  $set: { price: ch.after, compareAtPrice: ch.original, ...(label && { saleLabel: label }), ...(endsAt && { saleEndsAt: endsAt }) },
                  ...((!label || !endsAt) && { $unset: { ...(!label && { saleLabel: '' as const }), ...(!endsAt && { saleEndsAt: '' as const }) } }),
                },
          },
        }));
      if (ops.length) await c.bulkWrite(ops, { ordered: false });
      revalidateStore();
    }
    return NextResponse.json({ changes: changes.map(({ id, name, before, after }) => ({ id, name, before, after })), applied: body.apply });
  }

  const changes = products.map((p) => {
    const after = computeNewPrice(p.price, mode, value, round);
    if (after < 0) fail(400, `"${p.name}" quedaría con precio negativo (${after.toLocaleString('es-AR')}). Ajustá el valor.`);
    if (after > MAX_PRICE) fail(400, `"${p.name}" superaría el precio máximo permitido.`);
    return { id: p.id, name: p.name, before: p.price, after, noSale: !p.compareAtPrice };
  });

  if (body.apply) {
    // Sin oferta vigente se limpian restos de una vencida (si no, el precio viejo tachado volvería a pisar al nuevo)
    const ops = changes
      .filter((ch) => ch.after !== ch.before)
      .map((ch): AnyBulkWriteOperation<FlatProduct> => ({ updateOne: { filter: { id: ch.id }, update: {
        $set: { price: ch.after },
        ...(ch.noSale && { $unset: { compareAtPrice: '' as const, saleLabel: '' as const, saleEndsAt: '' as const } }),
      } } }));
    if (ops.length) await c.bulkWrite(ops, { ordered: false });
    revalidateStore();
  }
  return NextResponse.json({ changes: changes.map(({ noSale: _, ...ch }) => ch), applied: body.apply });
});
