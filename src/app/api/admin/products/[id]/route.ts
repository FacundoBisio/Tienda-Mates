import { NextResponse } from 'next/server';
import { deleteProduct, deleteUnusedBlobs, getProduct, nextFeaturedRank, productsCol, revalidateStore, updateProduct } from '@/lib/productsDb';
import { saleEnded } from '@/lib/pure';
import { fail, productFields, readJson, route } from '@/lib/validate';
import { notifyRestock } from '@/lib/waitlistDb';

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = route<Ctx>(async (req, { params }) => {
  const { id } = await params;
  const body = await readJson(req);
  const { set, unsetSub, unsetSale, unsetSource } = productFields(body, true);
  if (!Object.keys(set).length && !unsetSub && !unsetSale && !unsetSource) fail(400, 'No hay cambios para guardar');

  // Subcategoría sola: sólo tiene sentido si el producto ya es un mate
  if (set._subKey && !set._topKey) {
    const current = await getProduct(id);
    if (!current) fail(404, 'Producto no encontrado');
    if (current._topKey !== 'MATES') fail(400, 'Sólo los mates tienen subcategoría');
  }

  const unset: Parameters<typeof updateProduct>[2] = unsetSub ? ['_subKey'] : [];
  if (unsetSale) unset.push('compareAtPrice', 'saleLabel', 'saleEndsAt');
  if (unsetSource) unset.push('imageSource');
  // Oferta sin motivo / sin fecha de fin: se borran los viejos
  if (set.compareAtPrice !== undefined && !set.saleLabel) unset.push('saleLabel');
  if (set.compareAtPrice !== undefined && !set.saleEndsAt) unset.push('saleEndsAt');
  // Precio nuevo sobre una oferta vencida (edición rápida de la tabla): se limpian los restos para que no vuelva el precio tachado
  if (set.price !== undefined && set.compareAtPrice === undefined && !unsetSale) {
    const raw = await (await productsCol()).findOne({ id }, { projection: { _id: 0, saleEndsAt: 1 } });
    if (saleEnded(raw?.saleEndsAt)) unset.push('compareAtPrice', 'saleLabel', 'saleEndsAt');
  }
  if (set.featured === false) unset.push('featuredRank');
  // Recién destacado → queda último; si ya lo era (el editor manda featured siempre) no se toca el orden.
  if (set.featured === true && !(await getProduct(id))?.featured) set.featuredRank = await nextFeaturedRank();

  // Fotos que se reemplazan o quitan: se borran de Blob después de guardar
  const photosChanged = set.image !== undefined || set.gallery !== undefined || set.imageSource !== undefined || unsetSource;
  const before = photosChanged || set.stock !== undefined ? await getProduct(id) : null;
  const product = await updateProduct(id, set, unset);
  if (!product) fail(404, 'Producto no encontrado');
  if (before && photosChanged) await deleteUnusedBlobs([before.image, before.imageSource, ...(before.gallery ?? [])]);
  // Volvió a tener stock: aviso al dueño con la lista de "Avisame cuando vuelva"
  if (before && before.stock <= 0 && product.stock > 0) await notifyRestock(product);
  revalidateStore();
  return NextResponse.json({ product });
});

// Alias por compatibilidad con el cliente viejo
export const PUT = PATCH;

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  const product = await getProduct(id);
  if (!product || !(await deleteProduct(id))) fail(404, 'Producto no encontrado');
  await deleteUnusedBlobs([product.image, product.imageSource, ...(product.gallery ?? [])]);
  revalidateStore();
  return NextResponse.json({ ok: true });
});
