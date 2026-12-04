import { revalidatePath } from 'next/cache';
import type { UpdateFilter } from 'mongodb';
import { del } from '@vercel/blob';
import { getDb } from './mongodb';
import { HttpError, type TopKey } from './validate';
import { MAX_FEATURED, cleanImagePath, isShowable, saleEnded } from './pure';
import seedData from '@/data/productsData.json';
import type { Product, ProductsData, Review } from '@/types';

export interface FlatProduct extends Product {
  _topKey: TopKey;
  _subKey?: string;
}

const COL = 'products';

export const isDupKey = (e: unknown) => (e as { code?: number })?.code === 11000;

// Docs viejos tienen price string (scripts/migrate-price.mjs) o rutas de imagen de Windows
// (scripts/fix-image-paths.mjs): se normaliza al leer para que ningún componente reciba basura.
export function normalize<T extends { price: unknown; image?: unknown; compareAtPrice?: unknown; saleEndsAt?: unknown }>(p: T): T & { price: number } {
  const n = Number(p.price);
  const out = { ...p, price: Number.isFinite(n) ? n : 0 };
  if (typeof p.image === 'string') (out as { image?: string }).image = cleanImagePath(p.image);
  // Oferta vencida: se vende al precio anterior. La DB queda igual hasta el próximo guardado (que ya manda estos valores).
  if (typeof p.saleEndsAt === 'string' && saleEnded(p.saleEndsAt)) {
    const before = Number(p.compareAtPrice);
    if (before > out.price) out.price = before;
    const o = out as Record<string, unknown>;
    delete o.compareAtPrice;
    delete o.saleLabel;
    delete o.saleEndsAt;
  }
  return out;
}

function dedupe(flat: FlatProduct[]): FlatProduct[] {
  const seen = new Set<string>();
  return flat.filter((p) => !seen.has(p.id) && !!seen.add(p.id));
}

export function staticFlat(): FlatProduct[] {
  return dedupe(flattenNested(seedData as unknown as ProductsData)).map(normalize);
}

let setup: Promise<void> | null = null;

// Índices + seed una sola vez por instancia (no en cada request). Si falla, se reintenta en el próximo uso.
function ensureSetup(): Promise<void> {
  if (!setup) {
    setup = (async () => {
      const db = await getDb();
      const c = db.collection<FlatProduct>(COL);
      await c.createIndex({ id: 1 }, { unique: true }).catch((e) =>
        console.warn('[db] no se pudo crear el índice único products.id (correr scripts/migrate-price.mjs):', e.message)
      );
      await db.collection('orders').createIndex({ id: 1 }, { unique: true }).catch((e) =>
        console.warn('[db] no se pudo crear el índice único orders.id:', e.message)
      );
      if ((await c.countDocuments({}, { limit: 1 })) === 0) {
        await c.insertMany(staticFlat(), { ordered: false }).catch((e) => {
          if (!isDupKey(e)) throw e; // otra instancia sembró al mismo tiempo
        });
      }
    })().catch((e) => {
      setup = null;
      throw e;
    });
  }
  return setup;
}

export async function productsCol() {
  await ensureSetup();
  return (await getDb()).collection<FlatProduct>(COL);
}

// ── Tienda pública ──────────────────────────────────────────────

const isApproved = (r: Review) => !r.status || r.status === 'approved';

function forStore(p: FlatProduct): FlatProduct {
  return p.reviews ? { ...p, reviews: p.reviews.filter(isApproved) } : p;
}

// Productos visibles en la tienda (sin ocultos, sólo reseñas aprobadas). Sin DB → JSON local.
export async function getStoreFlat(): Promise<FlatProduct[]> {
  if (!process.env.MONGODB_URI) return staticFlat();
  try {
    const c = await productsCol();
    const docs = await c.find({ hidden: { $ne: true } }, { projection: { _id: 0 } }).toArray();
    return docs.map((p) => forStore(normalize(p)));
  } catch (e) {
    console.warn('[db] falló la lectura de productos, uso el JSON local', e);
    return staticFlat();
  }
}

export async function getStoreNested(): Promise<ProductsData> {
  return toNested(await getStoreFlat());
}

export async function getStoreProduct(idOrHref: string): Promise<FlatProduct | null> {
  return (await getStoreFlat()).find((p) => p.id === idOrHref || p.href === idOrHref) ?? null;
}

const FALLBACK_FEATURED = ['yerbero-sol-nacional', 'ranchero-algarrobo', 'camionero-algarrobo-virola-invertida'];

export { MAX_FEATURED };

// Sin rank (p. ej. marcado por CSV) va al final; NaN de Infinity-Infinity cae al desempate por nombre.
const byRank = (a: FlatProduct, b: FlatProduct) =>
  (a.featuredRank ?? Infinity) - (b.featuredRank ?? Infinity) || a.name.localeCompare(b.name, 'es');

function pickFeatured(all: FlatProduct[]) {
  const items = all.filter((p) => p.featured).sort(byRank);
  const automatic = items.length === 0;
  const pool = automatic
    ? FALLBACK_FEATURED.map((id) => all.find((p) => p.id === id)).filter((p): p is FlatProduct => !!p)
    : items;
  return { items, automatic, shown: pool.filter(isShowable).slice(0, MAX_FEATURED) };
}

export async function getFeatured(): Promise<FlatProduct[]> {
  return pickFeatured(await getStoreFlat()).shown;
}

// Para el admin: marcados (incluye ocultos/agotados), si la home usa el fallback y qué ve realmente.
export async function getFeaturedState() {
  return pickFeatured(await getAllFlat());
}

