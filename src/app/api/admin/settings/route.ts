import { NextResponse } from 'next/server';
import { getDb } from '@/lib/mongodb';
import { bool, fail, int, readJson, route } from '@/lib/validate';
import type { StoreSettings } from '@/types';

export const dynamic = 'force-dynamic';

const DEFAULTS: StoreSettings = { lowStockThreshold: 2, discountStock: true };

async function col() {
  return (await getDb()).collection<StoreSettings & { _id: string }>('settings');
}

export const GET = route(async () => {
  const doc = await (await col()).findOne({ _id: 'store' }, { projection: { _id: 0 } });
  return NextResponse.json({ settings: { ...DEFAULTS, ...doc } });
});

export const PUT = route(async (req) => {
  const body = await readJson(req);
  // Parcial: cada sección de Ajustes guarda sólo su campo
  const $set: Partial<StoreSettings> = {};
  if (body.lowStockThreshold !== undefined) $set.lowStockThreshold = int(body.lowStockThreshold, 'El umbral de stock bajo', 0, 1000);
  if (body.discountStock !== undefined) $set.discountStock = bool(body.discountStock, 'Descontar stock');
  if (!Object.keys($set).length) fail(400, 'No hay cambios para guardar');
  const c = await col();
  await c.updateOne({ _id: 'store' }, { $set }, { upsert: true });
  const doc = await c.findOne({ _id: 'store' }, { projection: { _id: 0 } });
  return NextResponse.json({ settings: { ...DEFAULTS, ...doc } });
});
