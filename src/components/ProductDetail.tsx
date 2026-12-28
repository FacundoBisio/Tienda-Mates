'use client';

// src/components/ProductDetail.tsx
import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useCart } from '@/context/Cart';
import { toast } from 'react-toastify';
import ProductCard from './ProductCard';
import WishlistButton from './WishlistButton';
import { TruckIcon, ShieldIcon, CraftIcon } from './Icons';
import type { Product } from '@/types';
import { saleInfo } from '@/lib/pure';

type Props = {
  product: Product;
  categorySlug: string;
  categoryLabel: string;
  related: Product[];
  lowStock: number;   // umbral de "últimas unidades" (Ajustes)
  ratingAvg: number;  // promedio de reseñas aprobadas (0 si no hay)
};

/** Producto agotado: deja su WhatsApp y el dueño le avisa cuando vuelve. */
function BackInStock({ productId }: { productId: string }) {
  const [phone, setPhone] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (phone.replace(/\D/g, '').length < 8) { setError('Poné tu número con característica, ej: 351 555 1234'); return; }
    setState('sending');
    setError('');
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, phone }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'No se pudo guardar');
      setState('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
      setState('idle');
    }
  }

  if (state === 'done') {
    return (
      <p role="status" className="mt-3 p-4 rounded-2xl bg-[#EEF3ED] text-sm text-[#3C503A]">
        ¡Listo! Te escribimos por WhatsApp cuando vuelva.
      </p>
    );
  }
  return (
    <form onSubmit={submit} className="mt-3 p-4 rounded-2xl border border-[#E8E3DC] bg-white">
      <label htmlFor="waitlist-phone" className="block text-sm font-medium text-[#1C1C1C]">Avisame cuando vuelva</label>
      <p className="text-xs text-[#6B6A62] mt-0.5">Dejá tu WhatsApp y te escribimos apenas entre.</p>
      <div className="mt-3 flex gap-2">
        <input
          id="waitlist-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={30}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="351 555 1234"
          aria-invalid={!!error}
          aria-describedby={error ? 'waitlist-error' : undefined}
          className="min-w-0 flex-1 h-11 px-3 rounded-xl border border-[#E8E3DC] bg-[#FAF8F5] text-base sm:text-sm focus:outline-none focus:border-[#4C674A] aria-[invalid=true]:border-red-700"
        />
        <button
          type="submit"
          disabled={state === 'sending'}
          className="h-11 px-4 rounded-xl bg-[#3C503A] hover:bg-[#2d4a2b] text-white text-sm font-medium disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4C674A]"
        >
          {state === 'sending' ? 'Guardando…' : 'Avisame'}
        </button>
      </div>
      {error && <p id="waitlist-error" role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </form>
  );
}

const Stars = ({ value, className = 'w-4 h-4' }: { value: number; className?: string }) => (
  <span className="inline-flex text-[#C8963E]" aria-hidden="true">
    {[1, 2, 3, 4, 5].map(i => (
      <svg key={i} className={className} viewBox="0 0 20 20" fill={i <= Math.round(value) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.2}>
        <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" />
      </svg>
    ))}
  </span>
);

