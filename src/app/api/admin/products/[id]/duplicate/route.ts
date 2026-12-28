import { NextResponse } from 'next/server';
import { getProduct, insertProduct, revalidateStore, type FlatProduct } from '@/lib/productsDb';
import { copyId } from '@/lib/pure';
import { fail, HttpError, route } from '@/lib/validate';

export const POST = route<{ params: Promise<{ id: string }> }>(async (_req, { params }) => {
  const { id } = await params;
  const source = await getProduct(id);
  if (!source) fail(404, 'Producto no encontrado');

  const { reviews: _omit, ...rest } = source; // la copia no hereda reseñas
  for (let n = 1; n <= 50; n++) {
    const id = copyId(source.id, n);
    const product: FlatProduct = {
      ...rest,
      id,
      href: id,
      name: `${source.name.slice(0, 120 - 8)} (copia)`,
      hidden: true,
      featured: false,
    };
    try {
      await insertProduct(product);
    } catch (e) {
      if (e instanceof HttpError && e.status === 409) continue; // id tomado, probar el siguiente
      throw e;
    }
    revalidateStore();
    return NextResponse.json({ product }, { status: 201 });
  }
  fail(409, 'Hay demasiadas copias de este producto; renombrá alguna antes de duplicar');
});
