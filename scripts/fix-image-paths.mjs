// Corrige rutas de imagen guardadas con formato de Windows en la colección products (db "ffmates").
//   "C:\Users\...\public\images\mates\x.webp" | "public\images\..." | "\images\..."  →  "/images/mates/x.webp"
//
//   node scripts/fix-image-paths.mjs           → DRY RUN: lista lo que cambiaría
//   node scripts/fix-image-paths.mjs --apply   → aplica (antes copia products a products_backup_img_YYYYMMDDHHmm)
//
// Avisa si el archivo no existe en public/ (habría que subirlo de nuevo desde el admin).
// Lee MONGODB_URI del entorno o de .env.local. Nunca borra documentos.

import { existsSync, readFileSync } from 'node:fs';
import { MongoClient } from 'mongodb';

const APPLY = process.argv.includes('--apply');

function loadUri() {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;
  try {
    const env = readFileSync(new URL('../.env.local', import.meta.url), 'utf8');
    const m = env.match(/^\s*MONGODB_URI\s*=\s*(.+?)\s*$/m);
    if (m) return m[1].replace(/^["']|["']$/g, '');
  } catch {
    /* sin .env.local */
  }
  return null;
}

// Misma lógica que cleanImagePath en src/lib/pure.ts
function clean(path) {
  const p = (path ?? '').trim().replace(/\\/g, '/');
  if (!p || /^(https?:|blob:|data:)/.test(p)) return p;
  const i = p.indexOf('/images/');
  if (i !== -1) return p.slice(i);
  if (p.startsWith('images/')) return `/${p}`;
  return p.startsWith('/') ? p : `/${p}`;
}

const uri = loadUri();
if (!uri) {
  console.error('Falta MONGODB_URI (variable de entorno o .env.local)');
  process.exit(1);
}

const client = new MongoClient(uri);
try {
  await client.connect();
  const db = client.db('ffmates');
  const col = db.collection('products');
  const docs = await col.find({ image: { $type: 'string' } }, { projection: { _id: 1, id: 1, name: 1, image: 1 } }).toArray();
  const changes = docs.map((d) => ({ ...d, next: clean(d.image) })).filter((d) => d.next !== d.image);

  if (!changes.length) {
    console.log('Nada para corregir.');
    process.exit(0);
  }
  for (const c of changes) {
    const missing = c.next.startsWith('/') && !existsSync(new URL(`../public${c.next}`, import.meta.url));
    console.log(`${c.id}: ${c.image}\n   → ${c.next}${missing ? '   ⚠ no existe en public/' : ''}`);
  }
  console.log(`\n${changes.length} producto(s) con ruta a corregir.`);

  if (!APPLY) {
    console.log('DRY RUN. Correr con --apply para guardar.');
    process.exit(0);
  }

  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
  const backup = `products_backup_img_${stamp}`;
  await col.aggregate([{ $match: {} }, { $out: backup }]).toArray();
  console.log(`Backup en ${backup}`);

  const res = await col.bulkWrite(changes.map((c) => ({ updateOne: { filter: { _id: c._id }, update: { $set: { image: c.next } } } })));
  console.log(`Actualizados: ${res.modifiedCount}`);
} finally {
  await client.close();
}
