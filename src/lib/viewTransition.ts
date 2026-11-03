import { useEffect, useLayoutEffect } from 'react';
import type { useRouter } from 'next/navigation';

type Router = ReturnType<typeof useRouter>;
type VTDocument = Document & {
  startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<void> };
};

// En el server useLayoutEffect avisa; en el cliente lo necesitamos para resolver antes del paint
export const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

let pending: (() => void) | null = null;

/** Lo llama <ViewTransitions/> cuando el pathname nuevo ya está en el DOM. */
export function resolvePendingTransition() {
  pending?.();
}

/**
 * Navega con View Transition si el navegador la soporta y no hay reduced-motion.
 * Devuelve la transición (o undefined si fue navegación normal).
 */
export function navigate(router: Router, href: string, { replace = false }: { replace?: boolean } = {}) {
  const go = () => (replace ? router.replace(href) : router.push(href));
  const doc = document as VTDocument;
  const samePath = new URL(href, location.href).pathname === location.pathname;
  // Mismo pathname: el listener no se dispararía y la página quedaría congelada hasta el timeout
  if (!doc.startViewTransition || samePath || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    go();
    return undefined;
  }
  return doc.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          if (pending === finish) pending = null;
          resolve();
        };
        const timer = setTimeout(finish, 1200);
        pending?.();
        pending = finish;
        go();
      }),
  );
}
