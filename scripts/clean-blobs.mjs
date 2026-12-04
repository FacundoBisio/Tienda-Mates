// Borra de Vercel Blob las fotos (products/...) que no usa ningún producto (portada o fotos extra) ni ningún pedido.
//
//   node scripts/clean-blobs.mjs           → DRY RUN: lista lo que borraría
//   node scripts/clean-blobs.mjs --apply   → las borra
//
// No toca fotos subidas en la última hora (pueden estar en un editor abierto sin guardar).
// Lee MONGODB_URI y BLOB_READ_WRITE_TOKEN del entorno o de .env.local.

import { readFileSync } from 'node:fs';
import { MongoClient } from 'mongodb';
import { del, list } from '@vercel/blob';

const APPLY = process.argv.includes('--apply');
const RECENT_MS = 60 * 60 * 1000;

function env(name) {
  if (process.env[name]) return process.env[name];
  try {
    const m = readFileSync(new URL('../.env.local', import.meta.url), 'utf8').match(new RegExp(`^\\s*${name}\\s*=\\s*(.+?)\\s*$`, 'm'));
    if (m) return m[1].replace(/^["']|["']$/g, '');
  } catch { /* sin .env.local */ }
  return null;
}

const uri = env('MONGODB_URI');
const token = env('BLOB_READ_WRITE_TOKEN');
if (!uri?.startsWith('mongodb') || !token) {
  console.error('Faltan MONGODB_URI o BLOB_READ_WRITE_TOKEN (entorno o .env.local)');
  process.exit(1);
}

// Todas las fotos de productos en Blob
const blobs = [];
let cursor;
do {
  const page = await list({ prefix: 'products/', cursor, limit: 1000, token });
  blobs.push(...page.blobs);
  cursor = page.hasMore ? page.cursor : undefined;
} while (cursor);

// URLs en uso
const client = new MongoClient(uri);
let used;
try {
  await client.connect();
  const db = client.db('ffmates');
  const products = await db.collection('products').find({}, { projection: { _id: 0, image: 1, gallery: 1, imageSource: 1 } }).toArray();
  const ordered = await db.collection('orders').distinct('items.image');
  used = new Set([...products.flatMap((p) => [p.image, p.imageSource, ...(p.gallery ?? [])]), ...ordered].filter(Boolean));
} finally {
  await client.close();
}

const now = Date.now();
const orphans = blobs.filter((b) => !used.has(b.url) && now - new Date(b.uploadedAt).getTime() > RECENT_MS);
const kb = Math.round(orphans.reduce((s, b) => s + b.size, 0) / 1024);

console.log(`${blobs.length} foto(s) en Blob, ${used.size} URL(s) en uso.`);
for (const b of orphans) console.log(`- ${b.pathname}  (${Math.round(b.size / 1024)} KB, ${b.uploadedAt.toISOString?.() ?? b.uploadedAt})`);
console.log(`${orphans.length} sin uso (${kb} KB).`);

if (!APPLY) {
  console.log('DRY RUN. Correr con --apply para borrarlas.');
} else if (orphans.length) {
  await del(orphans.map((b) => b.url), { token });
  console.log(`Borradas ${orphans.length}.`);
}
