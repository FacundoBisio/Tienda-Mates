'use client';

import { useEffect, useRef } from 'react';
import { toast } from 'react-toastify';

export class ApiError extends Error {
  constructor(message: string, public status: number, public data?: unknown) {
    super(message);
  }
}

type Init = Omit<RequestInit, 'body'> & { body?: unknown };

/**
 * fetch para /api/admin: serializa JSON, redirige al login con 401
 * y convierte { error } del servidor en ApiError con mensaje legible.
 */
export async function api<T = unknown>(url: string, init: Init = {}): Promise<T> {
  const { body, headers, ...rest } = init;
  const isRaw = body instanceof FormData || typeof body === 'string';
  const res = await fetch(url, {
    ...rest,
    headers: isRaw || body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : isRaw ? (body as BodyInit) : JSON.stringify(body),
  });

  if (res.status === 401) {
    window.location.href = `/admin/login?next=${encodeURIComponent(window.location.pathname)}`;
    throw new ApiError('Tu sesión venció. Volvé a ingresar.', 401);
  }

  const type = res.headers.get('content-type') ?? '';
  const data = type.includes('application/json') ? await res.json().catch(() => null) : await res.text();

  if (!res.ok) {
    const msg = (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string')
      ? data.error
      : `Error del servidor (${res.status})`;
    throw new ApiError(msg, res.status, data);
  }
  return data as T;
}

export const notify = {
  ok: (msg: string) => toast.success(msg),
  error: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Algo salió mal. Probá de nuevo.'),
};

/** Enfoca el input al apretar "/" (salvo que ya se esté escribiendo en otro campo). */
export function useSlashFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      e.preventDefault();
      ref.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return ref;
}
