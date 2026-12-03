// Pasa las fotos de public/images (jpg/jpeg/png) a .webp y actualiza las rutas en productsData.json y en Mongo.
//
//   node scripts/convert-to-webp.mjs                   → DRY RUN: lista lo que haría
//   node scripts/convert-to-webp.mjs --apply           → convierte y actualiza rutas (backup de products antes)
//   node scripts/convert-to-webp.mjs --apply --delete  → además borra los originales que ya nada usa
//   --skip-db  → no toca Mongo (usar antes del deploy: los .webp todavía no están online)
//
// Si ya existe un .webp con el mismo nombre, se usa ese. Lado mayor máx. 1600 px, calidad 80.
// Nunca borra un original que siga nombrado en src/ (se avisa para cambiarlo a mano).
// Necesita sharp:  npm i -D sharp
// Lee MONGODB_URI del entorno o de .env.local (sin URI, sólo actualiza el JSON).

import { existsSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const APPLY = process.argv.includes('--apply');
const DELETE = process.argv.includes('--delete');
const SKIP_DB = process.argv.includes('--skip-db');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const JSON_PATH = join(ROOT, 'src', 'data', 'productsData.json');

let sharp;
if (APPLY) {
  try {
    sharp = (await import('sharp')).default;
  } catch {
    console.error('Falta sharp. Instalalo con:  npm i -D sharp');
    process.exit(1);
  }
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const toUrl = (abs) => '/' + relative(PUBLIC, abs).replace(/\\/g, '/');
const kb = (n) => `${Math.round(n / 1024)} KB`;

// 1. Qué convertir
const originals = walk(join(PUBLIC, 'images')).filter((f) => /\.(jpe?g|png)$/i.test(f));
const map = new Map(); // "/images/x.jpeg" → "/images/x.webp"
let before = 0;
let after = 0;
for (const src of originals) {
  const dest = src.replace(/\.(jpe?g|png)$/i, '.webp');
  const exists = existsSync(dest);
  map.set(toUrl(src), toUrl(dest));
  before += statSync(src).size;
  if (exists) {
    after += statSync(dest).size;
    console.log(`= ${toUrl(src)}  (ya hay .webp)`);
    continue;
  }
  if (!APPLY) {
    console.log(`+ ${toUrl(src)}  → .webp`);
    continue;
  }
  const info = await sharp(src)
    .rotate() // respeta la orientación EXIF
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(dest);
  after += info.size;
  console.log(`+ ${toUrl(src)}  ${kb(statSync(src).size)} → ${kb(info.size)}`);
}
console.log(`\n${originals.length} original(es).${APPLY ? ` Peso: ${kb(before)} → ${kb(after)}` : ''}`);

// Reemplaza rutas conocidas (también con formato viejo de Windows "\images\...")
const swap = (path) => {
  if (typeof path !== 'string') return path;
  const norm = path.trim().replace(/\\/g, '/');
  const i = norm.indexOf('/images/');
  const key = i === -1 ? norm : norm.slice(i);
  return map.get(key) ?? path;
};

// 2. JSON local
const jsonText = readFileSync(JSON_PATH, 'utf8');
const data = JSON.parse(jsonText);
let jsonChanges = 0;
const fixProduct = (p) => {
  if (!p || typeof p !== 'object') return;
  const img = swap(p.image);
  if (img !== p.image) { p.image = img; jsonChanges++; }
  if (Array.isArray(p.gallery)) p.gallery = p.gallery.map(swap);
};
(function visit(v) {
  if (Array.isArray(v)) v.forEach(visit);
  else if (v && typeof v === 'object') {
    if ('image' in v) fixProduct(v);
    else Object.values(v).forEach(visit);
  }
})(data);
console.log(`productsData.json: ${jsonChanges} ruta(s) a cambiar`);
if (APPLY && jsonChanges) writeFileSync(JSON_PATH, JSON.stringify(data, null, 2) + (jsonText.endsWith('\n') ? '\n' : ''));

// 3. Mongo
function loadUri() {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;
  try {
    const env = readFileSync(join(ROOT, '.env.local'), 'utf8');
    const m = env.match(/^\s*MONGODB_URI\s*=\s*(.+?)\s*$/m);
    if (m) return m[1].replace(/^["']|["']$/g, '');
  } catch { /* sin .env.local */ }
  return null;
}
const stillUsedInDb = new Set();
const uri = SKIP_DB ? null : loadUri();
if (!uri) {
  console.log(SKIP_DB ? '--skip-db: no se toca la base.' : 'Sin MONGODB_URI: no se toca la base.');
} else {
  const { MongoClient } = await import('mongodb');
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const col = client.db('ffmates').collection('products');
    const docs = await col.find({}, { projection: { _id: 1, id: 1, image: 1, gallery: 1 } }).toArray();
    const updates = [];
    for (const d of docs) {
      const image = swap(d.image);
      const gallery = Array.isArray(d.gallery) ? d.gallery.map(swap) : d.gallery;
      const changed = image !== d.image || JSON.stringify(gallery) !== JSON.stringify(d.gallery);
      if (changed) {
        updates.push({ updateOne: { filter: { _id: d._id }, update: { $set: { image, ...(gallery ? { gallery } : {}) } } } });
        console.log(`db ${d.id}: ${d.image} → ${image}`);
      }
      // Lo que quede apuntando a un original (p. ej. en dry run) no se borra
      for (const p of [image, ...(gallery ?? [])]) if (typeof p === 'string') stillUsedInDb.add(p);
    }
    console.log(`Mongo: ${updates.length} producto(s) a cambiar`);
    if (APPLY && updates.length) {
      const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
      const backup = `products_backup_webp_${stamp}`;
      await col.aggregate([{ $match: {} }, { $out: backup }]).toArray();
      console.log(`Backup en ${backup}`);
      const res = await col.bulkWrite(updates);
      console.log(`Actualizados: ${res.modifiedCount}`);
    }
  } finally {
    await client.close();
  }
}

// 4. Originales nombrados en el código
const code = walk(join(ROOT, 'src')).filter((f) => /\.(tsx?|css|mjs|json)$/.test(f) && !f.endsWith('productsData.json'))
  .map((f) => readFileSync(f, 'utf8')).join('\n');
const inCode = [...map.keys()].filter((u) => code.includes(u));
if (inCode.length) console.log(`\nNombrados en src/ (cambiar a .webp a mano, no se borran):\n  ${inCode.join('\n  ')}`);

// 5. Borrar originales
if (DELETE) {
  if (!APPLY) {
    console.log('\n--delete sólo funciona junto con --apply.');
  } else if (!uri) {
    console.log('\nSin MONGODB_URI no se borra nada: la base podría seguir usando los originales.');
  } else {
    let n = 0;
    for (const src of originals) {
      const url = toUrl(src);
      const webp = join(PUBLIC, map.get(url));
      if (!existsSync(webp) || inCode.includes(url) || stillUsedInDb.has(url)) continue;
      unlinkSync(src);
      n++;
    }
    console.log(`\nBorrados ${n} original(es).`);
  }
} else if (APPLY) {
  console.log('\nRevisá la tienda y, si todo se ve bien, corré de nuevo con --apply --delete para borrar los originales.');
}
if (!APPLY) console.log('\nDRY RUN. Correr con --apply para convertir y guardar.');
