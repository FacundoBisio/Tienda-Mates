'use client';

import { usePathname } from 'next/navigation';
import { resolvePendingTransition, useIsoLayoutEffect } from '@/lib/viewTransition';

/** Cierra la View Transition pendiente cuando la ruta nueva ya se pintó en el DOM. */
export default function ViewTransitions() {
  const pathname = usePathname();
  useIsoLayoutEffect(() => {
    resolvePendingTransition();
  }, [pathname]);
  return null;
}
