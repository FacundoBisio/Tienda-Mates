import type { Metadata } from 'next';
import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import { getOffers } from '@/lib/storeQueries';

// ISR: el admin la invalida al editar precios/ofertas
export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Ofertas',
  description: 'Mates, bombillas, termos y yerbas en oferta en FFMATES. Envíos a todo el país.',
  alternates: { canonical: 'https://tienda-mates.vercel.app/ofertas' },
};

export default async function OfertasPage() {
  const { items, title } = await getOffers();

  return (
    <div className="min-h-[100svh] bg-[#F5F0EA] pt-28 pb-16">
      <div className="max-w-7xl mx-auto px-6 md:px-12">
        <p className="text-xs tracking-[0.25em] uppercase text-[#B42318] font-semibold mb-3 mt-6">Precios rebajados</p>
        <h1 className="text-4xl md:text-5xl font-normal text-[#1C1C1C] font-serif mb-2">{title}</h1>
        <p className="text-[#666] text-sm mb-8">
          {items.length ? `${items.length} producto${items.length !== 1 ? 's' : ''} con descuento, hasta agotar stock.` : ''}
        </p>

        {items.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-[#666] mb-6">Ahora no hay ofertas activas. Volvé pronto.</p>
            <Link href="/categoria/mates" className="tap inline-block px-6 py-3 rounded-xl bg-[#1C1C1C] text-white text-xs font-semibold tracking-widest uppercase hover:bg-[#4C674A] transition-colors">
              Ver mates
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {items.map((p, i) => <ProductCard key={p.id} product={p} priority={i < 4} />)}
          </div>
        )}
      </div>
    </div>
  );
}
