'use client';

// src/components/CategoryPage.tsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import ProductCard from './ProductCard';
import { CategoryIcon } from './Icons';
import { useSheetDrag } from '@/hooks/useSheetDrag';
import type { Product } from '@/types';
import { saleInfo } from '@/lib/pure';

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
  const [onlySale, setOnlySale] = useState(false);
  const [onlyStock, setOnlyStock] = useState(false);

  const meta = categoryMeta[cat];

  // Mobile: precio y orden viven en un bottom sheet (<dialog> nativo: foco, Esc e inert del fondo)
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetRef = useRef<HTMLDialogElement>(null);
  const drag = useSheetDrag(sheetRef, () => setSheetOpen(false));
  const activeFilters = (minPrice !== '' ? 1 : 0) + (maxPrice !== '' ? 1 : 0) + (sortBy !== 'price-asc' ? 1 : 0);

  useEffect(() => {
    const d = sheetRef.current;
    if (!d) return;
    if (sheetOpen) {
      // autofocus en el propio dialog: que no enfoque el primer input y abra el teclado
      d.setAttribute('autofocus', '');
      if (!d.open) d.showModal();
      d.focus({ preventScroll: true }); // Chrome ignora autofocus en el <dialog> y enfocaría el primer input
      void d.offsetHeight; // reflow: la entrada arranca desde translateY(100%)
      d.setAttribute('data-open', '');
      const { body } = document;
      const prev = body.style.overflow;
      body.style.overflow = 'hidden';
      return () => { body.style.overflow = prev; };
    }
    d.removeAttribute('data-open');
    const t = setTimeout(() => d.close(), 220); // cierra después de la salida
    return () => clearTimeout(t);
  }, [sheetOpen]);

  useEffect(() => {
    setSelectedSub(null);
    setOnlySale(false);
    setOnlyStock(false);
  }, [cat]);

  const saleCount = useMemo(() => all.filter((p) => saleInfo(p) && p.stock > 0).length, [all]);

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
    if (onlySale) list = list.filter(p => saleInfo(p));
    if (onlyStock || onlySale) list = list.filter(p => p.stock > 0);
    const sorted = [...list];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    // Agotados al final (sort estable: dentro de cada grupo se mantiene el orden por precio)
    return sorted.sort((a, b) => Number(a.stock <= 0) - Number(b.stock <= 0));
  }, [all, selectedSub, sortBy, minPrice, maxPrice, onlySale, onlyStock]);

  if (!meta) return null;

  return (
    <div className="min-h-[100svh] bg-[#FAFAF8] pt-28">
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
        {/* Mobile: barra fija bajo el header que abre el sheet de filtros */}
        <div className="filter-sticky sm:hidden sticky top-[calc(6.25rem+env(safe-area-inset-top,0px))] z-20 -mx-6 px-6 py-2.5 mb-3 flex items-center justify-between gap-3 bg-[#FAFAF8]/95 backdrop-blur-md">
          <p className="text-sm text-[#6B6A62] tabular-nums">
            {products.length} {products.length === 1 ? 'producto' : 'productos'}
          </p>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
            className="tap inline-flex items-center gap-2 h-11 pl-4 pr-3 rounded-full bg-white border border-[#E8E3DC] active:bg-[#F5F0EA] text-sm font-medium text-[#1C1C1C]"
          >
            <svg aria-hidden="true" className="w-4 h-4 text-[#4C674A]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" viewBox="0 0 24 24">
              <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" />
              <circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
            </svg>
            Filtrar y ordenar
            {activeFilters > 0 && (
              <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#4C674A] text-white text-[11px] font-bold tabular-nums inline-flex items-center justify-center">
                <span className="sr-only">, filtros activos: </span>{activeFilters}
              </span>
            )}
          </button>
        </div>

        <div className={`${hasSubs ? 'flex' : 'hidden sm:flex'} flex-col sm:flex-row gap-4 mb-10 items-start sm:items-center justify-between`}>
          <div className="flex flex-col sm:flex-row gap-4 flex-1 w-full min-w-0">
            {hasSubs && (
              <div className="chips-scroll flex sm:flex-wrap gap-2 w-[calc(100%+3rem)] sm:w-auto overflow-x-auto sm:overflow-visible -mx-6 px-6 sm:mx-0 sm:px-0">
                <button
                  onClick={() => setSelectedSub(null)}
                  aria-pressed={!selectedSub}
                  className={`tap inline-flex items-center h-10 sm:h-auto px-4 sm:py-1.5 rounded-full text-xs font-medium tracking-wide whitespace-nowrap transition-colors ${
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
                    className={`tap inline-flex items-center h-10 sm:h-auto px-4 sm:py-1.5 rounded-full text-xs font-medium tracking-wide whitespace-nowrap transition-colors ${
                      selectedSub === sub ? 'bg-[#4C674A] text-white' : 'bg-white border border-[#E8E3DC] text-[#555] hover:border-[#4C674A]'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            )}
            
            {/* Price Filter (en mobile vive en el sheet) */}
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-sm text-[#6B6A62] font-medium" aria-hidden="true">Precio:</span>
              <label htmlFor="precio-min" className="sr-only">Precio mínimo</label>
              <input
                id="precio-min"
                type="number"
                inputMode="numeric"
                enterKeyHint="done"
                autoComplete="off"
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
                enterKeyHint="done"
                autoComplete="off"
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
            className="hidden sm:block w-full sm:w-auto px-4 py-2 bg-white border border-[#E8E3DC] rounded-xl text-base sm:text-sm text-[#555] focus:border-[#4C674A] cursor-pointer"
          >
            <option value="price-asc">Precio: menor a mayor</option>
            <option value="price-desc">Precio: mayor a menor</option>
          </select>
        </div>

        {/* Sheet de filtros (mobile) */}
        <dialog
          ref={sheetRef}
          aria-labelledby="filtros-titulo"
          tabIndex={-1}
          onCancel={(e) => { e.preventDefault(); setSheetOpen(false); }}
          onClick={(e) => { if (e.target === e.currentTarget) setSheetOpen(false); }}
          className="bottom-sheet bg-white p-0 text-[#1C1C1C] shadow-2xl outline-none"
        >
          <div className="flex flex-col max-h-[88dvh]">
            {/* Handle: arrastrar hacia abajo cierra */}
            <div {...drag} aria-hidden="true" className="flex-shrink-0 h-7 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing">
              <span className="w-10 h-1 rounded-full bg-[#D9D3C9]" />
            </div>
            <div className="overflow-y-auto overscroll-contain px-6 pb-4">
              <h2 id="filtros-titulo" className="font-serif text-2xl">Filtrar y ordenar</h2>

              <fieldset className="mt-6">
                <legend className="text-sm font-medium mb-2">Precio</legend>
                <div className="flex items-center gap-3">
                  <label className="flex-1">
                    <span className="block text-xs text-[#6B6A62] mb-1">Precio mínimo</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      enterKeyHint="done"
                      autoComplete="off"
                      placeholder="$"
                      value={minPrice}
                      onChange={e => setMinPrice(e.target.value ? Number(e.target.value) : '')}
                      className="w-full h-12 px-3 text-base bg-white border border-[#E8E3DC] rounded-xl focus:border-[#4C674A] placeholder:text-[#6B6A62]"
                    />
                  </label>
                  <label className="flex-1">
                    <span className="block text-xs text-[#6B6A62] mb-1">Precio máximo</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      enterKeyHint="done"
                      autoComplete="off"
                      placeholder="$"
                      value={maxPrice}
                      onChange={e => setMaxPrice(e.target.value ? Number(e.target.value) : '')}
                      className="w-full h-12 px-3 text-base bg-white border border-[#E8E3DC] rounded-xl focus:border-[#4C674A] placeholder:text-[#6B6A62]"
                    />
                  </label>
                </div>
              </fieldset>

              <label className="block mt-6">
                <span className="block text-sm font-medium mb-2">Ordenar por</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-full h-12 px-4 bg-white border border-[#E8E3DC] rounded-xl text-base text-[#555] focus:border-[#4C674A]"
                >
                  <option value="price-asc">Precio: menor a mayor</option>
                  <option value="price-desc">Precio: mayor a menor</option>
                </select>
              </label>
            </div>
            <div className="flex-shrink-0 grid grid-cols-[auto_1fr] gap-3 px-6 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#F0EDE8]">
              <button
                type="button"
                onClick={() => { setMinPrice(''); setMaxPrice(''); setSortBy('price-asc'); }}
                className="tap h-12 px-5 rounded-xl border border-[#E8E3DC] active:bg-[#F5F0EA] text-sm font-medium text-[#1C1C1C]"
              >
                Limpiar
              </button>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="tap h-12 rounded-xl bg-[#3C503A] active:bg-[#2d4a2b] text-white text-sm font-medium tracking-wide tabular-nums"
              >
                Ver {products.length} {products.length === 1 ? 'producto' : 'productos'}
              </button>
            </div>
          </div>
        </dialog>

        {/* Filtros rápidos: siempre a la vista (también en mobile) */}
        <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="Filtros rápidos">
          {saleCount > 0 && (
            <button type="button" onClick={() => setOnlySale((v) => !v)} aria-pressed={onlySale} className={`tap inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-xs font-medium tracking-wide whitespace-nowrap transition-colors ${
                onlySale ? 'bg-[#1C1C1C] text-white' : 'bg-white border border-[#E8E3DC] text-[#555] hover:border-[#4C674A]'
              }`}>
              <span className={`w-2 h-2 rounded-full ${onlySale ? 'bg-white' : 'bg-[#B42318]'}`} aria-hidden="true" />
              En oferta <span className="tabular-nums opacity-70">({saleCount})</span>
            </button>
          )}
          <button type="button" onClick={() => setOnlyStock((v) => !v)} aria-pressed={onlyStock} className={`tap inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-xs font-medium tracking-wide whitespace-nowrap transition-colors ${
                onlyStock ? 'bg-[#1C1C1C] text-white' : 'bg-white border border-[#E8E3DC] text-[#555] hover:border-[#4C674A]'
              }`}>
            Sólo con stock
          </button>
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
            {onlySale || onlyStock || minPrice !== '' || maxPrice !== '' ? (
              <>
                <p>No hay productos con estos filtros.</p>
                <button
                  type="button"
                  onClick={() => { setOnlySale(false); setOnlyStock(false); setMinPrice(''); setMaxPrice(''); }}
                  className="tap mt-4 min-h-[44px] px-5 rounded-full border border-[#E8E3DC] bg-white text-sm text-[#1C1C1C] hover:border-[#4C674A]"
                >
                  Quitar filtros
                </button>
              </>
            ) : (
              <p>No hay productos disponibles por el momento.</p>
            )}
          </div>
        )}

        <div className="mt-20 pt-12 border-t border-[#F0EDE8]">
          <p className="text-xs tracking-widest uppercase text-[#6B6A62] mb-6 text-center">Explorar otras categorías</p>
          <div className="flex flex-wrap gap-3 justify-center">
            {(otherCategoriesFor[cat] || []).map(([slug, m]) => (
              <Link
                key={slug}
                href={`/categoria/${slug}`}
                className="tap flex items-center gap-2 px-5 py-2.5 bg-white border border-[#E8E3DC] rounded-full text-sm text-[#555] hover:border-[#4C674A] hover:text-[#4C674A] transition-colors"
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
