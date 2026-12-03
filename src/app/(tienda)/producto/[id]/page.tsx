// src/app/producto/[id]/page.tsx — Server Component shell
import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ProductDetail from '@/components/ProductDetail';
import { getLowStockThreshold, getProductPage } from '@/lib/storeQueries';

const SITE_URL = 'https://tienda-mates.vercel.app';

// ISR: se cachea por producto y el admin la invalida al editar
export const revalidate = 60;

// Lee de la DB (sin ocultos, sólo reseñas aprobadas) con fallback al JSON local
const getProduct = cache(getProductPage);

const absolute = (src: string) => (src?.startsWith('http') ? src : `${SITE_URL}${src}`);

export async function generateMetadata(
  { params }: { params: Promise<{ id: string }> }
): Promise<Metadata> {
  const { id } = await params;
  const data = await getProduct(id);
  if (!data) notFound(); // acá (antes del streaming) para que el status sea 404 real
  const { product } = data;

  const ogImage = absolute(product.image);

  const slug = product.href || product.id;
  const desc = `Comprá ${product.name} online en FFMATES. ${product.category ? `Categoría: ${product.category}.` : ''} Precio: $${product.price.toLocaleString('es-AR')}. Envío a todo el país.`;
  const keywords = [
    product.name,
    product.category || 'mate artesanal',
    'comprar online',
    'FFMATES',
    'mates artesanales Argentina',
    'envío a todo el país',
  ].filter(Boolean) as string[];

  return {
    title: product.name,
    description: desc,
    keywords,
    alternates: { canonical: `${SITE_URL}/producto/${slug}` },
    openGraph: {
      title: `${product.name} | FFMATES`,
      description: desc,
      images: [{ url: ogImage, width: 800, height: 800, alt: product.name }],
      url: `${SITE_URL}/producto/${slug}`,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${product.name} | FFMATES`,
      description: desc,
      images: [ogImage],
    },
  };
}

export default async function ProductoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [data, lowStock] = await Promise.all([getProduct(id), getLowStockThreshold()]);
  if (!data) notFound();
  const { product, categorySlug, categoryLabel, related } = data;

  const reviews = product.reviews ?? [];
  const ratingAvg = reviews.length
    ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length
    : 0;

  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    image: [product.image, ...(product.gallery ?? [])].map(absolute),
    sku: product.id,
    description: product.description || `${product.name} — mate artesanal de FFMates`,
    brand: { '@type': 'Brand', name: 'FFMates' },
    offers: {
      '@type': 'Offer',
      price: product.price,
      priceCurrency: 'ARS',
      availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      url: `${SITE_URL}/producto/${product.href || product.id}`,
      priceValidUntil: `${new Date().getFullYear() + 1}-12-31`,
      seller: { '@type': 'Organization', name: 'FFMates' },
    },
    ...(reviews.length > 0 && {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: Number(ratingAvg.toFixed(1)),
        reviewCount: reviews.length,
        bestRating: 5,
        worstRating: 1,
      },
      review: reviews.map(r => ({
        '@type': 'Review',
        author: { '@type': 'Person', name: r.author },
        datePublished: r.date,
        reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
        reviewBody: r.text,
      })),
    }),
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Inicio', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: categoryLabel, item: `${SITE_URL}/categoria/${categorySlug}` },
      { '@type': 'ListItem', position: 3, name: product.name, item: `${SITE_URL}/producto/${product.href || product.id}` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ProductDetail product={product} categorySlug={categorySlug} categoryLabel={categoryLabel} related={related} lowStock={lowStock} ratingAvg={ratingAvg} />
    </>
  );
}
