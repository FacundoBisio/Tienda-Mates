'use client';

import { usePathname } from 'next/navigation';
import { resolvePendingTransition, useIsoLayoutEffect } from '@/lib/viewTransition';

/**
 * Cierra la View Transition pendiente cuando la ruta nueva ya se pintó en el DOM.
 * Si la página nueva tiene un destino de elemento compartido (la imagen de la ficha) que todavía
 * no cargó, espera hasta 300 ms: si no, la card viajaría hacia un cuadro vacío.
 * Back/forward: sin transición a propósito; envolver el popstate de Next en startViewTransition
 * compite con su restauración de scroll y con el gesto de "atrás" nativo de iOS/Android.
 */
export default function ViewTransitions() {
  const pathname = usePathname();
  useIsoLayoutEffect(() => {
    const img = document.querySelector<HTMLImageElement>('[data-vt-dest] img');
    if (!img || img.complete) { resolvePendingTransition(); return; }
    const done = () => { clearTimeout(t); resolvePendingTransition(); };
    const t = setTimeout(done, 300);
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
    return () => { clearTimeout(t); img.removeEventListener('load', done); img.removeEventListener('error', done); };
  }, [pathname]);
  return null;
}
