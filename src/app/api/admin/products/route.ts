import { NextResponse } from 'next/server';
import { getAllFlat, insertProduct, revalidateStore, type FlatProduct } from '@/lib/productsDb';
import { productFields, readJson, route, slugId } from '@/lib/validate';

export const dynamic = 'force-dynamic';

export const GET = route(async () => {
  return NextResponse.json({ products: await getAllFlat() });
});

export const POST = route(async (req) => {
  const body = await readJson(req);
  const id = slugId(body.id);
  const { set } = productFields(body, false);

  const product = { ...set, id, href: id, featured: set.featured ?? false, hidden: set.hidden ?? false } as FlatProduct;
  await insertProduct(product);
  revalidateStore();
  return NextResponse.json({ product }, { status: 201 });
});
