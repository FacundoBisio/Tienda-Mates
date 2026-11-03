import type { OrderStatus } from '@/types';

export const CATEGORY_LABELS: Record<string, string> = {
  MATES: 'Mates',
  TERMOS: 'Termos',
  YERBAS: 'Yerbas',
  BOMBILLAS: 'Bombillas',
  ACCESORIOS: 'Accesorios',
  COMBOS: 'Combos',
};

export const CATEGORY_KEYS = Object.keys(CATEGORY_LABELS);

export const MATES_SUBS = ['Camioneros', 'Imperiales', 'Torpedos'];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

const ars = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

export function formatARS(n: number): string {
  return ars.format(Number.isFinite(n) ? n : 0);
}

const dateFmt = new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '—' : dateFmt.format(d);
}

export function categoryLabel(topKey: string, subKey?: string): string {
  const top = CATEGORY_LABELS[topKey] ?? topKey;
  return subKey ? `${top} · ${subKey}` : top;
}

export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-');
}

/** Normaliza para búsquedas: sin acentos, minúsculas. */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export type StockState = 'agotado' | 'bajo' | 'ok';

export function stockState(stock: number, threshold: number): StockState {
  if (stock <= 0) return 'agotado';
  if (stock <= threshold) return 'bajo';
  return 'ok';
}
