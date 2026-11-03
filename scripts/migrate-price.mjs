// Migración de datos de la colección products (db "ffmates").
//
//   node scripts/migrate-price.mjs           → DRY RUN: sólo informa, no cambia nada
//   node scripts/migrate-price.mjs --apply   → aplica (antes copia products a products_backup_YYYYMMDDHHmm)
//
// Qué hace con --apply:
//   1. price string → number ($convert; si no parsea, queda como estaba y se lista)
//   2. asigna `id` a reseñas que no lo tienen
//   3. crea índice único en products.id si no hay ids duplicados (si los hay, los lista y no lo crea).
//      Si existe un índice id_1 NO único lo reemplaza (el índice no es un dato; los documentos no se tocan).
// Nunca borra documentos. Lee MONGODB_URI del entorno o de .env.local.

import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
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

const uri = loadUri();
if (!uri) {
  console.error('Falta MONGODB_URI (variable de entorno o .env.local)');
  process.exit(1);
}

const client = new MongoClient(uri);
try {
  await client.connect();
  const db = client.db('ffmates');
  const products = db.collection('products');

  console.log(APPLY ? '== APLICANDO CAMBIOS ==' : '== DRY RUN (usá --apply para aplicar) ==');

  // 1. Precios string
  const stringPriced = await products.find({ price: { $type: 'string' } }, { projection: { _id: 0, id: 1, price: 1 } }).toArray();
  const unparseable = stringPriced.filter((p) => p.price.trim() === '' || !Number.isFinite(Number(p.price)));
  console.log(`Productos con price string: ${stringPriced.length}`);
  if (unparseable.length) {
    console.log(`  No convertibles (quedan como están, corregilos a mano): ${unparseable.length}`);
    for (const p of unparseable) console.log(`   - ${p.id}: ${JSON.stringify(p.price)}`);
  }

  // 2. Reseñas sin id
  const withReviews = await products.find({ 'reviews.0': { $exists: true } }, { projection: { id: 1, reviews: 1 } }).toArray();
  const missingReviewIds = withReviews.reduce((n, p) => n + p.reviews.filter((r) => !r.id).length, 0);
  console.log(`Reseñas sin id: ${missingReviewIds}`);

  // 3. Duplicados de id
  const dups = await products
    .aggregate([{ $group: { _id: '$id', n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }])
    .toArray();
  if (dups.length) {
    console.log(`Ids duplicados (no se crea el índice único): ${dups.map((d) => `${d._id} ×${d.n}`).join(', ')}`);
  } else {
    console.log('Sin ids duplicados');
  }

  if (!APPLY) {
    console.log('Nada modificado.');
  } else {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `products_backup_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}`;
    // $out reemplaza la colección destino: nunca pisar un backup anterior del mismo minuto
    const taken = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
    let backup = stamp;
    for (let n = 2; taken.has(backup); n++) backup = `${stamp}_${n}`;
    await products.aggregate([{ $match: {} }, { $out: backup }]).toArray();
    console.log(`Backup: ${backup} (${await db.collection(backup).countDocuments()} docs)`);

    const conv = await products.updateMany({ price: { $type: 'string' } }, [
      { $set: { price: { $convert: { input: '$price', to: 'double', onError: '$price', onNull: '$price' } } } },
    ]);
    console.log(`Precios convertidos: ${conv.modifiedCount}`);

    let assigned = 0;
    for (const p of withReviews) {
      const $set = {};
      const filter = { _id: p._id };
      p.reviews.forEach((r, i) => {
        if (r.id) return;
        $set[`reviews.${i}.id`] = randomUUID().slice(0, 8);
        filter[`reviews.${i}.id`] = { $exists: false };
      });
      if (Object.keys($set).length) {
        const r = await products.updateOne(filter, { $set });
        if (r.modifiedCount) assigned += Object.keys($set).length;
      }
    }
    console.log(`Ids de reseña asignados: ${assigned}`);

    if (!dups.length) {
      const idx = (await products.indexes()).find((i) => i.key && Object.keys(i.key).join() === 'id' && i.key.id === 1);
      if (idx && !idx.unique) {
        await products.dropIndex(idx.name);
        console.log(`Índice no único ${idx.name} reemplazado`);
      }
      if (!idx || !idx.unique) await products.createIndex({ id: 1 }, { unique: true });
      console.log('Índice único products.id OK');
    }
  }
} finally {
  await client.close();
}
