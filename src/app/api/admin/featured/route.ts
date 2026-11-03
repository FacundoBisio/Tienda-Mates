import { NextResponse } from 'next/server';
import { getFeaturedState, revalidateStore, setFeaturedOrder } from '@/lib/productsDb';
import { fail, readJson, route, slugId } from '@/lib/validate';

export const dynamic = 'force-dynamic';

const MAX_IDS = 12;

export const GET = route(async () => {
  return NextResponse.json(await getFeaturedState());
});

export const PUT = route(async (req) => {
  const body = await readJson(req);
  if (!Array.isArray(body.ids)) fail(400, 'Mandá la lista de productos destacados');
  if (body.ids.length > MAX_IDS) fail(400, `Podés destacar hasta ${MAX_IDS} productos`);
  const ids = body.ids.map((id) => slugId(id, 'El id del producto'));
  if (new Set(ids).size !== ids.length) fail(400, 'Hay un producto repetido en la lista');

  await setFeaturedOrder(ids);
  revalidateStore();
  return NextResponse.json(await getFeaturedState());
});
