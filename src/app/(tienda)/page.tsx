// src/app/page.tsx — Home (Server Component)
import React from 'react';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { CraftIcon, TruckIcon, ChatIcon } from '@/components/Icons';
import TransitionLink from '@/components/TransitionLink';
import type { Metadata } from 'next';
import { getFeatured } from '@/lib/productsDb';
import { getOffers } from '@/lib/storeQueries';
import ProductCard from '@/components/ProductCard';

// Estática con ISR: los destacados vienen de la DB y el admin la invalida al editar productos
export const revalidate = 60;

const ProductSection = dynamic(() => import('@/components/ProductSection'));
const Accordion = dynamic(() => import('@/components/Accordion'));

export const metadata: Metadata = {
  title: 'FFMATES | Tienda de Mates Artesanales en Argentina',
  description:
    'Comprá mates artesanales, bombillas de alpaca, termos y yerbas seleccionadas online. Piezas únicas hechas a mano en Córdoba, Argentina. Envíos a todo el país.',
  alternates: { canonical: 'https://tienda-mates.vercel.app' },
  openGraph: {
    title: 'FFMATES | Tienda de Mates Artesanales en Argentina',
    description:
      'Comprá mates artesanales, bombillas de alpaca, termos y yerbas seleccionadas online. Piezas únicas hechas a mano en Córdoba. Envíos a todo el país.',
    url: 'https://tienda-mates.vercel.app',
    type: 'website',
    images: [{ url: '/og-home.jpg', width: 1200, height: 630, alt: 'FFMATES - Mates artesanales' }],
  },
};


// ── Hero ────────────────────────────────────────────────────────
const Hero = () => (
  <section
    id="inicio"
    className="on-dark relative min-h-[88svh] md:min-h-[100svh] flex items-end md:items-center pb-24 md:pb-0 overflow-hidden"
    style={{ background: 'linear-gradient(135deg, #1a2e19 0%, #2d4a2b 30%, #3C503A 55%, #4C674A 80%, #5a7a57 100%)' }}
  >
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      <div style={{ position: 'absolute', top: '-10%', right: '-5%', width: '600px', height: '600px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(127,153,124,0.25) 0%, transparent 70%)' }} />
      <div style={{ position: 'absolute', bottom: '-15%', left: '-10%', width: '700px', height: '700px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(76,103,74,0.3) 0%, transparent 70%)' }} />
      <svg className="absolute inset-0 w-full h-full opacity-[0.04]" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse">
            <path d="M 60 0 L 0 0 0 60" fill="none" stroke="white" strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
      </svg>
      {/* Una sola imagen: mitad derecha en desktop, pantalla completa en mobile (máscara en globals.css) */}
      <div className="hero-media">
        <Image src="/images/mates/imperiales/ImperialConBase.webp" alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover object-center" priority />
      </div>
    </div>

    <div className="relative z-10 max-w-7xl mx-auto px-6 md:px-12 w-full">
      <div className="max-w-xl">
        <p className="text-xs tracking-[0.3em] uppercase text-white/50 mb-5">
          Mates artesanales · Córdoba, Argentina
        </p>
        <h1 className="text-5xl md:text-7xl font-normal text-white leading-tight mb-8 md:mb-6 font-serif">
          El mate que<br /><em style={{ color: '#a8c5a5' }}>te define</em>
        </h1>
        <p className="hidden md:block text-white/65 text-lg leading-relaxed mb-10 max-w-md">
          Piezas únicas hechas a mano. Cada mate cuenta una historia. ¿Cuál va a ser la tuya?
        </p>
        <div className="flex flex-wrap gap-4 mt-2">
          <TransitionLink href="/categoria/mates" className="px-8 py-3.5 bg-white text-[#2d4a2b] rounded-full text-sm font-semibold tracking-wide hover:bg-[#a8c5a5] transition-[background-color,transform] duration-[var(--dur-ui)] ease-[var(--ease-out)] motion-safe:active:scale-[0.98]">
            Explorar mates
          </TransitionLink>
          <a href="#nosotros" className="px-8 py-3.5 border border-white/30 text-white rounded-full text-sm font-medium tracking-wide hover:border-white/70 transition-[border-color,transform] duration-[var(--dur-ui)] ease-[var(--ease-out)] motion-safe:active:scale-[0.98]">
            Nuestra historia
          </a>
        </div>
      </div>
    </div>

    <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 text-white/30">
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 9l-7 7-7-7" />
      </svg>
    </div>
  </section>
);

