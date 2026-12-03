import type { MetadataRoute } from 'next';
import { getStoreFlat } from '@/lib/productsDb';

const SITE_URL = 'https://tienda-mates.vercel.app';

export const revalidate = 3600;

// Productos visibles en la tienda (incluye los creados desde el admin; sin DB usa el JSON local)
async function getAllProductHrefs(): Promise<string[]> {
  return [...new Set((await getStoreFlat()).map((p) => p.href || p.id))];
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const productRoutes = (await getAllProductHrefs()).map(href => ({
    url: `${SITE_URL}/producto/${href}`,
    lastModified: new Date(),
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }));

  const categoryRoutes = ['mates', 'termos', 'yerbas', 'bombillas', 'accesorios', 'combos'].map(cat => ({
    url: `${SITE_URL}/categoria/${cat}`,
    lastModified: new Date(),
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }));

  return [
    { url: SITE_URL, lastModified: new Date(), changeFrequency: 'weekly', priority: 1.0 },
    { url: `${SITE_URL}/ofertas`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE_URL}/politica-de-privacidad`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.5 },
    { url: `${SITE_URL}/terminos-y-condiciones`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.5 },
    ...categoryRoutes,
    ...productRoutes,
  ];
}
