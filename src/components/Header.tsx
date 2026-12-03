'use client';

// src/components/Header.tsx
import React, { useEffect, useState, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCart } from '@/context/Cart';
import { CategoryIcon } from './Icons';

const categorias = [
  { slug: 'mates',      label: 'Mates'      },
  { slug: 'termos',     label: 'Termos'     },
  { slug: 'yerbas',     label: 'Yerbas'     },
  { slug: 'bombillas',  label: 'Bombillas'  },
  { slug: 'accesorios', label: 'Accesorios' },
  { slug: 'combos',     label: 'Combos'     },
];

export default function Header({ onCartOpen }: { onCartOpen: () => void }) {
  const [scrolled, setScrolled]     = useState(false);
  const [dropdownOpen, setDropdown] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropdownRef                 = useRef<HTMLLIElement>(null);
  const pathname                    = usePathname();
  const router                      = useRouter();
  const isHome                      = pathname === '/';
  const { cartCount: totalItems }   = useCart();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef              = useRef<HTMLInputElement>(null);
  const searchContainerRef          = useRef<HTMLDivElement>(null);
  const searchBtnRef                = useRef<HTMLButtonElement>(null);
  const dropdownBtnRef              = useRef<HTMLButtonElement>(null);
  const dropdownPanelRef            = useRef<HTMLDivElement>(null);
  const menuBtnRef                  = useRef<HTMLButtonElement>(null);
  const mobileRef                   = useRef<HTMLDivElement>(null);
  const badgeRef                    = useRef<HTMLSpanElement>(null);
  const prevCount                   = useRef(totalItems);
  const bumpReady                   = useRef(false);
  const panelOpen                   = mobileOpen || searchOpen || dropdownOpen;
  const panelOpenRef                = useRef(panelOpen);
  panelOpenRef.current              = panelOpen;

  // Paneles cerrados fuera del orden de tabulación (React 18 no conoce la prop inert)
  useEffect(() => {
    dropdownPanelRef.current?.toggleAttribute('inert', !dropdownOpen);
    searchContainerRef.current?.toggleAttribute('inert', !searchOpen);
    mobileRef.current?.toggleAttribute('inert', !mobileOpen);
  }, [dropdownOpen, searchOpen, mobileOpen]);

  useEffect(() => {
    if (searchOpen) setTimeout(() => searchInputRef.current?.focus({ preventScroll: true }), 50);
  }, [searchOpen]);

  // Esc cierra el panel abierto y devuelve el foco a su botón
  useEffect(() => {
    if (!dropdownOpen && !searchOpen && !mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (dropdownOpen) { setDropdown(false); dropdownBtnRef.current?.focus(); }
      if (searchOpen) { setSearchOpen(false); setSearchQuery(''); searchBtnRef.current?.focus(); }
      if (mobileOpen) { setMobileOpen(false); menuBtnRef.current?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [dropdownOpen, searchOpen, mobileOpen]);

  // shortcut: ignora cambios del primer segundo (hidratación del carrito desde localStorage); si tarda más, bumpea una vez al cargar.
  useEffect(() => { const t = setTimeout(() => { bumpReady.current = true; }, 1000); return () => clearTimeout(t); }, []);

  // Bump del badge al aumentar la cantidad
  useEffect(() => {
    if (bumpReady.current && totalItems > prevCount.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      badgeRef.current?.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }],
        { duration: 360, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
    }
    prevCount.current = totalItems;
  }, [totalItems]);

  const focusDropdownItem = (dir: 1 | -1 | 'first' | 'last') => {
    const items = Array.from(dropdownPanelRef.current?.querySelectorAll<HTMLElement>('a') ?? []);
    if (!items.length) return;
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = dir === 'first' ? 0 : dir === 'last' ? items.length - 1 : (i + dir + items.length) % items.length;
    items[next].focus();
  };

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const t = e.target as Node;
      if (searchContainerRef.current && !searchContainerRef.current.contains(t) && !searchBtnRef.current?.contains(t)) {
        setSearchOpen(false);
        setSearchQuery('');
      }
    };
    if (searchOpen) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [searchOpen]);

  // Mobile: el header se esconde al bajar y vuelve al subir (el CSS de .site-top lo limita a < md).
  // Siempre visible en los primeros 120px y nunca con un panel abierto (menú, búsqueda o carrito).
  useEffect(() => {
    const root = document.documentElement;
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 60);
      if (y <= 120 || panelOpenRef.current || document.body.style.overflow === 'hidden') {
        root.removeAttribute('data-header-hidden');
        lastY = y;
        return;
      }
      if (Math.abs(y - lastY) < 8) return; // ignora el temblor del scroll inercial
      root.toggleAttribute('data-header-hidden', y > lastY);
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); root.removeAttribute('data-header-hidden'); };
  }, []);

  useEffect(() => { if (panelOpen) document.documentElement.removeAttribute('data-header-hidden'); }, [panelOpen]);

  // Menú mobile abierto: el fondo no scrollea (mismo criterio que el carrito)
  useEffect(() => {
    if (!mobileOpen) return;
    const { body } = document;
    const prev = body.style.overflow;
    body.style.overflow = 'hidden';
    document.documentElement.setAttribute('data-menu-open', ''); // globals.css esconde el botón de WhatsApp
    return () => {
      body.style.overflow = prev;
      document.documentElement.removeAttribute('data-menu-open');
    };
  }, [mobileOpen]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => { setMobileOpen(false); setDropdown(false); }, [pathname]);

  const isTransparent = isHome && !scrolled && !mobileOpen;
  const textColor   = 'text-white';
  const hoverColor  = 'hover:text-[#a8c5a5]';
  const focusRing   = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9D6C7]';
  const iconBtn     = `tap w-11 h-11 flex items-center justify-center rounded-full ${textColor} transition-opacity ${focusRing}`;
  // Paneles: entran con opacity + translateY, salen más rápido; con reduced-motion sólo fade
  const panelMotion = (open: boolean) => open
    ? 'opacity-100 translate-y-0 duration-[var(--dur-ui)] ease-[var(--ease-out)] motion-reduce:duration-[120ms]'
    : 'opacity-0 -translate-y-2 motion-reduce:translate-y-0 pointer-events-none duration-[160ms] ease-[var(--ease-in)] motion-reduce:duration-[120ms]';

  return (
    <>
      <header className="relative isolate w-full border-b border-transparent">
        {/* Fondo y sombra en una capa aparte: el scroll sólo cambia su opacity */}
        <div
          aria-hidden="true"
          className={`absolute inset-x-0 top-0 -bottom-px -z-10 bg-[#3C503A]/95 backdrop-blur-xl border-b border-[#2d4a2b] shadow-lg transition-opacity duration-[var(--dur-panel)] ease-[var(--ease-out)] ${isTransparent ? 'opacity-0' : 'opacity-100'}`}
        />
        <nav className="max-w-7xl mx-auto flex items-center justify-between px-6 md:px-12 h-16">

          <Link
            href="/"
            className={`font-serif font-normal tracking-widest select-none text-xl ${textColor}`}
          >
            FFMATES
          </Link>

          <ul className="hidden md:flex items-center gap-8 text-[11px] tracking-[0.18em] font-semibold uppercase">
            <li>
              <a href="/#inicio" className={`${textColor} opacity-75 ${hoverColor} hover:opacity-100 transition-[color,opacity] ${focusRing}`}>Inicio</a>
            </li>
            <li>
              <a href="/#nosotros" className={`${textColor} opacity-75 ${hoverColor} hover:opacity-100 transition-[color,opacity] ${focusRing}`}>Nosotros</a>
            </li>

            <li
              className="relative"
              ref={dropdownRef}
              onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropdown(false); }}
            >
              <button
                ref={dropdownBtnRef}
                onClick={() => setDropdown(v => !v)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setDropdown(true);
                    // el panel deja de ser inert recién después del commit
                    requestAnimationFrame(() => focusDropdownItem('first'));
                  }
                }}
                aria-expanded={dropdownOpen}
                aria-controls="nav-productos"
                className={`flex items-center gap-1 uppercase text-[11px] tracking-[0.18em] font-semibold ${textColor} opacity-75 ${hoverColor} hover:opacity-100 transition-[color,opacity] ${focusRing}`}
              >
                Productos
                <svg aria-hidden="true" className={`w-3 h-3 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              <div
                id="nav-productos"
                ref={dropdownPanelRef}
                aria-hidden={!dropdownOpen}
                onKeyDown={(e) => {
                  const keys: Record<string, 1 | -1 | 'first' | 'last'> = { ArrowDown: 1, ArrowUp: -1, Home: 'first', End: 'last' };
                  if (keys[e.key]) { e.preventDefault(); focusDropdownItem(keys[e.key]); }
                }}
                className={`
                absolute top-full left-1/2 -translate-x-1/2 mt-3 w-56
                bg-white rounded-2xl shadow-2xl border border-[#E8E3DC]
                transition-[transform,opacity] origin-top
                ${dropdownOpen
                  ? 'opacity-100 translate-y-0 scale-100 duration-200 ease-[var(--ease-out)] motion-reduce:duration-[120ms]'
                  : 'opacity-0 -translate-y-1 scale-[.98] motion-reduce:translate-y-0 motion-reduce:scale-100 pointer-events-none duration-[140ms] ease-[var(--ease-in)] motion-reduce:duration-[120ms]'}
              `}>
                <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-white rotate-45 border-l border-t border-[#E8E3DC]" />
                <div className="py-2">
                  {categorias.map((cat) => (
                    <Link
                      key={cat.slug}
                      href={`/categoria/${cat.slug}`}
                      onClick={() => setDropdown(false)}
                      className="flex items-center gap-3 px-5 py-2.5 text-[#1C1C1C] text-sm hover:bg-[#f0f5ef] focus-visible:bg-[#f0f5ef] hover:text-[#3C503A] transition-colors group outline-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#4C674A]"
                    >
                      <CategoryIcon slug={cat.slug} className="w-4 h-4 text-[#4C674A] flex-shrink-0" />
                      <span className="font-medium">{cat.label}</span>
                      <svg aria-hidden="true" className="w-3 h-3 ml-auto text-[#ccc] group-hover:text-[#4C674A] transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                      </svg>
                    </Link>
                  ))}
                </div>
              </div>
            </li>

            <li>
              <Link href="/ofertas" className={`${textColor} opacity-75 ${hoverColor} hover:opacity-100 transition-[color,opacity] ${focusRing}`}>Ofertas</Link>
            </li>
            <li>
              <a href="/#contacto" className={`${textColor} opacity-75 ${hoverColor} hover:opacity-100 transition-[color,opacity] ${focusRing}`}>Contacto</a>
            </li>
          </ul>

          <div className="flex items-center gap-0.5 -mr-3">
            <Link href="/favoritos" aria-label="Favoritos" className={`${iconBtn} opacity-75 hover:opacity-100`}>
              <svg aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
            </Link>
            <button
              ref={searchBtnRef}
              onClick={() => setSearchOpen(v => !v)}
              aria-label="Buscar"
              aria-expanded={searchOpen}
              aria-controls="header-search"
              className={`${iconBtn} opacity-75 hover:opacity-100`}
            >
              <svg aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
            <button
              onClick={onCartOpen}
              aria-label={totalItems > 0 ? `Abrir carrito, ${totalItems} ${totalItems === 1 ? 'producto' : 'productos'}` : 'Abrir carrito'}
              className={`relative ${iconBtn} opacity-80 hover:opacity-100`}
            >
              <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
              </svg>
              {totalItems > 0 && (
                <span ref={badgeRef} aria-hidden="true" className="absolute top-1 right-0.5 bg-[#4C674A] text-white text-[10px] min-w-4 h-4 px-1 rounded-full flex items-center justify-center font-bold leading-none tabular-nums">
                  {totalItems}
                </span>
              )}
            </button>

            <button
              ref={menuBtnRef}
              onClick={() => setMobileOpen(v => !v)}
              aria-label="Menú"
              aria-expanded={mobileOpen}
              aria-controls="header-mobile-menu"
              className={`md:hidden ${iconBtn} opacity-80 hover:opacity-100`}
            >
              <span aria-hidden="true" data-open={mobileOpen || undefined} className="hamburger relative block w-[18px] h-3">
                <span /><span /><span />
              </span>
            </button>
          </div>
        </nav>

        {/* Search panel */}
        <div
          id="header-search"
          ref={searchContainerRef}
          aria-hidden={!searchOpen}
          className={`absolute top-full inset-x-0 transition-[transform,opacity] ${panelMotion(searchOpen)}`}
        >
          <div className="border-t border-white/10 bg-[#3C503A]/98 backdrop-blur-xl px-6 md:px-12 py-5">
            <div className="max-w-7xl mx-auto">
              <div className="relative mb-4">
                <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchQuery.trim()) {
                      router.push(`/buscar?q=${encodeURIComponent(searchQuery.trim())}`);
                      setSearchOpen(false);
                      setSearchQuery('');
                    }
                  }}
                  inputMode="search"
                  enterKeyHint="search"
                  placeholder="Buscar productos..."
                  aria-label="Buscar productos"
                  className="w-full bg-white/10 text-white placeholder-white/60 text-base md:text-sm pl-11 pr-4 py-2.5 rounded-xl border border-white/15 focus:border-white/60 focus:bg-white/15 focus-visible:ring-2 focus-visible:ring-[#C9D6C7]/70 transition-colors"
                />
              </div>
              <p className="text-white/60 text-[10px] uppercase tracking-widest mb-2.5">Explorar categorías</p>
              <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                {categorias.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/categoria/${cat.slug}`}
                    onClick={() => { setSearchOpen(false); setSearchQuery(''); }}
                    className={`tap flex items-center gap-2 px-3 min-h-[44px] rounded-xl bg-white/8 hover:bg-white/18 border border-white/10 hover:border-white/25 transition-colors text-white/75 hover:text-white text-xs ${focusRing}`}
                  >
                    <CategoryIcon slug={cat.slug} className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="font-medium">{cat.label}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Menú mobile: panel a pantalla completa debajo del header */}
        <div
          id="header-mobile-menu"
          ref={mobileRef}
          aria-hidden={!mobileOpen}
          data-open={mobileOpen || undefined}
          className="mobile-menu on-dark md:hidden absolute top-full inset-x-0 h-[calc(100dvh-6.25rem-env(safe-area-inset-top,0px))] overflow-y-auto overscroll-contain bg-[#24331F] border-t border-white/10"
        >
          <div className="px-5 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom,0px))]">
            <p className="mm-item text-[#C9D6C7] text-[11px] uppercase tracking-[0.2em] mb-3" style={{ '--i': 0 } as React.CSSProperties}>Categorías</p>
            <div className="grid grid-cols-2 gap-2.5">
              {categorias.map((cat, i) => (
                <Link
                  key={cat.slug}
                  href={`/categoria/${cat.slug}`}
                  style={{ '--i': i + 1 } as React.CSSProperties}
                  className={`mm-item tap flex items-center gap-3 min-h-[60px] px-4 rounded-2xl bg-[#3C503A] active:bg-[#4C674A] text-white text-[15px] font-medium ${focusRing}`}
                >
                  <CategoryIcon slug={cat.slug} className="w-5 h-5 text-[#C9D6C7] flex-shrink-0" />
                  <span>{cat.label}</span>
                </Link>
              ))}
            </div>
            <div className="mt-6">
              {[['/#inicio', 'Inicio'], ['/ofertas', 'Ofertas'], ['/#nosotros', 'Nosotros'], ['/#contacto', 'Contacto']].map(([href, label], i) => (
                <a
                  key={label}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  style={{ '--i': categorias.length + 1 + i } as React.CSSProperties}
                  className={`mm-item tap flex items-center justify-between min-h-[56px] border-b border-white/10 font-serif text-2xl text-white ${focusRing}`}
                >
                  {label}
                  <svg aria-hidden="true" className="w-4 h-4 text-[#C9D6C7]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </a>
              ))}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}
