import type { Metadata } from 'next';
import Link from 'next/link';
import { getStoreFlat } from '@/lib/productsDb';
import ProductCard from '@/components/ProductCard';

export const metadata: Metadata = {
  title: 'Buscar',
  robots: { index: false, follow: true },
};

// Minúsculas y sin acentos: "yérba" encuentra "yerba"
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default async function BuscarPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const raw = (typeof q === 'string' ? q : '').trim();
  const query = fold(raw);

  // Sin ocultos; si la DB falla cae al JSON local
  const results = query
    ? (await getStoreFlat()).filter(p => fold(`${p.name} ${p.description ?? ''}`).includes(query))
    : [];

  return (
    <div className="min-h-[100svh] bg-[#F5F0EA] pt-28 pb-16">
      <div className="max-w-7xl mx-auto px-6 md:px-12">
        <form action="/buscar" method="get" role="search" className="flex gap-2 mb-8 max-w-xl">
          <label htmlFor="buscar-q" className="sr-only">Buscar productos</label>
          <input
            id="buscar-q"
            type="search"
            name="q"
            enterKeyHint="search"
            defaultValue={raw}
            placeholder="Buscar mates, bombillas, yerbas..."
            className="flex-1 px-4 py-3 text-base bg-white border border-[#E8E3DC] rounded-xl focus:outline-none focus:border-[#4C674A]"
          />
          <button type="submit" className="tap px-6 py-3 rounded-xl bg-[#1C1C1C] text-white text-xs font-semibold tracking-widest uppercase hover:bg-[#4C674A] transition-colors">
            Buscar
          </button>
        </form>

        {!query ? (
          <p className="text-[#666] text-center py-20">Escribí qué estás buscando: un mate, una bombilla, una yerba...</p>
        ) : (
          <>
            <h1 className="text-2xl text-[#1C1C1C] mb-2 font-serif">
              Resultados para &quot;{raw}&quot;
            </h1>
            <p className="text-[#666] text-sm mb-8">{results.length} producto{results.length !== 1 ? 's' : ''} encontrado{results.length !== 1 ? 's' : ''}</p>

            {results.length === 0 ? (
              <p className="text-[#666] text-center py-20">No se encontraron productos.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {results.map(p =><ProductCard key={p.id} product={p} />)}
              </div>
            )}
          </>
        )}

        <Link href="/" className="inline-block mt-8 text-xs tracking-widest uppercase text-[#4C674A] hover:underline">← Volver a la tienda</Link>
      </div>
    </div>
  );
}
