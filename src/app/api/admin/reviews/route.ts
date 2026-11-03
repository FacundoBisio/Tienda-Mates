import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { productsCol, revalidateStore } from '@/lib/productsDb';
import { fail, oneOf, readJson, route, slugId, str } from '@/lib/validate';
import type { Review, ReviewStatus } from '@/types';

export const dynamic = 'force-dynamic';

const STATUSES: readonly ReviewStatus[] = ['pending', 'approved', 'hidden'];

export const GET = route(async (req) => {
  const q = req.nextUrl.searchParams.get('status');
  const status = q ? oneOf(q, 'El estado', STATUSES) : null;

  const c = await productsCol();
  const products = await c
    .find({ 'reviews.0': { $exists: true } }, { projection: { _id: 0, id: 1, name: 1, reviews: 1 } })
    .toArray();

  const reviews: (Review & { id: string; productId: string; productName: string })[] = [];
  for (const p of products) {
    // Asigna ids a reseñas viejas por posición, sólo si siguen sin id (no pisa cambios concurrentes)
    const $set: Record<string, string> = {};
    const filter: Record<string, unknown> = { id: p.id };
    const list = (p.reviews ?? []).map((r, i) => {
      if (r.id) return r as Review & { id: string };
      const id = randomUUID().slice(0, 8);
      $set[`reviews.${i}.id`] = id;
      filter[`reviews.${i}.id`] = { $exists: false };
      return { ...r, id };
    });
    if (Object.keys($set).length) await c.updateOne(filter, { $set });

    for (const r of list) {
      if (status && (r.status ?? 'approved') !== status) continue;
      reviews.push({ ...r, productId: p.id, productName: p.name });
    }
  }
  reviews.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  return NextResponse.json({ reviews });
});

async function target(req: Request) {
  const body = await readJson(req);
  return { body, productId: slugId(body.productId, 'El producto'), reviewId: str(body.reviewId, 'La reseña', 80, 1) };
}

export const PATCH = route(async (req) => {
  const { body, productId, reviewId } = await target(req);
  const status = oneOf(body.status, 'El estado', STATUSES);
  const r = await (await productsCol()).updateOne(
    { id: productId, 'reviews.id': reviewId },
    { $set: { 'reviews.$.status': status } }
  );
  if (!r.matchedCount) fail(404, 'Reseña no encontrada');
  revalidateStore();
  return NextResponse.json({ ok: true });
});

export const DELETE = route(async (req) => {
  const { productId, reviewId } = await target(req);
  const r = await (await productsCol()).updateOne({ id: productId }, { $pull: { reviews: { id: reviewId } } });
  if (!r.modifiedCount) fail(404, 'Reseña no encontrada');
  revalidateStore();
  return NextResponse.json({ ok: true });
});
