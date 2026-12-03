import { getAllFlat } from '@/lib/productsDb';
import { CSV_HEADER as HEADER, toCsv } from '@/lib/pure';
import { route } from '@/lib/validate';

export const dynamic = 'force-dynamic';



export const GET = route(async () => {
  const products = (await getAllFlat()).sort((a, b) => a._topKey.localeCompare(b._topKey) || a.name.localeCompare(b.name));
  const rows = products.map((p) => [
    p.id, p.name, p.price, p.stock, p._topKey, p._subKey ?? '', p.description ?? '', p.image, !!p.hidden, !!p.featured, (p.gallery ?? []).join('|'), p.compareAtPrice ?? '', p.saleLabel ?? '',
  ]);
  // BOM para que Excel abra bien los acentos
  const csv = '﻿' + toCsv([HEADER, ...rows]);
  const date = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="productos-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
});
