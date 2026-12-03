// Funciones puras (sin imports) para poder verificarlas aisladas.

export type CsvRow = { line: number; cells: string[] };

// RFC 4180: comillas dobles, "" como escape, comas y saltos de línea dentro de comillas, BOM opcional.
// `line` es la línea física donde empieza el registro (1 = header).
export function parseCsv(text: string): CsvRow[] {
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let cell = '';
  let inQuotes = false;
  let line = 1;
  let rowLine = 1;

  const endRow = () => {
    cells.push(cell);
    // Ignora filas totalmente vacías (p. ej. salto de línea final)
    if (cells.length > 1 || cells[0] !== '') rows.push({ line: rowLine, cells });
    cells = [];
    cell = '';
  };

  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++; }
        else inQuotes = false;
      } else {
        if (c === '\n') line++;
        cell += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      cells.push(cell);
      cell = '';
    } else if (c === '\r' || c === '\n') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      endRow();
      line++;
      rowLine = line;
    } else {
      cell += c;
    }
  }
  if (cell !== '' || cells.length > 0) endRow();
  return rows;
}

export function toCsv(rows: (string | number | boolean | null | undefined)[][]): string {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const t = v === null || v === undefined ? '' : String(v);
          return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
        })
        .join(',')
    )
    .join('\r\n') + '\r\n';
}

export type PriceMode = 'percent' | 'amount';

// round = 0 → sólo limpia decimales flotantes (2 decimales); si no, redondea al múltiplo más cercano.
export function computeNewPrice(before: number, mode: PriceMode, value: number, round: number): number {
  const raw = mode === 'percent' ? before * (1 + value / 100) : before + value;
  return round > 0 ? Math.round(raw / round) * round : Math.round(raw * 100) / 100;
}

export type StockAction = 'apply' | 'restore' | null;

// Confirmado/entregado descuentan stock una sola vez; pendiente/cancelado lo devuelven.
export function stockAction(stockApplied: boolean, nextStatus: string): StockAction {
  const consumes = nextStatus === 'confirmado' || nextStatus === 'entregado';
  if (consumes && !stockApplied) return 'apply';
  if (!consumes && stockApplied) return 'restore';
  return null;
}

// <id>-copia, <id>-copia-2, … respetando el largo máximo de id (80).
export function copyId(base: string, n: number): string {
  const suffix = n === 1 ? '-copia' : `-copia-${n}`;
  return base.slice(0, 80 - suffix.length).replace(/-+$/, '') + suffix;
}

export function parseCsvBool(v: string): boolean | null {
  const t = v.trim().toLowerCase();
  if (['true', '1', 'si', 'sí', 'x'].includes(t)) return true;
  if (['false', '0', 'no', ''].includes(t)) return false;
  return null;
}

// Oferta visible sólo si el precio anterior es mayor al actual
export function saleInfo(p: { price: number; compareAtPrice?: number; saleLabel?: string; saleEndsAt?: string }) {
  const before = Number(p.compareAtPrice);
  const price = Number(p.price);
  if (!(before > price) || !(price >= 0)) return null;
  return { before, pct: Math.round((1 - price / before) * 100), label: p.saleLabel || 'Oferta', ends: saleEndText(p.saleEndsAt) };
}

/** "YYYY-MM-DD" (día elegido en el admin) → fin de ese día en Argentina. */
export const saleEndIso = (day: string) => `${day}T23:59:59-03:00`;

/** Hoy en Argentina como "YYYY-MM-DD" (mínimo del selector de fecha). */
export const todayAR = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);

export const saleEnded = (iso: string | undefined, now = Date.now()) => !!iso && Date.parse(iso) < now;

// "Hasta el dom 7/12": sólo la fecha (sin "hoy"/"mañana") para que el HTML cacheado no quede mintiendo
const DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export function saleEndText(iso: string | undefined): string | null {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return null;
  const d = new Date(t - 3 * 3600_000); // hora argentina (sin horario de verano)
  return `Hasta el ${DAYS[d.getUTCDay()]} ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
}

export const MAX_GALLERY = 8; // fotos extra por producto

export const CSV_HEADER = ['id', 'name', 'price', 'stock', 'category', 'subcategory', 'description', 'image', 'hidden', 'featured', 'gallery', 'compareAtPrice', 'saleLabel'];

export type OrderLineInput = { id: string; quantity: number; price?: number };

// Unifica líneas del mismo producto: suma cantidades (tope 99) y conserva el primer precio especial que venga.
export function mergeOrderLines(lines: OrderLineInput[]): OrderLineInput[] {
  const byId = new Map<string, OrderLineInput>();
  for (const l of lines) {
    const prev = byId.get(l.id);
    if (!prev) byId.set(l.id, { ...l });
    else {
      prev.quantity = Math.min(99, prev.quantity + l.quantity);
      if (prev.price === undefined) prev.price = l.price;
    }
  }
  return [...byId.values()];
}

export function orderTotal(items: { price: number; quantity: number }[]): number {
  return Math.round(items.reduce((s, i) => s + i.price * i.quantity, 0) * 100) / 100;
}

// Link wa.me: sólo dígitos; sin código de país se asume Argentina celular (549).
export function waLink(phone: string): string {
  let d = phone.replace(/\D/g, '').replace(/^0+/, '');
  if (d.startsWith('549')) d = d.slice(3);
  else if (d.startsWith('54')) d = d.slice(2);
  // Celular local con "15" (ej. 351 15 555 1234): son 12 dígitos; WhatsApp lo quiere sin el 15.
  if (d.length === 12) {
    const areaLen = [2, 3, 4].find((n) => d.slice(n, n + 2) === '15');
    if (areaLen) d = d.slice(0, areaLen) + d.slice(areaLen + 2);
  }
  return `https://wa.me/549${d}`;
}

// Cuántos destacados muestra la home. Acá (sin imports) para usarlo también en el admin cliente.
export const MAX_FEATURED = 6;

// Un destacado oculto o sin stock no vende: la home no lo muestra.
export const isShowable = (p: { hidden?: boolean; stock: number }) => !p.hidden && p.stock > 0;

// Rutas de imagen viejas quedaron guardadas con formato Windows (C:\Users\...\public\images\... o public\images\...).
// Las deja como "/images/..." (servible desde public/); URLs http(s)/blob/data pasan tal cual.
export function cleanImagePath(path?: string | null): string {
  const p = (path ?? '').trim().replace(/\\/g, '/');
  if (!p) return '';
  if (/^(https?:|blob:|data:)/.test(p)) return p;
  const i = p.indexOf('/images/');
  if (i !== -1) return p.slice(i);
  if (p.startsWith('images/')) return `/${p}`;
  return p.startsWith('/') ? p : `/${p}`;
}
