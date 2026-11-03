'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ComponentProps, MouseEvent } from 'react';
import { navigate } from '@/lib/viewTransition';

type Props = Omit<ComponentProps<typeof Link>, 'href'> & { href: string };

/**
 * next/link que navega con View Transition en click izquierdo sin modificadores.
 * Los hijos con `data-vt="nombre"` reciben ese view-transition-name sólo durante esta navegación
 * (así no hay nombres duplicados entre tarjetas hermanas).
 */
export default function TransitionLink({ href, onClick, replace, ...rest }: Props) {
  const router = useRouter();

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (e.currentTarget.target && e.currentTarget.target !== '_self') return;
    e.preventDefault();
    const named = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-vt]'));
    named.forEach((el) => { el.style.setProperty('view-transition-name', el.dataset.vt ?? ''); });
    const vt = navigate(router, href, { replace });
    const clear = () => named.forEach((el) => el.style.removeProperty('view-transition-name'));
    if (vt) vt.finished.finally(clear);
    else clear();
  }

  return <Link href={href} replace={replace} onClick={handleClick} {...rest} />;
}
