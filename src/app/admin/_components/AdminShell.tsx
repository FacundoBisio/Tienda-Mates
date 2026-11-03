'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard, Package, ClipboardList, MessageSquareText, Settings, ExternalLink, LogOut,
} from 'lucide-react';
import type { Order } from '@/types';
import { api } from '../_lib/api';
import { cn } from './ui';

const NAV = [
  { href: '/admin', label: 'Resumen', Icon: LayoutDashboard },
  { href: '/admin/productos', label: 'Productos', Icon: Package },
  { href: '/admin/pedidos', label: 'Pedidos', Icon: ClipboardList },
  { href: '/admin/resenas', label: 'Reseñas', Icon: MessageSquareText },
  { href: '/admin/ajustes', label: 'Ajustes', Icon: Settings },
];

function isActive(pathname: string, href: string) {
  return href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/admin';
  const router = useRouter();
  const [pending, setPending] = useState(0);

  // Contador de pedidos pendientes; se refresca al navegar entre secciones.
  useEffect(() => {
    api<{ orders: Order[] }>('/api/admin/orders?status=pendiente')
      .then((d) => setPending(d.orders.length))
      .catch(() => {});
  }, [pathname]);

  async function logout() {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
  }

  return (
    <div className="lg:pl-60">
      {/* Sidebar desktop */}
      <aside className="on-dark lg:[view-transition-name:admin-brand] hidden lg:flex fixed inset-y-0 left-0 w-60 flex-col bg-brand-night text-brand-mist">
        <div className="px-5 h-16 flex items-center">
          <Link href="/admin" className="inline-block lg:[view-transition-name:admin-wordmark] font-serif text-xl text-white tracking-wide">FF.Mates</Link>
        </div>
        <nav aria-label="Secciones del panel" className="flex-1 px-3 py-2 space-y-0.5">
          {NAV.map(({ href, label, Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 h-10 text-sm transition-colors duration-150',
                  active ? 'bg-white/10 text-white font-medium' : 'hover:bg-white/5 hover:text-white',
                )}
              >
                <Icon className="w-[18px] h-[18px]" aria-hidden />
                <span className="flex-1">{label}</span>
                {href === '/admin/pedidos' && pending > 0 && (
                  <span className="rounded-md bg-[#F2C14E] px-1.5 text-xs font-semibold text-brand-contrast" aria-label={`${pending} pendientes`}>
                    {pending}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="px-3 py-3 border-t border-white/10 space-y-0.5">
          <a href="/" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-3 h-10 text-sm hover:bg-white/5 hover:text-white transition-colors duration-150">
            <ExternalLink className="w-[18px] h-[18px]" aria-hidden /> Ver tienda
          </a>
          <button onClick={logout} className="w-full flex items-center gap-3 rounded-lg px-3 h-10 text-sm hover:bg-white/5 hover:text-white transition-colors duration-150">
            <LogOut className="w-[18px] h-[18px]" aria-hidden /> Salir
          </button>
        </div>
      </aside>

      {/* Barra superior mobile */}
      <header className="on-dark max-lg:[view-transition-name:admin-brand] lg:hidden sticky top-0 z-30 flex items-center justify-between h-14 px-4 bg-brand-night text-brand-mist">
        <Link href="/admin" className="inline-block max-lg:[view-transition-name:admin-wordmark] font-serif text-lg text-white tracking-wide">FF.Mates</Link>
        <div className="flex items-center">
          <a href="/" target="_blank" rel="noreferrer" aria-label="Ver tienda" className="w-11 h-11 flex items-center justify-center hover:text-white">
            <ExternalLink className="w-5 h-5" aria-hidden />
          </a>
          <button onClick={logout} aria-label="Salir" className="w-11 h-11 flex items-center justify-center hover:text-white">
            <LogOut className="w-5 h-5" aria-hidden />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8 pb-28 lg:pb-10">{children}</main>

      {/* Tabs inferiores mobile */}
      <nav
        aria-label="Secciones del panel"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]"
      >
        {NAV.map(({ href, label, Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn('relative flex flex-col items-center justify-center gap-0.5 h-16 text-[11px]', active ? 'text-brand-dark font-semibold' : 'text-muted')}
            >
              <Icon className="w-5 h-5" aria-hidden />
              {label}
              {href === '/admin/pedidos' && pending > 0 && (
                <span className="absolute top-2 left-1/2 ml-2 min-w-[18px] rounded-full bg-[#F2C14E] px-1 text-[10px] font-semibold leading-[18px] text-brand-contrast">
                  {pending}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
