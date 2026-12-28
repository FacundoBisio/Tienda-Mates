const isProd = process.env.NODE_ENV === 'production';

// 'unsafe-eval' sólo en dev: lo necesita el refresh de Next, en producción no
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"} https://www.googletagmanager.com https://connect.facebook.net`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  `connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://stats.g.doubleclick.net https://www.googletagmanager.com https://www.facebook.com${isProd ? '' : ' ws: wss:'}`,
  "frame-src 'self'",
  "frame-ancestors 'none'",
].join('; ');

// Admin: quitar fondo carga la librería desde jsDelivr y el modelo/wasm desde staticimgly.com (ver processImage.ts)
const adminCsp = csp
  // 'unsafe-eval': onnxruntime (dentro de la librería) arma funciones con new Function
  .replace(/script-src 'self'[^;]*/, (m) => m.replace(" 'unsafe-eval'", '').replace("script-src 'self'", "script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net"))
  .replace("connect-src 'self'", "connect-src 'self' blob: data: https://cdn.jsdelivr.net https://staticimgly.com")
  + "; worker-src 'self' blob:";

/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '*.public.blob.vercel-storage.com' }],
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: csp,
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          }
        ],
      },
      // Va después: para la misma clave gana el último header que matchea
      { source: '/admin/:path*', headers: [{ key: 'Content-Security-Policy', value: adminCsp }] },
    ];
  },
};

export default nextConfig;
