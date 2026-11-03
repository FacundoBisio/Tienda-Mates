// src/components/ProductSection.tsx
import React from 'react';
import TransitionLink from './TransitionLink';
import Image from 'next/image';

const categoryMeta: Record<string, { label: string; bg: string; pos: string }> = {
  mates:      { label: 'Mates',      bg: '/images/mates.webp',      pos: 'center' },
  termos:     { label: 'Termos',     bg: '/images/termos.webp',      pos: 'top center' },
  yerbas:     { label: 'Yerbas',     bg: '/images/yerbas.webp',      pos: 'center' },
  bombillas:  { label: 'Bombillas',  bg: '/images/bombillas.webp',  pos: 'center' },
  accesorios: { label: 'Accesorios', bg: '/images/accesorios.webp', pos: 'center' },
  combos:     { label: 'Combos',     bg: '/images/yerbas.webp',     pos: 'center' },
};

const ProductSection = () => (
  <section id="productos" className="py-28 px-6 bg-[#FAFAF8]">
    <div className="max-w-7xl mx-auto">
      <div className="reveal text-center mb-16">
        <p className="text-xs tracking-[0.25em] uppercase text-[#4C674A] font-semibold mb-3">Catálogo</p>
        <h2 className="text-4xl md:text-5xl font-normal text-[#1C1C1C] font-serif">
          Nuestros productos
        </h2>
        <p className="mt-4 text-[#6B6A62] text-base max-w-md mx-auto">
          Seleccioná una categoría y encontrá el compañero ideal para tus mates.
        </p>
      </div>

      <div className="reveal grid grid-cols-2 md:grid-cols-3 gap-4">
        {Object.entries(categoryMeta).map(([slug, meta]) => (
          <TransitionLink
            key={slug}
            href={`/categoria/${slug}`}
            className="tap-lg relative overflow-hidden rounded-2xl h-36 md:h-52 group block"
          >
            <Image
              src={meta.bg}
              alt={meta.label}
              fill
              sizes="(max-width: 768px) 50vw, 33vw"
              className="object-cover transition-transform duration-[600ms] ease-[var(--ease-out)] motion-safe:group-hover:scale-[1.04]"
              style={{ objectPosition: meta.pos }}
            />
            <div className="absolute inset-0 bg-[#1C1C1C]/40 group-hover:bg-[#1C1C1C]/30 transition-colors duration-[var(--dur-ui)]" />
            <div className="relative z-10 p-5 h-full flex flex-col justify-end">
              {/* Viaja al <h1> de la categoría (view-transition-name sólo en la tarjeta clickeada) */}
              <p data-vt="category-title" className="w-fit text-white text-lg font-medium">{meta.label}</p>
              <p className="text-white/60 text-xs mt-1 tracking-wide opacity-0 group-hover:opacity-100 transition-opacity duration-[var(--dur-ui)]">
                Ver todos →
              </p>
            </div>
          </TransitionLink>
        ))}
      </div>
    </div>
  </section>
);

export default ProductSection;
