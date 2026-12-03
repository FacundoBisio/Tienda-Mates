import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { list, put } from '@vercel/blob';
import { TOP_KEYS } from '@/lib/validate';

export const runtime = 'nodejs';

// Vercel corta el body de una función en 4.5 MB: 4 MB deja margen para el resto del form
const MAX_BYTES = 4 * 1024 * 1024;

// Tipo real según los primeros bytes; el `type` del navegador lo controla el cliente
function sniff(b: Buffer): { ext: string; mime: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', mime: 'image/png' };
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  if (b.toString('ascii', 0, 4) === 'GIF8') return { ext: 'gif', mime: 'image/gif' };
  return null;
}

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const file = formData.get('file') as File | null;
  if (!file) return NextResponse.json({ error: 'No se recibió archivo' }, { status: 400 });

  const topKey = formData.get('topKey') as string | null;
  const subKey = formData.get('subKey') as string | null;
  const productName = formData.get('productName') as string | null;

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'La imagen supera 4 MB. Achicala o pasala a WebP/JPG.' }, { status: 413 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const kind = sniff(buffer);
  if (!kind) {
    return NextResponse.json({ error: 'Formato no permitido: subí JPG, PNG, WebP o GIF' }, { status: 400 });
  }
  // Extensión según el tipo real, no el nombre (evita subir .html/.svg disfrazados)
  const { ext } = kind;
  
  // Extraemos el nombre original sin la extensión
  const originalName = file.name.split('.').slice(0, -1).join('.') || 'imagen';
  
  // Limpiamos el nombre original por defecto
  let baseName = originalName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

  // Si nos enviaron el nombre del producto, lo preferimos para el nombre de la imagen
  if (productName && productName.trim()) {
    baseName = productName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  }
  
  // Evitar nombres vacíos
  if (!baseName) baseName = 'imagen';

  const filename = `${baseName}.${ext}`;

  // topKey/subKey arman la ruta en disco: sólo valores conocidos o slugs, nunca '..'
  if (topKey && !(TOP_KEYS as readonly string[]).includes(topKey)) {
    return NextResponse.json({ error: 'Categoría inválida' }, { status: 400 });
  }
  let subFolder = '';
  if (topKey) {
    subFolder = topKey.toLowerCase();
    const subSlug = subKey?.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    if (topKey === 'MATES' && subSlug) {
      subFolder = `${subFolder}/${subSlug}`;
    }
  }

  // En Vercel el disco es efímero: con token va a Blob; sin token (dev local) se escribe en public/
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    // Nombre legible: torpedo-roma.webp, torpedo-roma-2.webp… (nunca se pisa uno existente:
    // Blob cachea por URL y una foto reemplazada en la misma URL podría seguir viéndose vieja)
    const dir = `products/${subFolder || 'otros'}/`;
    const { blobs } = await list({ prefix: dir + baseName, limit: 1000 });
    const taken = new Set(blobs.map((b) => b.pathname));
    let name = filename;
    for (let n = 2; taken.has(dir + name); n++) name = `${baseName}-${n}.${ext}`;
    const blob = await put(dir + name, buffer, {
      access: 'public',
      addRandomSuffix: false,
      contentType: kind.mime,
    });
    return NextResponse.json({ path: blob.url }, { status: 201 });
  }

  const uploadDir = path.join(process.cwd(), 'public', 'images', ...subFolder.split('/'));
  await mkdir(uploadDir, { recursive: true });
  await writeFile(path.join(uploadDir, filename), buffer);

  const finalPath = subFolder ? `/images/${subFolder}/${filename}` : `/images/${filename}`;
  return NextResponse.json({ path: finalPath }, { status: 201 });
}