// ── Ofertas (sólo si hay alguna activa) ─────────────────────────
const Ofertas = async () => {
  const { items, title } = await getOffers();
  if (!items.length) return null;
  return (
    <section id="ofertas" className="py-20 px-6 bg-white">
      <div className="max-w-7xl mx-auto">
        <div className="reveal flex flex-wrap items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs tracking-[0.25em] uppercase text-[#B42318] font-semibold mb-3">Hasta agotar stock</p>
            <h2 className="text-4xl md:text-5xl font-normal text-[#1C1C1C] font-serif">{title}</h2>
          </div>
          <TransitionLink href="/ofertas" className="tap text-xs font-semibold tracking-widest uppercase text-[#1C1C1C] hover:text-[#4C674A] transition-colors">
            Ver todas ({items.length}) →
          </TransitionLink>
        </div>
        <div className="reveal grid grid-cols-2 lg:grid-cols-4 gap-4">
          {items.slice(0, 4).map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      </div>
    </section>
  );
};

// ── Productos Destacados ─────────────────────────────────────────
const ProductosDestacados = async () => {
  const destacados = (await getFeatured()).map((p) => ({
    name: p.name,
    price: `$${p.price.toLocaleString('es-AR')}`,
    image: p.image,
    href: `/producto/${p.href || p.id}`,
    tag: p._subKey ?? 'Destacado',
  }));
  if (!destacados.length) return null;
  return (
  <section className="py-20 px-6 bg-[#FAFAF8]">
    <div className="max-w-7xl mx-auto">
      <div className="reveal text-center mb-12">
        <p className="text-xs tracking-[0.25em] uppercase text-[#4C674A] font-semibold mb-3">Selección</p>
        <h2 className="text-4xl md:text-5xl font-normal text-[#1C1C1C] font-serif">
          Productos destacados
        </h2>
      </div>
      {/* Con 1–2 destacados la grilla se centra en vez de dejar columnas vacías */}
      <div className={`reveal grid grid-cols-1 gap-6 ${
        destacados.length === 1 ? 'max-w-sm mx-auto' : destacados.length === 2 ? 'md:grid-cols-2 max-w-3xl mx-auto' : 'md:grid-cols-3'
      }`}>
        {destacados.map((item, i) => (
          <TransitionLink key={i} href={item.href} className="tap-lg group relative overflow-hidden rounded-3xl bg-[#4C674A]" style={{ aspectRatio: '3/4' }}>
            {/* Viaja a la imagen principal de la ficha */}
            <div data-vt="product-image" className="absolute inset-0 overflow-hidden rounded-3xl">
              <Image src={item.image} alt={item.name} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition-transform duration-[600ms] ease-[var(--ease-out)] motion-safe:group-hover:scale-[1.04]" />
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent transition-opacity duration-300 group-hover:from-black/70" />
            <div className="absolute top-5 left-5">
              <span className="text-[11px] font-semibold uppercase tracking-widest bg-white/20 backdrop-blur-sm text-white px-3 py-1.5 rounded-full border border-white/20">{item.tag}</span>
            </div>
            <div className="absolute bottom-0 left-0 right-0 p-7">
              <h3 className="text-white text-xl font-medium leading-snug mb-1">{item.name}</h3>
              <p className="text-white/60 text-sm">{item.price}</p>
              <div className="mt-4 flex items-center gap-2 text-white/80 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-[opacity,transform] duration-[var(--dur-ui)] ease-[var(--ease-out)] motion-safe:translate-y-2 motion-safe:group-hover:translate-y-0">
                <span className="text-xs tracking-widest uppercase">Ver producto</span>
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
          </TransitionLink>
        ))}
      </div>
    </div>
  </section>
  );
};

// ── Sobre Nosotros ───────────────────────────────────────────────
const stats = [
  { value: '500+', label: 'Clientes satisfechos' },
  { value: '60+', label: 'Modelos únicos' },
  { value: '4★', label: 'Valoración promedio' },
  { value: '24hs', label: 'Tiempo de respuesta' },
];

const SobreNosotros = () => (
  <section id="nosotros" className="relative py-28 px-6 overflow-hidden bg-white">
    {/* Imagen en el lado derecho con difuminado hacia la izquierda */}
    <div className="hidden lg:block absolute right-0 top-0 h-full w-1/2"
      style={{
        maskImage: 'linear-gradient(to left, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.2) 60%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to left, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.2) 60%, transparent 100%)',
      }}
    >
      <Image src="/feria-frente.webp" alt="" fill sizes="50vw" className="object-cover object-center" />
    </div>
    {/* Variante para mobile/tablet: imagen arriba, más sutil */}
    <div className="block lg:hidden absolute top-0 left-0 w-full h-1/2 opacity-20"
      style={{
        maskImage: 'linear-gradient(to bottom, rgba(0,0,0,1) 0%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,1) 0%, transparent 100%)',
      }}
    >
      <Image src="/nosotros-feria.webp" alt="" fill sizes="100vw" className="object-cover object-top" />
    </div>

    <div className="relative z-10 max-w-7xl mx-auto">
      <div className="reveal max-w-2xl mb-14">
        <p className="text-xs tracking-[0.25em] uppercase text-[#4C674A] font-semibold mb-4">Nuestra historia</p>
        <h2 className="text-4xl md:text-5xl font-normal text-[#1C1C1C] leading-tight font-serif">
          Más que un mate,<br /><em>una tradición</em>
        </h2>
        <p className="mt-6 text-[#555] text-lg leading-relaxed">
          En <strong className="text-[#4C674A] font-medium">FFMates</strong> creemos que un buen mate es un compañero de momentos. Trabajamos cada pieza con la misma pasión con que se prepara el primer mate de la mañana.
        </p>
      </div>

      <div className="reveal grid grid-cols-2 md:grid-cols-4 gap-4 mb-16 p-6 rounded-3xl bg-white/80 backdrop-blur-md border border-[#E8E3DC] shadow-sm">
        {stats.map((s) => (
          <div key={s.label} className="text-center py-2">
            <p className="text-3xl md:text-4xl font-normal text-[#3C503A] mb-1 font-serif">{s.value}</p>
            <p className="text-xs text-[#6B6A62] tracking-wide">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {([
          { num: '01', title: 'Calidad Artesanal', desc: 'Cada pieza es única, trabajada a mano con calabaza brasileña seleccionada y cuero vacuno legítimo. Sin producción en serie.', accent: '#4C674A', bg: 'rgba(240,245,239,0.9)', Icon: CraftIcon },
          { num: '02', title: 'Envíos a Todo el País', desc: 'Recibí tu pedido en la puerta. Embalamos con cuidado para que llegue perfecto, sin importar dónde estés en Argentina.', accent: '#3C503A', bg: 'rgba(234,240,233,0.9)', Icon: TruckIcon },
          { num: '03', title: 'Atención Personalizada', desc: 'Te asesoramos por WhatsApp para que elijas el mate ideal. ¿Buscás un regalo especial? Consultanos y lo pensamos juntos.', accent: '#2d4a2b', bg: 'rgba(228,237,227,0.9)', Icon: ChatIcon },
        ] as const).map((item) => (
          <div
            key={item.num}
            className="reveal relative rounded-3xl p-8 overflow-hidden backdrop-blur-sm"
            style={{ backgroundColor: item.bg }}
          >
            <span className="absolute -top-4 -right-2 text-[120px] font-bold leading-none select-none pointer-events-none" style={{ color: item.accent, opacity: 0.06 }}>{item.num}</span>
            <item.Icon className="w-7 h-7 mb-5" style={{ color: item.accent }} />
            <p className="text-xs text-[#6B6A62] font-mono mb-3">{item.num}</p>
            <h3 className="text-xl font-medium text-[#1C1C1C] mb-3">{item.title}</h3>
            <p className="text-[#666] text-sm leading-relaxed">{item.desc}</p>
            <div className="mt-6 w-10 h-0.5 rounded-full" style={{ backgroundColor: item.accent }} />
          </div>
        ))}
      </div>
    </div>
  </section>
);

// ── FAQ ──────────────────────────────────────────────────────────
const faqItems = [
  { title: '¿Hacen envíos a todo el país?', content: 'Sí, enviamos a todo el país. Las compras desde $150.000 tienen envío gratis; para montos menores coordinamos el costo por WhatsApp antes de confirmar tu pedido.' },
  { title: '¿Los mates vienen curados?', content: 'La mayoría de nuestros mates de calabaza requieren un proceso de curado. Incluimos un instructivo paso a paso con tu compra. El proceso es simple: llenalo con yerba usada, dejalo 24 hs y repetí 2-3 veces.' },
  { title: '¿Qué medios de pago aceptan?', content: 'Aceptamos transferencias bancarias, efectivo y efectivo digital. Todo se coordina directamente por WhatsApp para garantizar una compra segura y personalizada.' },
  { title: '¿Cómo curar el mate de calabaza?', content: 'Llenalo con yerba usada y agua caliente (no hirviendo), dejalo reposar 24 hs, vacialo y raspá suavemente el interior con una cucharita. Repetí el proceso 2 o 3 veces. Es fundamental para evitar grietas y que el mate tome buen sabor.' },
  { title: '¿Tienen garantía los productos?', content: 'Sí, todos nuestros productos cuentan con garantía por defectos de fabricación. Si tenés algún inconveniente dentro de los 30 días de recibido, contactanos por WhatsApp y lo resolvemos sin problema.' },
  { title: '¿Puedo pedir un mate personalizado?', content: 'Por supuesto. Consultanos por WhatsApp con tu idea y trabajamos juntos para crear algo único. Ideal para regalos especiales, cumpleaños o eventos corporativos.' },
];

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqItems.map(item => ({
    '@type': 'Question',
    name: item.title,
    acceptedAnswer: { '@type': 'Answer', text: item.content },
  })),
};

const orgSchema = {
  '@context': 'https://schema.org',
  '@type': 'Store',
  name: 'FFMates',
  url: 'https://tienda-mates.vercel.app',
  logo: 'https://tienda-mates.vercel.app/Logo.png',
  image: 'https://tienda-mates.vercel.app/og-home.jpg',
  description: 'Tienda de mates artesanales, bombillas, termos y yerbas seleccionadas en Córdoba, Argentina.',
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Córdoba',
    addressRegion: 'Córdoba',
    addressCountry: 'AR',
  },
  priceRange: '$$',
  currenciesAccepted: 'ARS',
  paymentAccepted: 'Transferencia bancaria, Efectivo',
  areaServed: {
    '@type': 'Country',
    name: 'Argentina',
  },
};

const FAQSection = () => (
  <section id="faq" className="py-28 px-6 bg-[#FAFAF8]">
    <div className="max-w-3xl mx-auto">
      <div className="reveal mb-14 text-center">
        <p className="text-xs tracking-[0.25em] uppercase text-[#4C674A] font-semibold mb-3">Preguntas frecuentes</p>
        <h2 className="text-4xl font-normal text-[#1C1C1C] font-serif">¿Tenés dudas?</h2>
      </div>
      <div className="reveal">
        <Accordion items={faqItems} />
      </div>
    </div>
  </section>
);

// ── Page ─────────────────────────────────────────────────────────
export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
      <Hero />
      <Ofertas />
      <ProductosDestacados />
      <ProductSection />
      <SobreNosotros />
      <FAQSection />
    </>
  );
}