// Deja destacados exactamente esos ids, en ese orden; el resto deja de estarlo.
export async function setFeaturedOrder(ids: string[]): Promise<void> {
  const c = await productsCol();
  const found = await c.find({ id: { $in: ids } }, { projection: { _id: 0, id: 1 } }).toArray();
  const missing = ids.filter((id) => !found.some((p) => p.id === id));
  if (missing.length) throw new HttpError(400, `No existen estos productos: ${missing.join(', ')}. Recargá la página.`);
  await c.bulkWrite([
    { updateMany: { filter: { featured: true, id: { $nin: ids } }, update: { $set: { featured: false }, $unset: { featuredRank: '' } } } },
    ...ids.map((id, i) => ({ updateOne: { filter: { id }, update: { $set: { featured: true, featuredRank: i } } } })),
  ]);
}

// Rank para un producto recién destacado: queda último.
export async function nextFeaturedRank(): Promise<number> {
  const last = await (await productsCol()).findOne(
    { featured: true, featuredRank: { $exists: true } },
    { sort: { featuredRank: -1 }, projection: { featuredRank: 1 } },
  );
  return (last?.featuredRank ?? -1) + 1;
}

// Invalida la caché de la tienda después de cambios del admin.
export function revalidateStore() {
  revalidatePath('/api/products');
  revalidatePath('/', 'layout');
}

// ── Admin ───────────────────────────────────────────────────────

export async function getAllFlat(): Promise<FlatProduct[]> {
  const docs = await (await productsCol()).find({}, { projection: { _id: 0 } }).toArray();
  return docs.map(normalize);
}

export async function getProduct(id: string): Promise<FlatProduct | null> {
  const p = await (await productsCol()).findOne({ id }, { projection: { _id: 0 } });
  return p ? normalize(p) : null;
}

export async function insertProduct(product: FlatProduct): Promise<void> {
  const c = await productsCol();
  const conflict = new HttpError(409, `Ya existe un producto con el id "${product.id}"`);
  // Chequeo explícito además del índice único, por si la migración todavía no lo creó
  if (await c.findOne({ id: product.id }, { projection: { _id: 1 } })) throw conflict;
  try {
    await c.insertOne({ ...product }); // copia: insertOne le agrega _id al objeto
  } catch (e) {
    if (isDupKey(e)) throw conflict;
    throw e;
  }
}

export async function updateProduct(
  id: string,
  set: Partial<FlatProduct>,
  unset: ('_subKey' | 'featuredRank' | 'compareAtPrice' | 'saleLabel' | 'saleEndsAt' | 'imageSource')[] = []
): Promise<FlatProduct | null> {
  const update: UpdateFilter<FlatProduct> = {};
  if (Object.keys(set).length) update.$set = set;
  if (unset.length) update.$unset = Object.fromEntries(unset.map((k) => [k, '']));
  const p = await (await productsCol()).findOneAndUpdate({ id }, update, {
    returnDocument: 'after',
    projection: { _id: 0 },
  });
  return p ? normalize(p) : null;
}

// Borra de Vercel Blob las fotos que ya no usa ningún producto ni pedido (un duplicado puede compartir la misma URL).
// No corta el guardado si Blob falla: en el peor caso queda una foto huérfana.
export async function deleteUnusedBlobs(urls: (string | undefined)[]): Promise<void> {
  const candidates = [...new Set(urls.filter((u): u is string => !!u && u.includes('.blob.vercel-storage.com/')))];
  if (!candidates.length || !process.env.BLOB_READ_WRITE_TOKEN) return;
  try {
    const used = await (await productsCol())
      .find(
        { $or: [{ image: { $in: candidates } }, { gallery: { $in: candidates } }, { imageSource: { $in: candidates } }] },
        { projection: { _id: 0, image: 1, gallery: 1, imageSource: 1 } }
      )
      .toArray();
    // Los pedidos guardan la foto de cada item: si un pedido la usa, no se borra
    const ordered = await (await getDb()).collection('orders').distinct('items.image', { 'items.image': { $in: candidates } });
    const inUse = new Set([...used.flatMap((p) => [p.image, p.imageSource, ...(p.gallery ?? [])]), ...ordered]);
    const orphans = candidates.filter((u) => !inUse.has(u));
    if (orphans.length) await del(orphans);
  } catch (e) {
    console.warn('[blob] no se pudieron borrar fotos', e);
  }
}

export async function deleteProduct(id: string): Promise<boolean> {
  const result = await (await productsCol()).deleteOne({ id });
  return result.deletedCount > 0;
}

// ── Conversión anidado ↔ plano ──────────────────────────────────

export function toNested(flat: FlatProduct[]): ProductsData {
  const data: ProductsData = { MATES: {}, TERMOS: [], YERBAS: [], BOMBILLAS: [], ACCESORIOS: [], COMBOS: [] };
  for (const { _topKey, _subKey, ...product } of flat) {
    if (_topKey === 'MATES') {
      const sub = _subKey || 'Otros';
      (data.MATES[sub] ??= []).push(product);
    } else if (data[_topKey]) {
      data[_topKey].push(product);
    }
  }
  return data;
}

export function flattenNested(data: ProductsData): FlatProduct[] {
  const result: FlatProduct[] = [];
  for (const [subKey, products] of Object.entries(data.MATES)) {
    for (const p of products) result.push({ ...p, _topKey: 'MATES', _subKey: subKey });
  }
  for (const key of ['TERMOS', 'YERBAS', 'BOMBILLAS', 'ACCESORIOS', 'COMBOS'] as const) {
    for (const p of data[key]) result.push({ ...p, _topKey: key });
  }
  return result;
}
