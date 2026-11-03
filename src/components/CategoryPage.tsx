'use client';

// src/components/CategoryPage.tsx
import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import ProductCard from './ProductCard';
import { CategoryIcon } from './Icons';
import type { Product } from '@/types';

const categoryMeta: Record<string, { key: string; label: string; desc: string }> = {
  mates: { key: 'MATES', label: 'Mates Artesanales', desc: 'Cada pieza es única, trabajada a mano con materiales de primera calidad.' },
  termos: { key: 'TERMOS', label: 'Termos', desc: 'Mantené el agua caliente por 24 horas. Diseño y funcionalidad en uno.' },
  yerbas: { key: 'YERBAS', label: 'Yerbas Seleccionadas', desc: 'Las mejores yerbas uruguayas y argentinas, seleccionadas para vos.' },
  bombillas: { key: 'BOMBILLAS', label: 'Bombillas', desc: 'Desde las más simples hasta las más trabajadas en alpaca cincelada.' },
  accesorios: { key: 'ACCESORIOS', label: 'Accesorios', desc: 'Materas, mochilas y sets completos para llevar tu ritual a donde vayas.' },
  combos: { key: 'COMBOS', label: 'Combos Especiales', desc: 'Paquetes pensados para regalar o para empezar con todo lo necesario.' },
};

// Pre-compute "other categories" links once (they never change)
const otherCategoriesFor = Object.fromEntries(
  Object.keys(categoryMeta).map(slug => [
    slug,
    Object.entries(categoryMeta).filter(([s]) => s !== slug),
  ])
);

type CatProduct = Product & { _subKey?: string };

