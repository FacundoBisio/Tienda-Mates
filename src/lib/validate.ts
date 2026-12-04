import { NextResponse, type NextRequest } from 'next/server';
import type { FlatProduct } from './productsDb';
import type { OrderCustomer } from '@/types';
import { MAX_GALLERY, cleanImagePath, saleEndIso, saleEnded } from './pure';

export const TOP_KEYS = ['MATES', 'TERMOS', 'YERBAS', 'BOMBILLAS', 'ACCESORIOS', 'COMBOS'] as const;
export type TopKey = (typeof TOP_KEYS)[number];
export const ID_RE = /^[a-z0-9-]{1,80}$/;
export const MAX_PRICE = 100_000_000;

export class HttpError extends Error {
  constructor(public status: number, message: string, public extra?: Record<string, unknown>) {
    super(message);
  }
}

export function fail(status: number, message: string, extra?: Record<string, unknown>): never {
  throw new HttpError(status, message, extra);
}

// Envuelve un route handler: HttpError → { error } con su status; cualquier otro error → 500 genérico.
export function route<C>(fn: (req: NextRequest, ctx: C) => Promise<Response>) {
  return async (req: NextRequest, ctx: C): Promise<Response> => {
    try {
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) {
        return NextResponse.json({ error: e.message, ...e.extra }, { status: e.status });
      }
      console.error('[api]', e);
      return NextResponse.json({ error: 'Error del servidor. Probá de nuevo en un momento.' }, { status: 500 });
    }
  };
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    fail(400, 'JSON inválido');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'JSON inválido');
  return body as Record<string, unknown>;
}

export function str(v: unknown, label: string, max: number, min = 0): string {
  if (typeof v !== 'string') fail(400, `${label} tiene que ser texto`);
  const t = v.trim();
  if (t.length < min) fail(400, `${label} es obligatorio`);
  if (t.length > max) fail(400, `${label} puede tener hasta ${max} caracteres`);
  return t;
}

export function num(v: unknown, label: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(400, `${label} tiene que ser un número`);
  if (v < min || v > max) fail(400, `${label} tiene que estar entre ${min} y ${max.toLocaleString('es-AR')}`);
  return v;
}

export function int(v: unknown, label: string, min: number, max: number): number {
  const n = num(v, label, min, max);
  if (!Number.isInteger(n)) fail(400, `${label} tiene que ser un número entero`);
  return n;
}

export function bool(v: unknown, label: string): boolean {
  if (typeof v !== 'boolean') fail(400, `${label} tiene que ser verdadero o falso`);
  return v;
}

export function oneOf<T extends string>(v: unknown, label: string, options: readonly T[]): T {
  if (typeof v !== 'string' || !(options as readonly string[]).includes(v)) {
    fail(400, `${label} no es válido (opciones: ${options.join(', ')})`);
  }
  return v as T;
}

export function slugId(v: unknown, label = 'El id'): string {
  if (typeof v !== 'string' || !ID_RE.test(v)) {
    fail(400, `${label} sólo puede tener minúsculas, números y guiones (máx. 80)`);
  }
  return v;
}

export function imageUrl(v: unknown): string {
  const t = cleanImagePath(str(v, 'La imagen', 500, 1));
  // "//host" es una URL protocol-relative, no una ruta local
  const ok = t.startsWith('https://') || (t.startsWith('/') && !t.startsWith('//'));
  if (!ok) fail(400, 'La imagen tiene que ser una ruta que empiece con "/" o una URL https://');
  return t;
}

export function galleryUrls(v: unknown): string[] {
  if (!Array.isArray(v)) fail(400, 'Las fotos extra tienen que ser una lista');
  if (v.length > MAX_GALLERY) fail(400, `Máximo ${MAX_GALLERY} fotos extra`);
  return v.map(imageUrl);
}

/** Día de fin de una oferta ("YYYY-MM-DD", hoy o después) → ISO del fin de ese día en Argentina. */
export function saleEndDay(v: unknown): string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail(400, 'La fecha de fin de la oferta no es válida');
  const iso = saleEndIso(v);
  if (!Number.isFinite(Date.parse(iso))) fail(400, 'La fecha de fin de la oferta no es válida');
  if (saleEnded(iso)) fail(400, 'La fecha de fin de la oferta ya pasó');
  return iso;
}

