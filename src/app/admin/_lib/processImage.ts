// Procesa la foto en el navegador antes de subirla: quita el fondo (opcional), achica, pone el logo y la pasa a .webp.
// Así lo que viaja al server pesa ~100–300 KB aunque la foto del celular pese 10 MB.

export type Bg = 'original' | string; // 'original' o un color CSS (#ffffff)

export type ProcessOptions = {
  bg: Bg;
  logo: boolean;
  fill?: number; // con fondo quitado: cuánto del cuadro ocupa el producto (0.6–0.95)
  frame?: 'auto' | 'original'; // original: no recentrar (sólo cambia el fondo y pone el logo)
  onStep?: (step: 'fondo' | 'optimizando') => void;
};

const MAX_SIDE = 1600;
const QUALITY = 0.85;
// Se carga desde la CDN sólo cuando se usa (el modelo ~40 MB queda cacheado por el navegador).
// shortcut: versión fija desde jsDelivr; si la CDN cae, "Original" sigue funcionando.
const BG_REMOVAL_URL = 'https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.6.0/+esm';

type RemoveBackground = (img: Blob) => Promise<Blob>;
let removerPromise: Promise<RemoveBackground> | null = null;

function loadRemover(): Promise<RemoveBackground> {
  removerPromise ??= import(/* webpackIgnore: true */ BG_REMOVAL_URL)
    .then((m: { removeBackground: RemoveBackground }) => m.removeBackground)
    .catch((e) => { removerPromise = null; throw e; });
  return removerPromise;
}

let logoPromise: Promise<ImageBitmap> | null = null;
function loadLogo(): Promise<ImageBitmap> {
  logoPromise ??= fetch('/Logo.png')
    .then((r) => r.blob())
    .then((b) => createImageBitmap(b))
    .catch((e) => { logoPromise = null; throw e; });
  return logoPromise;
}

// Caja del producto: píxeles no transparentes después de quitar el fondo (se mide en una copia chica, es rápido)
export function subjectBox(alpha: Uint8ClampedArray, width: number, height: number, threshold = 20) {
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[(y * width + x) * 4 + 3] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export const touchesEdge = (b: { x: number; y: number; w: number; h: number }, width: number, height: number) =>
  b.x <= 1 || b.y <= 1 || b.x + b.w >= width - 1 || b.y + b.h >= height - 1;

function measureSubject(img: ImageBitmap) {
  const k = Math.min(1, 400 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * k));
  c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, c.width, c.height);
  const box = subjectBox(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  // margen de 1 px de la copia chica para no comerse el borde del producto
  return box && {
    x: Math.max(0, (box.x - 1) / k),
    y: Math.max(0, (box.y - 1) / k),
    w: Math.min(img.width, (box.w + 2) / k),
    h: Math.min(img.height, (box.h + 2) / k),
    // Toca el borde (p. ej. el brazo que sostiene el mate entra de costado): recentrar dejaría la mano en el medio
    cut: touchesEdge(box, c.width, c.height),
    left: box.x <= 1,
    right: box.x + box.w >= c.width - 1,
    top: box.y <= 1,
    bottom: box.y + box.h >= c.height - 1,
  };
}

/** Copia del original sin tocar (sin fondo nuevo, sin recorte ni logo), achicada a 1600 px: base para regenerar. */
export async function sourceCopy(file: File): Promise<File> {
  let img: ImageBitmap;
  try {
    img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No se pudo leer la imagen. Si es HEIC (iPhone), exportala como JPG primero.');
  }
  const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * k);
  canvas.height = Math.round(img.height * k);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.9));
  if (!blob) throw new Error('El navegador no pudo generar la imagen.');
  const ext = blob.type === 'image/webp' ? 'webp' : 'png';
  return new File([blob], `original.${ext}`, { type: blob.type });
}

export async function processImage(file: File, { bg, logo, fill = 0.8, frame = 'auto', onStep }: ProcessOptions): Promise<File> {
  let source: Blob = file;
  if (bg !== 'original') {
    onStep?.('fondo');
    try {
      source = await (await loadRemover())(file);
    } catch (e) {
      console.error('[processImage] quitar fondo', e);
      throw new Error('No se pudo quitar el fondo. Revisá la conexión o probá con "Original".');
    }
  }

  onStep?.('optimizando');
  let img: ImageBitmap;
  try {
    // imageOrientation: respeta la rotación EXIF de las fotos del celular
    img = await createImageBitmap(source, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No se pudo leer la imagen. Si es HEIC (iPhone), exportala como JPG primero.');
  }

  // Salida cuadrada como las cards de la tienda (así el logo no queda recortado).
  // - Fondo "Original": recorte cuadrado al centro (no hay color para completar).
  // - "Centrar el producto" con el producto suelto: recorte alrededor del producto, ocupando `fill` del cuadro.
  // - "Como la foto", o el producto toca el borde (mano/brazo): la foto entera sin recortar; lo que falta para el
  //   cuadrado se completa con el color, pegando la foto al borde por donde entra el brazo.
  const subject = bg !== 'original' ? measureSubject(img) : null;
  let box = { x: 0, y: 0, w: img.width, h: img.height };
  let side: number;
  let ox: number; // posición de la foto dentro del cuadro (en px de la foto original)
  let oy: number;
  if (!subject) {
    side = Math.min(img.width, img.height);
    if (bg === 'original') box = { x: (img.width - side) / 2, y: (img.height - side) / 2, w: side, h: side };
    else side = Math.max(img.width, img.height);
    ox = (side - box.w) / 2;
    oy = (side - box.h) / 2;
  } else if (frame === 'auto' && !subject.cut) {
    box = subject;
    side = Math.max(box.w, box.h) / Math.min(0.95, Math.max(0.5, fill));
    ox = (side - box.w) / 2;
    oy = (side - box.h) / 2;
  } else {
    side = Math.max(img.width, img.height);
    const anchor = (start: boolean, end: boolean, free: number) => (start && !end ? 0 : end && !start ? free : free / 2);
    ox = anchor(subject.left, subject.right, side - img.width);
    oy = anchor(subject.top, subject.bottom, side - img.height);
  }
  const scale = Math.min(1, MAX_SIDE / side);
  const w = Math.round(side * scale);
  const h = w;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  if (bg !== 'original') {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, box.x, box.y, box.w, box.h, ox * scale, oy * scale, box.w * scale, box.h * scale);
  img.close();

  if (logo) {
    const l = await loadLogo();
    const lw = Math.round(w * 0.15);
    const lh = Math.round(lw * (l.height / l.width));
    const m = Math.round(Math.min(w, h) * 0.03);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(l, w - lw - m, h - lh - m, lw, lh);
    ctx.globalAlpha = 1;
  }

  const toBlob = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, QUALITY));
  let blob = await toBlob('image/webp');
  // Safari viejo no codifica webp y devuelve PNG (pesado): ahí usamos JPG
  if (blob && blob.type !== 'image/webp') blob = await toBlob('image/jpeg');
  if (!blob) throw new Error('El navegador no pudo generar la imagen.');
  const base = file.name.replace(/\.[^.]+$/, '') || 'foto';
  return new File([blob], `${base}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, { type: blob.type });
}
