import { getStoreFlat, type FlatProduct } from './productsDb';
import { getDb } from './mongodb';
import { saleInfo } from './pure';
import type { StoreSettings } from '@/types';

// Umbral de "últimas unidades" (Ajustes del admin). Sin DB → 2, igual que el default de settings.
export async function getLowStockThreshold(): Promise<number> {
  if (!process.env.MONGODB_URI) return 2;
  try {
    const doc = await (await getDb()).collection<StoreSettings & { _id: string }>('settings').findOne({ _id: 'store' });
    return doc?.lowStockThreshold ?? 2;
  } catch {
    return 2;
  }
}

const label = (top: string) => top.charAt(0) + top.slice(1).toLowerCase();

// Producto + relacionados (misma categoría, primero la misma subcategoría, con stock)
export async function getProductPage(idOrHref: string) {
  const all = await getStoreFlat();
  const product = all.find((p) => p.id === idOrHref || p.href === idOrHref) ?? null;
  if (!product) return null;
  const pool = all.filter((p) => p._topKey === product._topKey && p.id !== product.id && p.stock > 0);
  const related = [
    ...pool.filter((p) => p._subKey === product._subKey),
    ...pool.filter((p) => p._subKey !== product._subKey),
  ].slice(0, 4);
  return {
    product,
    categorySlug: product._topKey.toLowerCase(),
    categoryLabel: label(product._topKey),
    related,
  };
}

// Productos en oferta con stock, mayor descuento primero. Título: el motivo si todas comparten uno ("Liquidación").
export async function getOffers(): Promise<{ items: FlatProduct[]; title: string }> {
  const items = (await getStoreFlat())
    .filter((p) => p.stock > 0 && saleInfo(p))
    .sort((a, b) => saleInfo(b)!.pct - saleInfo(a)!.pct);
  const labels = new Set(items.map((p) => saleInfo(p)!.label));
  return { items, title: labels.size === 1 ? [...labels][0] : 'Ofertas' };
}

export async function getCategoryProducts(topKey: string): Promise<FlatProduct[]> {
  return (await getStoreFlat()).filter((p) => p._topKey === topKey);
}
