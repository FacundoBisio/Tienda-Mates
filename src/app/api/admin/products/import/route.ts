import { NextResponse } from 'next/server';
import { productsCol, revalidateStore } from '@/lib/productsDb';
import { parseCsv, parseCsvBool } from '@/lib/pure';
import { fail, HttpError, productFields, readJson, route, slugId, type ProductSet } from '@/lib/validate';

const REQUIRED = ['id', 'name', 'price', 'stock', 'category'];
const MAX_ROWS = 2000;

type Row = { line: number; id: string; set: ProductSet; unsetSub: boolean; unsetSale: boolean };

export const POST = route(async (req) => {
  const body = await readJson(req);
  if (typeof body.csv !== 'string' || !body.csv.trim()) fail(400, 'El archivo CSV está vacío');
  if (body.csv.length > 2_000_000) fail(400, 'El archivo es demasiado grande (máx. 2 MB)');
  if (typeof body.apply !== 'boolean') fail(400, 'Falta indicar si se aplica (apply)');

  const [header, ...records] = parseCsv(body.csv);
  const cols = header.cells.map((h) => h.trim().toLowerCase());
  const missing = REQUIRED.filter((c) => !cols.includes(c));
  if (missing.length) fail(400, `Faltan columnas en el encabezado: ${missing.join(', ')}`);
  if (records.length > MAX_ROWS) fail(400, `El archivo tiene más de ${MAX_ROWS} filas`);

  const errors: { line: number; error: string }[] = [];
  const rows: Row[] = [];
  const seen = new Set<string>();

  const c = await productsCol();
  const existing = new Set(
    (await c.find({}, { projection: { _id: 0, id: 1 } }).toArray()).map((p) => p.id)
  );

  for (const { line, cells } of records) {
    const get = (col: string) => {
      const i = cols.indexOf(col);
      return i === -1 ? undefined : (cells[i] ?? '').trim();
    };
    try {
      const id = slugId(get('id'));
      if (seen.has(id)) fail(400, `El id "${id}" está repetido en el archivo`);
      seen.add(id);
      const isNew = !existing.has(id);

      const price = get('price')!;
      if (!/^\d+(\.\d{1,2})?$/.test(price)) fail(400, `Precio inválido "${price}" (usá sólo números, sin puntos de miles)`);
      const stock = get('stock')!;
      if (!/^\d+$/.test(stock)) fail(400, `Stock inválido "${stock}" (tiene que ser un número entero)`);

      const fields: Record<string, unknown> = {
        name: get('name'),
        price: Number(price),
        stock: Number(stock),
        _topKey: get('category')!.toUpperCase(),
        _subKey: get('subcategory'),
        description: get('description'),
      };
      // Imagen vacía: en una actualización no se toca; en un alta es obligatoria (lo valida productFields)
      const image = get('image');
      if (image) fields.image = image;
      // Fotos extra separadas por "|"; columna ausente = no se toca
      const gallery = get('gallery');
      if (gallery !== undefined) fields.gallery = gallery.split('|').map((s) => s.trim()).filter(Boolean);
      // Oferta: columna vacía = sin oferta; ausente = no se toca
      const before = get('compareatprice');
      if (before !== undefined) {
        if (before && !/^\d+(\.\d{1,2})?$/.test(before)) fail(400, `Precio anterior inválido "${before}"`);
        fields.compareAtPrice = before ? Number(before) : null;
        fields.saleLabel = get('salelabel') ?? '';
      }
      for (const k of ['hidden', 'featured'] as const) {
        const v = get(k);
        if (v === undefined) continue;
        const b = parseCsvBool(v);
        if (b === null) fail(400, `Valor inválido en "${k}": "${v}" (usá true/false)`);
        fields[k] = b;
      }

      const { set, unsetSub, unsetSale } = productFields(fields, !isNew);
      rows.push({ line, id, set, unsetSub, unsetSale });
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      errors.push({ line, error: e.message });
    }
  }

  const create = rows.filter((r) => !existing.has(r.id)).length;
  const update = rows.length - create;

  if (errors.length && body.apply) {
    return NextResponse.json(
      { error: `El archivo tiene ${errors.length} error(es); no se aplicó ningún cambio`, create, update, errors, applied: false },
      { status: 400 }
    );
  }

  if (body.apply && rows.length) {
    // Upsert con $set: nunca pisa reseñas ni campos que no vienen en el CSV
    await c.bulkWrite(
      rows.map((r) => ({
        updateOne: {
          filter: { id: r.id },
          update: {
            $set: r.set,
            $setOnInsert: { href: r.id },
            ...(r.unsetSub || r.unsetSale ? {
              $unset: {
                ...(r.unsetSub ? { _subKey: '' as const } : {}),
                ...(r.unsetSale ? { compareAtPrice: '' as const, saleLabel: '' as const, saleEndsAt: '' as const } : {}),
              },
            } : {}),
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );
    revalidateStore();
  }

  return NextResponse.json({ create, update, errors, applied: body.apply });
});
