'use client';

// src/components/CartSidebar.tsx
import React, { useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useCart } from '@/context/Cart';
import { MateIcon } from './Icons';
import { toast } from 'react-toastify';
import { useSheetDrag } from '@/hooks/useSheetDrag';
import type { Product } from '@/types';

// Decisión del dueño: envío gratis desde este subtotal (coincide con la AnnouncementBar).
const FREE_SHIPPING_FROM = 150_000;

// WAAPI no acepta var(): mismo valor que --ease-out de globals.css
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Id corto para mencionar en WhatsApp; /api/orders es idempotente por id.
const newOrderId = () => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return 'FF-' + Array.from(bytes, (b) => chars[b % chars.length]).join('');
};

const money = (n: number) => `$${n.toLocaleString('es-AR')}`;

// "Completá tu mate": qué categoría le falta a un carrito que tiene un mate
const COMPLEMENTS: Record<string, string> = { BOMBILLAS: 'Bombilla', YERBAS: 'Yerba' };

const emptyLinks = [
  { slug: 'mates', label: 'Mates' },
  { slug: 'bombillas', label: 'Bombillas' },
  { slug: 'yerbas', label: 'Yerbas' },
];

const CartSidebar = ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => {
  const { cartItems, removeFromCart, clearCart, updateQuantity, addToCart, allProducts } = useCart();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const noRef = useRef<HTMLButtonElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [leaving, setLeaving] = useState<string[]>([]);
  const drag = useSheetDrag(panelRef, onClose);

  // Datos para el pedido; se recuerdan en este navegador para la próxima compra
  const [buyer, setBuyer] = useState({ name: '', city: '', delivery: '' as '' | 'envio' | 'retiro' });
  const [showErrors, setShowErrors] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const deliveryRef = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    try { setBuyer((b) => ({ ...b, ...JSON.parse(localStorage.getItem('ff-checkout') ?? '{}') })); } catch { /* dato viejo o roto */ }
  }, []);
  const setField = (k: keyof typeof buyer, v: string) => setBuyer((b) => {
    const next = { ...b, [k]: v };
    try { localStorage.setItem('ff-checkout', JSON.stringify(next)); } catch { /* modo privado */ }
    return next;
  });
  const missingName = !buyer.name.trim();
  const missingDelivery = !buyer.delivery;
  const missingCity = buyer.delivery !== 'retiro' && !buyer.city.trim();

  // Un id por apertura del carrito / cambio de items: dos taps seguidos no crean dos pedidos
  const [orderId, setOrderId] = useState('');
  useEffect(() => {
    if (isOpen) setOrderId(newOrderId());
    if (isOpen) toast.dismiss(); // el aviso de "agregado" taparía el header del panel en mobile
  }, [isOpen, cartItems]);

  // Registra el pedido sin await ni preventDefault: el link a WhatsApp navega aunque esto falle
  // (en iOS, abrir una pestaña después de un await queda bloqueado).
  const registerOrder = (e: React.MouseEvent) => {
    if (missingName || missingDelivery || missingCity) {
      e.preventDefault();
      setShowErrors(true);
      if (missingName) nameRef.current?.focus();
      else if (missingDelivery) deliveryRef.current?.querySelector('input')?.focus();
      else cityRef.current?.focus();
      return;
    }
    if (!orderId) return;
    const customer = { name: buyer.name.trim(), delivery: buyer.delivery, ...(buyer.delivery === 'envio' && { city: buyer.city.trim() }) };
    fetch('/api/orders', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: orderId, customer, items: cartItems.map((i) => ({ id: i.id, quantity: i.quantity })) }),
    }).catch(() => {});
  };

  // Una sugerencia por categoría que falta (la destacada o la más barata con stock), sólo si hay un mate
  const suggestions = React.useMemo(() => {
    const byTop = new Map<string, Product[]>();
    for (const [top, cat] of Object.entries(allProducts)) {
      byTop.set(top, Array.isArray(cat) ? cat : Object.values(cat as Record<string, Product[]>).flat());
    }
    const inCart = new Set(cartItems.map((i) => i.id));
    const has = (top: string) => (byTop.get(top) ?? []).some((p) => inCart.has(p.id));
    if (!has('MATES')) return [];
    return Object.keys(COMPLEMENTS).flatMap((top) => {
      if (has(top)) return [];
      const pick = (byTop.get(top) ?? [])
        .filter((p) => p.stock > 0 && !p.hidden)
        .sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || a.price - b.price)[0];
      return pick ? [{ top, product: pick }] : [];
    });
  }, [allProducts, cartItems]);

  const total = cartItems.reduce((acc, item) => acc + (Number(item.price) || 0) * item.quantity, 0);
  const units = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const missing = Math.max(FREE_SHIPPING_FROM - total, 0);
  const freeShipping = missing === 0;

  // 1. Generamos el texto y la URL nativa aquí mismo
  const mensajeWa = cartItems
    .map((item) => `${item.name} x${item.quantity} - $${(Number(item.price) * item.quantity).toLocaleString('es-AR')}`)
    .join('\n');

  const entrega = buyer.delivery === 'retiro' ? 'Retiro en persona' : `Envío a ${buyer.city.trim()}`;
  const urlWa = `https://wa.me/5493513662570?text=${encodeURIComponent(
    `Hola FF.Mates! Soy ${buyer.name.trim()} y quiero hacer el siguiente pedido${orderId ? ` (Pedido ${orderId})` : ''}:\n\n${mensajeWa}\n\nTotal: $${total.toLocaleString('es-AR')}\nEntrega: ${entrega}`
  )}`;

  // Apertura/cierre: inert, foco, scroll lock del body y stagger de items
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    panel.toggleAttribute('inert', !isOpen);
    // La barra fija de la ficha se esconde con el carrito abierto (globals.css)
    document.documentElement.toggleAttribute('data-cart-open', isOpen);
    if (!isOpen) {
      setConfirmClear(false);
      returnFocusRef.current?.focus({ preventScroll: true });
      returnFocusRef.current = null;
      return;
    }
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });

    const { body } = document;
    const prev = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    body.style.overflow = 'hidden';
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;

    if (!reducedMotion()) {
      Array.from(listRef.current?.children ?? []).slice(0, 6).forEach((el, i) => {
        el.animate(
          [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }],
          { duration: 280, delay: 90 + i * 30, easing: EASE_OUT, fill: 'backwards' }
        );
      });
    }
    return () => {
      body.style.overflow = prev.overflow;
      body.style.paddingRight = prev.paddingRight;
    };
  }, [isOpen]);

  // Esc y trap de foco, sólo con el panel abierto
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      const panel = panelRef.current;
      if (e.key !== 'Tab' || !panel) return;
      const items = panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = panel.contains(document.activeElement);
      if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // La confirmación de "Vaciar" vuelve sola a su estado normal
  useEffect(() => {
    if (!confirmClear) return;
    noRef.current?.focus({ preventScroll: true });
    const t = setTimeout(() => setConfirmClear(false), 4000);
    return () => clearTimeout(t);
  }, [confirmClear]);

  // El item sale (opacity + translateX) y recién después se quita del carrito
  const leave = (id: string) => {
    if (leaving.includes(id)) return;
    if (reducedMotion()) { removeFromCart(id); return; }
    setLeaving((l) => [...l, id]);
    setTimeout(() => {
      removeFromCart(id);
      setLeaving((l) => l.filter((x) => x !== id));
    }, 200);
  };

  const closed = 'duration-[220ms] ease-[var(--ease-in)] motion-reduce:duration-[120ms]';
  const opened = 'duration-[var(--dur-panel)] ease-[var(--ease-out)] motion-reduce:duration-[120ms]';

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 bg-black/40 z-40 transition-opacity ${
          isOpen ? `opacity-100 backdrop-blur-sm ${opened}` : `opacity-0 pointer-events-none ${closed}`
        }`}
      />

      {/* < sm: bottom sheet de 92dvh que sube; ≥ sm: el panel lateral de siempre */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-hidden={!isOpen}
        className={`cart-panel fixed z-50 inset-x-0 bottom-0 h-[92dvh] rounded-t-3xl overflow-hidden sm:overflow-visible sm:rounded-none sm:left-auto sm:top-0 sm:h-full sm:w-[420px] sm:pt-[env(safe-area-inset-top,0px)] bg-[#F5F0EA] flex flex-col shadow-2xl transition-[transform,opacity] ${
          isOpen
            ? `translate-x-0 translate-y-0 opacity-100 ${opened}`
            : `translate-y-full sm:translate-y-0 sm:translate-x-full motion-reduce:opacity-0 pointer-events-none ${closed}`
        }`}
      >
        {/* Handle: arrastrar hacia abajo cierra (sólo mobile) */}
        <div
          {...drag}
          aria-hidden="true"
          className="sm:hidden flex-shrink-0 h-7 flex items-center justify-center bg-white touch-none cursor-grab active:cursor-grabbing"
        >
          <span className="w-10 h-1 rounded-full bg-[#D9D3C9]" />
        </div>
        <div className="flex justify-between items-center pl-6 pr-3 pt-0 pb-3 sm:pt-3 bg-white border-b border-[#E8E3DC]">
          <h2 id={titleId} className="flex items-baseline gap-2.5">
            <span className="font-serif text-2xl text-[#1C1C1C]">Tu carrito</span>
            {units > 0 && (
              <span className="text-sm text-[#6B6A62] tabular-nums">
                {units} {units === 1 ? 'producto' : 'productos'}
              </span>
            )}
          </h2>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Cerrar carrito"
            className="tap w-11 h-11 rounded-full flex items-center justify-center text-[#6B6A62] hover:text-[#1C1C1C] hover:bg-[#F5F0EA] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4C674A]"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {cartItems.length === 0 ? (
          <div className="flex-grow flex flex-col items-center justify-center text-center px-8 gap-5 pb-[env(safe-area-inset-bottom)]">
            <div className="w-24 h-24 rounded-full bg-[#EAE2D6] flex items-center justify-center">
              <MateIcon className="w-11 h-11 text-[#4C674A]" />
            </div>
            <div>
              <p className="font-serif text-2xl text-[#1C1C1C]">Tu carrito está vacío</p>
              <p className="text-sm text-[#6B6A62] mt-1.5">Empezá por lo que más te guste.</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {emptyLinks.map(({ slug, label }) => (
                <Link
                  key={slug}
                  href={`/categoria/${slug}`}
                  onClick={onClose}
                  className="tap min-h-[44px] px-4 inline-flex items-center rounded-full bg-white border border-[#E8E3DC] text-sm text-[#3C503A] hover:border-[#4C674A] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4C674A]"
                >
                  {label}
                </Link>
              ))}
            </div>
            <Link
              href="/categoria/mates"
              onClick={onClose}
              className="h-[52px] px-8 inline-flex items-center rounded-xl bg-[#3C503A] hover:bg-[#2d4a2b] text-white text-sm font-medium tracking-wide transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4C674A]"
            >
              Ver mates
            </Link>
          </div>
        ) : (
          <>
            <div className="px-6 pt-4 pb-1">
              <p aria-live="polite" className="flex items-center gap-2 text-sm text-[#3C503A]">
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
                </svg>
                {freeShipping
                  ? <span className="font-medium">¡Tenés envío gratis!</span>
                  : <span>Te faltan <span className="font-medium tabular-nums">{money(missing)}</span> para el envío gratis</span>}
              </p>
              <div className="mt-2.5 flex items-center gap-2">
                <div className="h-1 flex-grow rounded-full bg-[#E8E3DC] overflow-hidden">
                  <div
                    className="h-full w-full bg-[#4C674A] origin-left transition-transform duration-[400ms] ease-[var(--ease-out)] motion-reduce:transition-none"
                    style={{ transform: `scaleX(${Math.min(total / FREE_SHIPPING_FROM, 1)})` }}
                  />
                </div>
                <svg
                  className={`w-4 h-4 text-[#4C674A] transition-[transform,opacity] duration-[var(--dur-ui)] ease-[var(--ease-out)] motion-reduce:transition-opacity ${
                    freeShipping ? 'opacity-100 scale-100' : 'opacity-0 scale-50 motion-reduce:scale-100'
                  }`}
                  fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>
            </div>

            <ul ref={listRef} className="flex-grow overflow-y-auto overscroll-contain px-4 py-3 space-y-2.5">
              {cartItems.map((item) => {
                const atMax = item.quantity >= item.stock;
                const isLeaving = leaving.includes(item.id);
                return (
                  <li
                    key={item.id}
                    className={`flex gap-3.5 p-3 bg-white rounded-2xl border border-[#E8E3DC] transition-[transform,opacity] duration-200 ease-[var(--ease-in)] ${
                      isLeaving ? 'opacity-0 translate-x-4' : ''
                    }`}
                  >
                    <div className="w-[72px] h-[72px] rounded-xl overflow-hidden flex-shrink-0 bg-[#4C674A] relative">
                      <Image src={item.image} alt="" fill sizes="72px" className="object-cover" />
                    </div>
                    <div className="flex-grow min-w-0">
                      <div className="flex items-start gap-2">
                        <p className="flex-grow text-sm font-medium text-[#1C1C1C] leading-snug line-clamp-2">{item.name}</p>
                        <p className="text-sm font-medium text-[#1C1C1C] tabular-nums whitespace-nowrap">
                          {money(Number(item.price) * item.quantity)}
                        </p>
                      </div>
                      <p className="text-xs text-[#6B6A62] mt-0.5 tabular-nums">{money(Number(item.price))} c/u</p>
                      <div className="flex items-center justify-between mt-1.5">
                        <div className="flex items-center rounded-full border border-[#E8E3DC] -ml-px">
                          <button
                            onClick={() => (item.quantity <= 1 ? leave(item.id) : updateQuantity(item.id, item.quantity - 1))}
                            aria-label={`Restar una unidad de ${item.name}`}
                            className="tap w-11 h-11 flex items-center justify-center rounded-full text-[#1C1C1C] hover:bg-[#F5F0EA] active:bg-[#F5F0EA] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4C674A]"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" d="M5 12h14" />
                            </svg>
                          </button>
                          <span className="w-6 text-center text-sm tabular-nums overflow-hidden">
                            <span
                              key={item.quantity}
                              className="block"
                              ref={(el) => {
                                if (el && !reducedMotion() && el.dataset.ticked !== '1') {
                                  el.dataset.ticked = '1';
                                  if (isOpen) el.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: EASE_OUT });
                                }
                              }}
                            >
                              {item.quantity}
                            </span>
                          </span>
                          <button
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            disabled={atMax}
                            aria-label={`Sumar una unidad de ${item.name}`}
                            className="tap w-11 h-11 flex items-center justify-center rounded-full text-[#1C1C1C] hover:bg-[#F5F0EA] active:bg-[#F5F0EA] transition-colors disabled:text-[#C5BFB3] disabled:hover:bg-transparent disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4C674A]"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                              <path strokeLinecap="round" d="M12 5v14M5 12h14" />
                            </svg>
                          </button>
                        </div>
                        <button
                          onClick={() => leave(item.id)}
                          aria-label={`Quitar ${item.name} del carrito`}
                          className="tap w-11 h-11 -mr-2 flex items-center justify-center rounded-full text-[#6B6A62] hover:text-red-700 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4C674A]"
                        >
                          <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                          </svg>
                        </button>
                      </div>
                      {atMax && <p className="text-[11px] text-[#6B6A62] mt-0.5">Máximo disponible</p>}
                    </div>
                  </li>
                );
              })}
              {suggestions.length > 0 && (
                <li className="pt-2">
                  <p className="px-1 pb-2 text-xs font-medium tracking-widest uppercase text-[#6B6A62]">Completá tu mate</p>
                  <ul className="space-y-2">
                    {suggestions.map(({ top, product }) => (
                      <li key={product.id} className="flex items-center gap-3 p-2.5 bg-white/70 rounded-2xl border border-dashed border-[#D9D3C9]">
                        <div className="w-12 h-12 rounded-lg overflow-hidden flex-shrink-0 bg-[#4C674A] relative">
                          <Image src={product.image} alt="" fill sizes="48px" className="object-cover" />
                        </div>
                        <div className="flex-grow min-w-0">
                          <p className="text-[11px] text-[#6B6A62]">{COMPLEMENTS[top]}</p>
                          <p className="text-sm text-[#1C1C1C] leading-snug truncate">{product.name}</p>
                          <p className="text-xs text-[#1C1C1C] tabular-nums">{money(Number(product.price))}</p>
                        </div>
                        <button
                          onClick={() => addToCart(product)}
                          aria-label={`Agregar ${product.name} al carrito`}
                          className="tap min-h-[44px] px-3 rounded-full border border-[#4C674A] text-[#3C503A] text-xs font-medium hover:bg-[#EEF3ED] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4C674A]"
                        >
                          + Agregar
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              )}
            </ul>

            <div className="px-6 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] bg-white border-t border-[#E8E3DC] shadow-[0_-8px_24px_-12px_rgba(28,28,28,0.12)]">
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#6B6A62]">Subtotal</dt>
                  <dd className="tabular-nums text-[#1C1C1C]">{money(total)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#6B6A62]">Envío</dt>
                  <dd className="text-[#1C1C1C]">{freeShipping ? 'Gratis' : 'Se coordina por WhatsApp'}</dd>
                </div>
                <div className="flex justify-between items-baseline pt-2">
                  <dt className="text-[#1C1C1C] font-medium">Total</dt>
                  <dd aria-live="polite" className="font-serif text-2xl text-[#1C1C1C] tabular-nums">{money(total)}</dd>
                </div>
              </dl>

              <div className="mt-4 space-y-3">
                <div>
                  <label htmlFor={`${titleId}-name`} className="block text-xs font-medium text-[#1C1C1C] mb-1">Tu nombre</label>
                  <input
                    ref={nameRef}
                    id={`${titleId}-name`}
                    value={buyer.name}
                    onChange={(e) => setField('name', e.target.value)}
                    autoComplete="name"
                    maxLength={80}
                    aria-invalid={showErrors && missingName}
                    className="w-full h-11 px-3 rounded-xl border border-[#E8E3DC] bg-[#FAF8F5] text-base sm:text-sm text-[#1C1C1C] focus:outline-none focus:border-[#4C674A] aria-[invalid=true]:border-red-700"
                  />
                </div>
                <fieldset ref={deliveryRef} aria-invalid={showErrors && missingDelivery}>
                  <legend className="block text-xs font-medium text-[#1C1C1C] mb-1">Entrega</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {([['envio', 'Envío'], ['retiro', 'Retiro en persona']] as const).map(([v, label]) => (
                      <label
                        key={v}
                        className={`h-11 flex items-center justify-center rounded-xl border text-sm cursor-pointer transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#4C674A] ${
                          buyer.delivery === v ? 'border-[#4C674A] bg-[#EEF3ED] text-[#3C503A] font-medium' : showErrors && missingDelivery ? 'border-red-700 text-[#1C1C1C]' : 'border-[#E8E3DC] text-[#1C1C1C]'
                        }`}
                      >
                        <input type="radio" name={`${titleId}-delivery`} value={v} checked={buyer.delivery === v} onChange={() => setField('delivery', v)} className="sr-only" />
                        {label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {buyer.delivery !== 'retiro' && (
                  <div>
                    <label htmlFor={`${titleId}-city`} className="block text-xs font-medium text-[#1C1C1C] mb-1">Localidad</label>
                    <input
                      ref={cityRef}
                      id={`${titleId}-city`}
                      value={buyer.city}
                      onChange={(e) => setField('city', e.target.value)}
                      autoComplete="address-level2"
                      maxLength={60}
                      placeholder="Ej: Córdoba Capital"
                      aria-invalid={showErrors && missingCity}
                      className="w-full h-11 px-3 rounded-xl border border-[#E8E3DC] bg-[#FAF8F5] text-base sm:text-sm text-[#1C1C1C] placeholder:text-[#A8A399] focus:outline-none focus:border-[#4C674A] aria-[invalid=true]:border-red-700"
                    />
                  </div>
                )}
                {showErrors && (missingName || missingDelivery || missingCity) && (
                  <p role="alert" className="text-xs text-red-700">
                    Completá {[missingName && 'tu nombre', missingDelivery && 'la entrega', !missingDelivery && missingCity && 'la localidad'].filter(Boolean).join(' y ')} para armar el pedido.
                  </p>
                )}
              </div>

              <a
                href={urlWa}
                target="_blank"
                rel="noopener noreferrer"
                onClick={registerOrder}
                className="mt-4 h-[52px] w-full flex items-center justify-center gap-2.5 rounded-xl bg-[#3C503A] hover:bg-[#2d4a2b] text-white text-sm font-medium tracking-wide transition-[background-color,transform] duration-[var(--dur-fast)] active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4C674A]"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
                Finalizar pedido por WhatsApp
              </a>
              <p className="mt-2 text-xs text-[#6B6A62] text-center leading-relaxed">
                Te abrimos WhatsApp con el pedido armado. Coordinamos pago y envío por ahí.
              </p>

              <div className="mt-2 flex items-center justify-between">
                <button
                  onClick={onClose}
                  className="min-h-[44px] text-sm text-[#3C503A] hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4C674A]"
                >
                  Seguir comprando
                </button>
                {confirmClear ? (
                  <div className="flex items-center gap-1 text-xs tracking-widest uppercase">
                    <span className="text-[#6B6A62] pr-1">¿Vaciar?</span>
                    <button
                      onClick={() => { clearCart(); setConfirmClear(false); }}
                      className="min-h-[44px] px-2 text-red-700 font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4C674A]"
                    >
                      Sí
                    </button>
                    <span className="text-[#C5BFB3]" aria-hidden="true">/</span>
                    <button
                      ref={noRef}
                      onClick={() => setConfirmClear(false)}
                      className="min-h-[44px] px-2 text-[#1C1C1C] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4C674A]"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmClear(true)}
                    className="min-h-[44px] text-xs text-[#6B6A62] hover:text-red-700 transition-colors tracking-widest uppercase focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4C674A]"
                  >
                    Vaciar carrito
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
};

export default CartSidebar;
