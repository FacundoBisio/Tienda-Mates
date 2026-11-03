'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ComponentProps, MouseEvent } from 'react';
import { navigate } from '@/lib/viewTransition';

type Props = Omit<ComponentProps<typeof Link>, 'href'> & { href: string };

/**
 * next/link que navega con View Transition en click izquierdo sin modificadores.
 * Los hijos con `data-vt="nombre"` reciben ese view-transition-name sólo durante esta navegación
 * (así no hay nombres duplicados entre tarjetas hermanas). Se buscan dentro del `[data-vt-scope]`
 * más cercano (p. ej. toda la ProductCard) o del propio link.
 * Un destino fijo con `data-vt-dest="nombre"` en la página actual se apaga mientras tanto
 * (p. ej. la imagen de la ficha al tocar un relacionado), si no el nombre quedaría duplicado.
 */
export default function TransitionLink({ href, onClick, replace, ...rest }: Props) {
  const router = useRouter();

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (e.currentTarget.target && e.currentTarget.target !== '_self') return;
    e.preventDefault();
    const scope = e.currentTarget.closest<HTMLElement>('[data-vt-scope]') ?? e.currentTarget;
    const named = Array.from(scope.querySelectorAll<HTMLElement>('[data-vt]'));
    const dests = named.flatMap((el) => Array.from(document.querySelectorAll<HTMLElement>(`[data-vt-dest="${el.dataset.vt}"]`)));
    dests.forEach((el) => { el.style.setProperty('view-transition-name', 'none'); });
    named.forEach((el) => { el.style.setProperty('view-transition-name', el.dataset.vt ?? ''); });
    const vt = navigate(router, href, { replace });
    const clear = () => [...named, ...dests].forEach((el) => el.style.removeProperty('view-transition-name'));
    if (vt) vt.finished.finally(clear);
    else clear();
  }

  return <Link href={href} replace={replace} onClick={handleClick} {...rest} />;
}
