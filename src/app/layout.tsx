import type { Metadata, Viewport } from 'next';
import { dmSerif, dmSans } from '@/lib/fonts';
import ViewTransitions from '@/components/ViewTransitions';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://tienda-mates.vercel.app'),
  title: {
    default: 'FFMATES | Tienda de Mates Artesanales en Argentina',
    template: '%s | FFMATES',
  },
  description:
    'Tienda de mates artesanales en Córdoba, Argentina. Mates imperiales, camioneros, bombillas de alpaca y yerbas seleccionadas. Envíos seguros a todo el país. ¡Comprá online hoy!',
  keywords: [
    'mates artesanales',
    'mate imperial',
    'mate camionero',
    'bombillas alpaca',
    'yerba mate',
    'accesorios mate',
    'tienda de mates',
    'mates córdoba',
    'comprar mate online',
    'Argentina',
  ],
  authors: [{ name: 'FFMates' }],
  creator: 'FFMates',
  publisher: 'FFMates',
  robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
  verification: { google: 'qVJfvKTooZZ0w5MC9MiktuJCeRHnR9MR0_YY9g4Ng_4' },
  openGraph: {
    siteName: 'FFMATES',
    locale: 'es_AR',
    type: 'website',
    images: [{ url: '/og-home.jpg', width: 1200, height: 630, alt: 'FFMATES - Tienda de mates artesanales' }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@ffmates',
    images: ['/og-home.jpg'],
  },
  icons: {
    icon: [
      { url: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/favicon-32.png',
    apple: '/apple-icon.png',
  },
  manifest: '/manifest.json',
};

// El header de la tienda es verde (no hay dark mode): la barra de estado sigue ese color
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: '#3C503A',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" data-scroll-behavior="smooth" className={`${dmSerif.variable} ${dmSans.variable}`} suppressHydrationWarning>
      <body>
        {children}
        <ViewTransitions />
      </body>
    </html>
  );
}
