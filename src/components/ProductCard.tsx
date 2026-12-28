'use client';

// src/components/ProductCard.tsx
import React, { useMemo, useCallback, useEffect, useRef, useState } from 'react';
import TransitionLink from './TransitionLink';
import Image from 'next/image';
import { useCart } from '@/context/Cart';
import WishlistButton from './WishlistButton';
import type { Product } from '@/types';
import { saleInfo } from '@/lib/pure';

/* ─── Función sanitizadora de imágenes para evitar crashes en Next.js ─── */
const getSafeImageUrl = (path: string) => {
  if (!path) return '/Logo.png'; // Fallback
  if (path.startsWith('http')) return path;

  let cleanPath = path.replace(/\\/g, '/');
  const imagesIndex = cleanPath.indexOf('/images/');
  if (imagesIndex !== -1) {
    return cleanPath.substring(imagesIndex);
  }
  return cleanPath;
};

const ProductCard = React.memo(({ product, priority = false }: { product: Product; priority?: boolean }) => {
  const { addToCart } = useCart();
  const [added, setAdded] = useState(false);
  const addedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(addedTimer.current), []);

  const handleAdd = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!addToCart({ ...product, category: product.category || 'Varios' })) return;
    setAdded(true);
    clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => setAdded(false), 1400);
  }, [addToCart, product]);

  const formattedPrice = useMemo(() => {
    const price = Number(product.price);
    return isNaN(price)
      ? '$0'
      : `$${price.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
  }, [product.price]);

  const productPath = `/producto/${product.href || product.id}`;
  const isOutOfStock = product.stock <= 0;
  const sale = saleInfo(product);

  return (
    <div data-vt-scope className="product-card group relative bg-white rounded-2xl flex flex-col h-full">
      <TransitionLink href={productPath} className="tap-lg block relative overflow-hidden rounded-t-2xl bg-[#4C674A]" style={{ aspectRatio: '1/1' }}>
        {/* Viaja a la imagen principal de la ficha (el nombre se asigna sólo en la card tocada) */}
        <div data-vt="product-image" className="absolute inset-0 overflow-hidden rounded-t-2xl">
          <Image
            src={getSafeImageUrl(product.image)}
            alt={product.name}
            fill
            sizes="(max-width: 1024px) 50vw, 25vw"
            priority={priority}
            className="product-card-img object-cover"
            onError={(e) => { e.currentTarget.srcset = '/Logo.png'; }}
          />
          {sale && !isOutOfStock && (
            <span className="absolute top-2 left-2 rounded-full bg-[#B42318] px-2.5 py-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide text-white">
              {sale.label} −{sale.pct}%
            </span>
          )}
          {isOutOfStock && (
            <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
              <span className="text-xs font-semibold tracking-widest uppercase text-white bg-black/50 px-3 py-1 rounded-full">Sin stock</span>
            </div>
          )}
        </div>
      </TransitionLink>
      <WishlistButton id={product.id} className="tap absolute top-1 right-1 rounded-full text-white drop-shadow" />

      <div className="p-3 sm:p-5 flex flex-col flex-grow">
        <TransitionLink href={productPath}>
          <h3 className="text-sm sm:text-[15px] font-medium text-[#1C1C1C] leading-snug hover:text-[#4C674A] transition-colors mb-1 line-clamp-2">
            {product.name}
          </h3>
        </TransitionLink>

        <div className="mt-auto pt-3 flex items-center justify-between gap-2">
          <p className="flex flex-wrap items-baseline gap-x-1.5 text-[14px] font-semibold text-[#1C1C1C]">
            {sale && <del className="text-[12px] font-normal text-[#6B6A62]"><span className="sr-only">Antes </span>${sale.before.toLocaleString('es-AR', { maximumFractionDigits: 2 })}</del>}
            <span className={sale ? 'text-[#B42318]' : ''}>{sale && <span className="sr-only">Ahora </span>}{formattedPrice}</span>
          </p>
          {isOutOfStock && <span className="text-[11px] text-[#B42318] font-medium">Agotado</span>}
        </div>
        {sale?.ends && !isOutOfStock && <p className="mt-1 text-[11px] font-medium text-[#B42318]">{sale.ends}</p>}

        <button
          disabled={isOutOfStock}
          onClick={handleAdd}
          className={`relative isolate overflow-hidden mt-3 w-full py-2.5 rounded-xl text-[10px] sm:text-xs font-semibold tracking-wider sm:tracking-widest uppercase transition-[background-color,transform] duration-[var(--dur-fast)] ease-[var(--ease-out)] ${!isOutOfStock
              ? 'bg-[#1C1C1C] text-white hover:bg-[#4C674A] motion-safe:active:scale-[0.97]'
              : 'bg-[#F0EDE8] text-[#6B6A62] cursor-not-allowed'
            }`}
        >
          {/* Capa verde con opacity en vez de animar el fondo */}
          <span aria-hidden className={`absolute inset-0 -z-10 bg-[#3C503A] transition-opacity duration-[var(--dur-ui)] ease-[var(--ease-out)] ${added ? 'opacity-100' : 'opacity-0'}`} />
          {isOutOfStock ? 'Sin stock' : added ? (
            <span className="inline-flex items-center justify-center gap-1.5">
              <svg className="check-in w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
              Agregado
            </span>
          ) : 'Agregar al carrito'}
        </button>
        <span className="sr-only" aria-live="polite">{added ? `${product.name} agregado al carrito` : ''}</span>
      </div>
    </div>
  );
});

ProductCard.displayName = 'ProductCard';

export default ProductCard;