const ProductDetail = ({ product, categorySlug, categoryLabel, related, lowStock, ratingAvg }: Props) => {
  const { addToCart, cartItems } = useCart();
  const reviews = product.reviews ?? [];

  // Galería: portada + fotos extra. En mobile se desliza (scroll-snap); las miniaturas mueven el carrusel.
  const images = [product.image, ...(product.gallery ?? [])];
  const [active, setActive] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDialogElement>(null);
  const goTo = (i: number) => {
    const el = trackRef.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
    setActive(i);
  };
  const onTrackScroll = () => {
    const el = trackRef.current;
    if (el) setActive(Math.round(el.scrollLeft / el.clientWidth));
  };
  // Mismo feedback "Agregado ✓" que ProductCard
  const [added, setAdded] = useState(false);
  const addedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(addedTimer.current), []);

  const handleAdd = () => {
    if (isOutOfStock) return;
    if (!addToCart({ ...product, category: categoryLabel || 'Varios' })) return;
    setAdded(true);
    clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => setAdded(false), 1400);
  };

  // Mobile: barra fija con precio + agregar mientras el botón principal no se ve
  const ctaRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [showBar, setShowBar] = useState(false);
  useEffect(() => {
    const el = ctaRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setShowBar(!entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    barRef.current?.toggleAttribute('inert', !showBar);
    // WhatsAppButton sube por encima de la barra (globals.css)
    document.documentElement.toggleAttribute('data-sticky-cta', showBar);
    return () => document.documentElement.removeAttribute('data-sticky-cta');
  }, [showBar]);

  const handleShare = async () => {
    const url = `${typeof window !== 'undefined' ? window.location.origin : 'https://tienda-mates.vercel.app'}/producto/${product?.href || product?.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: product?.name, text: `Mirá este producto de FFMates: ${product?.name}`, url });
      } catch { /* user cancelled */ }
    } else {
      await navigator.clipboard.writeText(url);
      toast('Link copiado al portapapeles', { autoClose: 2000, hideProgressBar: true });
    }
  };

  const price = Number(product.price);
  const formattedPrice = isNaN(price) ? '$0' : `$${price.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
  // Stock del producto (server) menos lo que ya está en el carrito
  const inCart = cartItems.find(i => i.id === product.id)?.quantity ?? 0;
  const sale = saleInfo(product);
  const available = product.stock - inCart;
  const isOutOfStock = available <= 0;
  const isLowStock = !isOutOfStock && available <= lowStock;

  // Capa verde con opacity en vez de animar el fondo (igual que ProductCard)
  const addedOverlay = (
    <span aria-hidden className={`absolute inset-0 -z-10 bg-[#3C503A] transition-opacity duration-[var(--dur-ui)] ease-[var(--ease-out)] ${added ? 'opacity-100' : 'opacity-0'}`} />
  );
  const addLabel = (soldOut: string) => added ? (
    <span className="inline-flex items-center justify-center gap-1.5">
      <svg className="check-in w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
      </svg>
      Agregado
    </span>
  ) : isOutOfStock ? soldOut : 'Agregar al carrito';

  return (
    <div className="min-h-[100svh] bg-[#FAFAF8] pt-28">
      <div className="max-w-7xl mx-auto px-6 md:px-12 pt-6 pb-4">
        <nav aria-label="Ruta de navegación" className="text-xs text-[#6B6A62] flex items-center gap-2 flex-wrap">
          <Link href="/" className="hover:text-[#1C1C1C] transition-colors">Inicio</Link>
          <span aria-hidden="true">›</span>
          {categorySlug ? (
            <Link href={`/categoria/${categorySlug}`} className="hover:text-[#1C1C1C] transition-colors capitalize">{categoryLabel}</Link>
          ) : (
            <Link href="/categoria/mates" className="hover:text-[#1C1C1C] transition-colors">Productos</Link>
          )}
          <span aria-hidden="true">›</span>
          <span className="text-[#1C1C1C] line-clamp-1">{product.name}</span>
        </nav>
      </div>

      <div className="max-w-7xl mx-auto px-6 md:px-12 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-16 items-start">
          <div className="md:sticky md:top-28">
            {/* Destino de la imagen de la card (view transition); data-vt-dest lo apaga si se navega a otra ficha */}
            <div data-vt-dest="product-image" className="aspect-square rounded-3xl overflow-hidden bg-[#4C674A] relative [view-transition-name:product-image]">
              <div
                ref={trackRef}
                onScroll={images.length > 1 ? onTrackScroll : undefined}
                className="flex h-full overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {images.map((src, i) => (
                  <button
                    key={src + i}
                    type="button"
                    onClick={() => { setActive(i); zoomRef.current?.showModal(); }}
                    aria-label={`Ampliar foto ${i + 1} de ${images.length}`}
                    className="group relative h-full w-full flex-none snap-center cursor-zoom-in"
                  >
                    <Image src={src} alt={i === 0 ? product.name : `${product.name} — foto ${i + 1}`} fill priority={i === 0} sizes="(min-width: 1280px) 600px, (min-width: 768px) 50vw, 100vw" className="object-cover transition-transform duration-[600ms] ease-[var(--ease-out)] motion-safe:group-hover:scale-[1.04]" />
                  </button>
                ))}
              </div>
              {images.length > 1 && (
                <span className="md:hidden absolute bottom-3 right-3 rounded-full bg-black/50 px-2.5 py-1 text-[11px] text-white tabular-nums" aria-hidden="true">
                  {active + 1}/{images.length}
                </span>
              )}
            </div>
            {images.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {images.map((src, i) => (
                  <button
                    key={src + i}
                    type="button"
                    onClick={() => goTo(i)}
                    aria-label={`Ver foto ${i + 1}`}
                    aria-current={i === active}
                    className={`relative h-16 w-16 flex-none overflow-hidden rounded-xl border-2 transition-colors ${i === active ? 'border-[#4C674A]' : 'border-transparent opacity-70 hover:opacity-100'}`}
                  >
                    <Image src={src} alt="" fill sizes="64px" className="object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Foto ampliada: <dialog> nativo (Esc cierra, foco atrapado) */}
          <dialog
            ref={zoomRef}
            aria-label={`Fotos de ${product.name}`}
            onClick={(e) => { if (e.target === e.currentTarget) zoomRef.current?.close(); }}
            className="m-auto h-[min(92vh,92vw)] w-[min(92vh,92vw)] max-h-none max-w-none overflow-visible bg-transparent p-0 backdrop:bg-black/85"
          >
            <div className="relative h-full w-full">
              <Image src={images[active]} alt={product.name} fill sizes="92vw" className="object-contain" />
            </div>
            <button type="button" onClick={() => zoomRef.current?.close()} aria-label="Cerrar" className="absolute top-2 right-2 rounded-full bg-white/90 w-11 h-11 text-lg leading-none text-[#1C1C1C]">✕</button>
            {images.length > 1 && (
              <>
                <button type="button" onClick={() => setActive((active - 1 + images.length) % images.length)} aria-label="Foto anterior" className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 w-11 h-11 text-xl text-[#1C1C1C]">‹</button>
                <button type="button" onClick={() => setActive((active + 1) % images.length)} aria-label="Foto siguiente" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/90 w-11 h-11 text-xl text-[#1C1C1C]">›</button>
              </>
            )}
          </dialog>

          <div className="py-4">
            <p className="text-xs tracking-widest uppercase text-[#4C674A] font-semibold mb-3">FFMATES</p>
            <h1 className="text-4xl md:text-5xl font-normal text-[#1C1C1C] leading-tight mb-6 font-serif">
              {product.name}
            </h1>

            {reviews.length > 0 && (
              <a href="#resenas" className="-mt-3 mb-6 inline-flex items-center gap-2 text-sm text-[#555] hover:text-[#1C1C1C]">
                <Stars value={ratingAvg} />
                <span>{ratingAvg.toFixed(1)} · {reviews.length} {reviews.length === 1 ? 'reseña' : 'reseñas'}</span>
              </a>
            )}

            <div className="flex items-center gap-4 mb-8 flex-wrap">
              {sale && (
                <del className="text-xl font-light text-[#6B6A62]">
                  <span className="sr-only">Antes </span>${sale.before.toLocaleString('es-AR', { maximumFractionDigits: 2 })}
                </del>
              )}
              <span className={`text-3xl font-light ${sale ? 'text-[#B42318]' : 'text-[#1C1C1C]'}`}>{sale && <span className="sr-only">Ahora </span>}{formattedPrice}</span>
              {sale && (
                <span className="text-xs px-3 py-1 rounded-full font-semibold uppercase tracking-wide bg-[#B42318] text-white">
                  {sale.label} −{sale.pct}%{sale.ends && ` · ${sale.ends}`}
                </span>
              )}
              <span className={`text-xs px-3 py-1 rounded-full font-semibold uppercase tracking-wide ${!isOutOfStock ? 'bg-green-100 text-green-700' : 'bg-red-100 text-[#B42318]'}`}>
                {!isOutOfStock ? 'En stock' : 'Sin stock'}
              </span>
              {isLowStock && (
                <span className="text-xs px-3 py-1 rounded-full font-semibold bg-amber-100 text-amber-800">
                  {available === 1 ? '¡Última unidad!' : `¡Últimas ${available} unidades!`}
                </span>
              )}
            </div>

            <p className="text-[#555] leading-relaxed text-base mb-10">
              {product.description || 'Producto de excelente calidad seleccionado especialmente para vos. Cada pieza es única, trabajada artesanalmente.'}
            </p>

            <div className="grid grid-cols-3 gap-3 mb-10">
              {[
                { Icon: TruckIcon,  title: 'Envío',     sub: 'A todo el país'      },
                { Icon: ShieldIcon, title: 'Garantía',  sub: 'Cambio o devolución' },
                { Icon: CraftIcon,  title: 'Artesanal', sub: 'Hecho a mano'        },
              ].map(({ Icon, title, sub }) => (
                <div key={title} className="text-center p-4 bg-white rounded-2xl border border-[#F0EDE8] hover:border-[#4C674A]/30 transition-colors">
                  <Icon className="w-5 h-5 text-[#4C674A] mx-auto mb-2" />
                  <p className="text-xs font-semibold text-[#1C1C1C]">{title}</p>
                  <p className="text-[11px] text-[#6B6A62] mt-0.5">{sub}</p>
                </div>
              ))}
            </div>

            <button
              ref={ctaRef}
              onClick={handleAdd}
              disabled={isOutOfStock && !added}
              className={`relative isolate overflow-hidden w-full py-4 rounded-2xl text-sm font-semibold tracking-widest uppercase transition-[background-color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] motion-safe:active:scale-[0.98] ${
                !isOutOfStock || added ? 'bg-[#1C1C1C] text-white hover:bg-[#4C674A]' : 'bg-[#F0EDE8] text-[#6B6A62] cursor-not-allowed'
              }`}
            >
              {addedOverlay}
              {addLabel('Sin stock disponible')}
            </button>
            <span className="sr-only" aria-live="polite">{added ? `${product.name} agregado al carrito` : ''}</span>
            {product.stock <= 0 && <BackInStock productId={product.id} />}

            <a
              href={`https://wa.me/5493513662570?text=${encodeURIComponent(`Hola FFMates! Me interesa el producto: ${product.name} (${formattedPrice}). ¿Tienen disponibilidad?`)}`}
              target="_blank"
              rel="noreferrer"
              className="tap flex items-center justify-center gap-2 mt-3 w-full py-3.5 rounded-2xl border border-[#E8E3DC] text-sm text-[#555] hover:border-[#4C674A] hover:text-[#4C674A] transition-colors"
            >
              <svg className="w-4 h-4 text-[#25D366]" fill="currentColor" viewBox="0 0 24 24">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
              </svg>
              Consultar por WhatsApp
            </a>

            <div className="flex gap-3 mt-3">
            <button
              onClick={handleShare}
              className="tap flex items-center justify-center gap-2 flex-1 py-3.5 rounded-2xl border border-[#E8E3DC] text-sm text-[#555] hover:border-[#4C674A] hover:text-[#4C674A] transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
              </svg>
              Compartir producto
            </button>
            <WishlistButton id={product.id} className="flex-shrink-0 w-[52px] h-auto rounded-2xl border border-[#E8E3DC] text-[#555] hover:border-[#4C674A] hover:text-[#4C674A] transition-colors" />
            </div>

            <Link
              href={categorySlug ? `/categoria/${categorySlug}` : '/'}
              className="flex items-center justify-center gap-2 mt-5 text-xs text-[#6B6A62] hover:text-[#1C1C1C] transition-colors"
            >
              ← Volver a {categoryLabel || 'inicio'}
            </Link>
          </div>
        </div>
      </div>

      {reviews.length > 0 && (
        <section id="resenas" aria-labelledby="resenas-title" className="max-w-7xl mx-auto px-6 md:px-12 pb-8 pt-8 scroll-mt-28">
          <div className="border-t border-[#E8E3DC] pt-16">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <h2 id="resenas-title" className="text-3xl md:text-4xl font-normal text-[#1C1C1C] font-serif">Lo que dicen</h2>
              <p className="flex items-center gap-2 text-sm text-[#555]">
                <Stars value={ratingAvg} className="w-5 h-5" />
                <span><strong className="font-semibold text-[#1C1C1C]">{ratingAvg.toFixed(1)}</strong> de 5 · {reviews.length} {reviews.length === 1 ? 'reseña' : 'reseñas'}</span>
              </p>
            </div>
            <ul className="grid gap-4 md:grid-cols-2">
              {reviews.map((r, i) => (
                <li key={r.id ?? i} className="rounded-2xl border border-[#F0EDE8] bg-white p-6">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <span className="font-semibold text-[#1C1C1C]">{r.author}</span>
                    <span className="flex items-center gap-1">
                      <Stars value={r.rating} />
                      <span className="sr-only">{r.rating} de 5 estrellas</span>
                    </span>
                  </div>
                  <p className="text-[#555] leading-relaxed">{r.text}</p>
                  <p className="mt-3 text-xs text-[#6B6A62]">
                    {new Date(`${r.date}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {related.length > 0 && (
        <div className="max-w-7xl mx-auto px-6 md:px-12 pb-24 pt-8">
          <div className="reveal border-t border-[#E8E3DC] pt-16">
            <div className="mb-10 text-center">
              <p className="text-xs tracking-[0.25em] uppercase text-[#4C674A] font-semibold mb-3">Seguí explorando</p>
              <h2 className="text-3xl md:text-4xl font-normal text-[#1C1C1C] font-serif">
                También te puede gustar
              </h2>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              {related.map(p => <ProductCard key={p.id} product={p} />)}
            </div>
          </div>
        </div>
      )}

      {/* Mobile: precio + agregar siempre a mano cuando el botón principal salió de la vista */}
      <div
        ref={barRef}
        aria-hidden={!showBar}
        className={`sticky-cta md:hidden fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 pl-5 pr-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] bg-white/95 backdrop-blur-md border-t border-[#E8E3DC] shadow-[0_-8px_24px_-12px_rgba(28,28,28,0.12)] transition-[transform,translate,opacity] ${
          showBar
            ? 'translate-y-0 opacity-100 duration-[var(--dur-ui)] ease-[var(--ease-out)]'
            : 'translate-y-full motion-reduce:translate-y-0 opacity-0 pointer-events-none duration-[180ms] ease-[var(--ease-in)]'
        } motion-reduce:duration-[120ms]`}
      >
        <div className="min-w-0 flex-grow">
          <p className="text-[11px] text-[#6B6A62] truncate">{product.name}</p>
          <p className="text-lg font-medium text-[#1C1C1C] tabular-nums leading-tight">{formattedPrice}</p>
        </div>
        <WishlistButton id={product.id} className="tap flex-shrink-0 rounded-full text-[#555]" />
        <button
          onClick={handleAdd}
          disabled={isOutOfStock && !added}
          className={`relative isolate overflow-hidden flex-shrink-0 h-12 px-5 rounded-xl text-xs font-semibold tracking-wider uppercase transition-[background-color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] motion-safe:active:scale-[0.97] ${
            !isOutOfStock || added ? 'bg-[#1C1C1C] text-white' : 'bg-[#F0EDE8] text-[#6B6A62] cursor-not-allowed'
          }`}
        >
          {addedOverlay}
          {addLabel('Sin stock')}
        </button>
      </div>
    </div>
  );
};

export default ProductDetail;