const CategoryPage = ({ cat, products: all }: { cat: string; products: CatProduct[] }) => {
  const [selectedSub, setSelectedSub] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState('price-asc');
  const [minPrice, setMinPrice] = useState<number | ''>('');
  const [maxPrice, setMaxPrice] = useState<number | ''>('');

  const meta = categoryMeta[cat];

  useEffect(() => {
    setSelectedSub(null);
  }, [cat]);

  const hasSubs = meta?.key === 'MATES';
  const subs = useMemo(
    () => (hasSubs ? Array.from(new Set(all.map(p => p._subKey || 'Otros'))) : []),
    [hasSubs, all]
  );

  // Filtrado + orden en el cliente
  const products = useMemo(() => {
    let list = selectedSub ? all.filter(p => (p._subKey || 'Otros') === selectedSub) : all;
    if (minPrice !== '') list = list.filter(p => p.price >= minPrice);
    if (maxPrice !== '') list = list.filter(p => p.price <= maxPrice);
    const sorted = [...list];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    return sorted;
  }, [all, selectedSub, sortBy, minPrice, maxPrice]);

  if (!meta) return null;

  return (
    <div className="min-h-screen bg-[#FAFAF8] pt-28">
      <div className="bg-white border-b border-[#F0EDE8]">
        <div className="max-w-7xl mx-auto px-6 md:px-12 py-14">
          <nav aria-label="Ruta de navegación" className="text-xs text-[#6B6A62] flex items-center gap-2 mb-8">
            <Link href="/" className="hover:text-[#1C1C1C] transition-colors">Inicio</Link>
            <span aria-hidden="true">›</span>
            <span className="text-[#1C1C1C] font-medium">{meta.label}</span>
          </nav>
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
            <div>
              <CategoryIcon slug={cat} className="w-8 h-8 text-[#4C674A] mb-2" />
              <h1 className="w-fit text-4xl md:text-5xl font-normal text-[#1C1C1C] leading-tight font-serif [view-transition-name:category-title]">
                {meta.label}
              </h1>
              <p className="mt-3 text-[#666] max-w-xl">{meta.desc}</p>
            </div>
            <p className="text-sm text-[#6B6A62] whitespace-nowrap">
              {products.length} {products.length === 1 ? 'producto' : 'productos'}
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 md:px-12 py-12">
        <div className="flex flex-col sm:flex-row gap-4 mb-10 items-start sm:items-center justify-between">
          <div className="flex flex-col sm:flex-row gap-4 flex-1">
            {hasSubs && (
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setSelectedSub(null)}
                  aria-pressed={!selectedSub}
                  className={`inline-flex items-center h-10 sm:h-auto px-4 sm:py-1.5 rounded-full text-xs font-medium tracking-wide transition-colors ${
                    !selectedSub ? 'bg-[#1C1C1C] text-white' : 'bg-white border border-[#E8E3DC] text-[#555] hover:border-[#4C674A]'
                  }`}
                >
                  Todos
                </button>
                {subs.map((sub) => (
                  <button
                    key={sub}
                    onClick={() => setSelectedSub(sub)}
                    aria-pressed={selectedSub === sub}
                    className={`inline-flex items-center h-10 sm:h-auto px-4 sm:py-1.5 rounded-full text-xs font-medium tracking-wide transition-colors ${
                      selectedSub === sub ? 'bg-[#4C674A] text-white' : 'bg-white border border-[#E8E3DC] text-[#555] hover:border-[#4C674A]'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}
            
            {/* Price Filter */}
            <div className="flex items-center gap-2">
              <span className="text-sm text-[#6B6A62] font-medium hidden sm:block" aria-hidden="true">Precio:</span>
              <label htmlFor="precio-min" className="sr-only">Precio mínimo</label>
              <input 
                id="precio-min"
                type="number" 
                inputMode="numeric"
                placeholder="Mín ($)" 
                value={minPrice} 
                onChange={e => setMinPrice(e.target.value ? Number(e.target.value) : '')} 
                className="w-24 px-3 py-1.5 text-base sm:text-sm bg-white border border-[#E8E3DC] rounded-xl focus:border-[#4C674A] placeholder:text-[#6B6A62]" 
              />
              <span className="text-sm text-[#6B6A62]" aria-hidden="true">-</span>
              <label htmlFor="precio-max" className="sr-only">Precio máximo</label>
              <input 
                id="precio-max"
                type="number" 
                inputMode="numeric"
                placeholder="Máx ($)" 
                value={maxPrice} 
                onChange={e => setMaxPrice(e.target.value ? Number(e.target.value) : '')} 
                className="w-24 px-3 py-1.5 text-base sm:text-sm bg-white border border-[#E8E3DC] rounded-xl focus:border-[#4C674A] placeholder:text-[#6B6A62]" 
              />
            </div>
          </div>

          <label htmlFor="orden" className="sr-only">Ordenar por</label>
          <select
            id="orden"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full sm:w-auto px-4 py-2 bg-white border border-[#E8E3DC] rounded-xl text-base sm:text-sm text-[#555] focus:border-[#4C674A] cursor-pointer"
          >
            <option value="price-asc">Precio: menor a mayor</option>
            <option value="price-desc">Precio: mayor a menor</option>
          </select>
        </div>

        {products.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-6">
            {products.map((prod, idx) => (
              <div key={prod.id} className="h-full">
                <ProductCard product={{ ...prod, category: meta.key, catKey: selectedSub || meta.key }} priority={idx < 4} />
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-24 text-[#6B6A62]">
            <p className="text-4xl mb-4">🧉</p>
            <p>No hay productos disponibles por el momento.</p>
          </div>
        )}

        <div className="mt-20 pt-12 border-t border-[#F0EDE8]">
          <p className="text-xs tracking-widest uppercase text-[#6B6A62] mb-6 text-center">Explorar otras categorías</p>
          <div className="flex flex-wrap gap-3 justify-center">
            {(otherCategoriesFor[cat] || []).map(([slug, m]) => (
              <Link
                key={slug}
                href={`/categoria/${slug}`}
                className="flex items-center gap-2 px-5 py-2.5 bg-white border border-[#E8E3DC] rounded-full text-sm text-[#555] hover:border-[#4C674A] hover:text-[#4C674A] transition-colors"
              >
                <span>{m.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default React.memo(CategoryPage);