export type ProductSet = Partial<Omit<FlatProduct, 'reviews' | 'href'>>;

// Valida los campos editables de un producto. partial=false exige los obligatorios (alta).
// unsetSub=true cuando la categoría deja de ser MATES y hay que borrar _subKey.
export function productFields(body: Record<string, unknown>, partial: boolean): { set: ProductSet; unsetSub: boolean; unsetSale: boolean; unsetSource: boolean } {
  const set: ProductSet = {};
  const has = (k: string) => body[k] !== undefined;

  if (!partial || has('name')) set.name = str(body.name, 'El nombre', 120, 1);
  if (!partial || has('price')) set.price = num(body.price, 'El precio', 0, MAX_PRICE);
  if (!partial || has('stock')) set.stock = int(body.stock, 'El stock', 0, 1_000_000);
  if (has('description')) set.description = str(body.description, 'La descripción', 2000);
  if (!partial || has('image')) set.image = imageUrl(body.image);
  if (has('gallery')) set.gallery = galleryUrls(body.gallery);
  // Original de la portada: null/"" = ya no hay (la portada se cambió a mano o se pasó una foto extra)
  let unsetSource = false;
  if (has('imageSource')) {
    if (body.imageSource === null || body.imageSource === '') unsetSource = true;
    else set.imageSource = imageUrl(body.imageSource);
  }
  if (has('hidden')) set.hidden = bool(body.hidden, 'Oculto');
  if (has('featured')) set.featured = bool(body.featured, 'Destacado');
  if (!partial || has('_topKey')) set._topKey = oneOf(body._topKey, 'La categoría', TOP_KEYS);
  if (has('_subKey') && body._subKey !== null && body._subKey !== '') {
    set._subKey = str(body._subKey, 'La subcategoría', 40, 1);
  }

  // Oferta: compareAtPrice null/"" = sacar la oferta
  let unsetSale = false;
  if (has('compareAtPrice')) {
    if (body.compareAtPrice === null || body.compareAtPrice === '') unsetSale = true;
    else {
      set.compareAtPrice = num(body.compareAtPrice, 'El precio anterior', 0, MAX_PRICE);
      if (set.price !== undefined && set.compareAtPrice <= set.price) fail(400, 'El precio anterior tiene que ser mayor al precio de oferta');
      if (has('saleLabel') && body.saleLabel) set.saleLabel = str(body.saleLabel, 'El motivo de la oferta', 30);
      if (has('saleEndsAt') && body.saleEndsAt) set.saleEndsAt = saleEndDay(body.saleEndsAt);
    }
  }

  let unsetSub = false;
  if (set._topKey === 'MATES' && !set._subKey) fail(400, 'Elegí la subcategoría del mate');
  if (set._topKey && set._topKey !== 'MATES') {
    delete set._subKey;
    unsetSub = true;
  }
  return { set, unsetSub, unsetSale, unsetSource };
}

const PHONE_RE = /^[0-9 +()-]*$/;
export const DELIVERY = ['envio', 'retiro'] as const;

export function phone(v: unknown, label = 'El teléfono'): string {
  const t = str(v, label, 30, 1);
  if (!PHONE_RE.test(t)) fail(400, `${label} sólo puede tener números, espacios, +, - y paréntesis`);
  return t;
}

// Datos del cliente en pedidos cargados a mano; los campos vacíos se omiten.
export function orderCustomer(v: unknown): OrderCustomer {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(400, 'Los datos del cliente no son válidos');
  const raw = v as Record<string, unknown>;
  const out: OrderCustomer = {};
  const name = raw.name === undefined || raw.name === null ? '' : str(raw.name, 'El nombre del cliente', 80);
  const phone = raw.phone === undefined || raw.phone === null ? '' : str(raw.phone, 'El teléfono', 30);
  const city = raw.city === undefined || raw.city === null ? '' : str(raw.city, 'La localidad', 60);
  if (!PHONE_RE.test(phone)) fail(400, 'El teléfono sólo puede tener números, espacios, +, - y paréntesis');
  if (name) out.name = name;
  if (phone) out.phone = phone;
  if (city) out.city = city;
  if (raw.delivery !== undefined && raw.delivery !== null && raw.delivery !== '') out.delivery = oneOf(raw.delivery, 'La forma de entrega', DELIVERY);
  return out;
}
