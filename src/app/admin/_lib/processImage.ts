// Procesa la foto en el navegador antes de subirla: quita el fondo (opcional), achica, pone el logo y la pasa a .webp.
// Así lo que viaja al server pesa ~100–300 KB aunque la foto del celular pese 10 MB.

export type Bg = 'original' | string; // 'original' o un color CSS (#ffffff)

export type ProcessOptions = {
  bg: Bg;
  logo: boolean;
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

export async function processImage(file: File, { bg, logo, onStep }: ProcessOptions): Promise<File> {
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

  // Salida cuadrada como las cards de la tienda (así el logo no queda recortado):
  // con fondo de color el producto entra entero centrado; con "Original" se recorta al centro.
  const fit = bg !== 'original';
  const side = fit ? Math.max(img.width, img.height) : Math.min(img.width, img.height);
  const scale = Math.min(1, MAX_SIDE / side);
  const w = Math.round(side * scale);
  const h = w;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  if (fit) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  }
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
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
