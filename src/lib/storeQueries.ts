import { getStoreFlat, type FlatProduct } from './productsDb';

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

export async function getCategoryProducts(topKey: string): Promise<FlatProduct[]> {
  return (await getStoreFlat()).filter((p) => p._topKey === topKey);
}
