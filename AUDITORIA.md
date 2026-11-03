# Auditoría FF.Mates — Fase 0

Fecha: 2026-11-03 · Alcance: home, categoría, producto, buscar, favoritos, carrito, admin, login, API y config.
Método: lectura completa de `src/`, `npm run build` (Next 14.2.15), detector de Impeccable, cálculo de contraste y revisión del CSS compilado.

> Nota de versión: `package.json` tiene **Next 14.2.15** (no 15). El código ya usa `params: Promise<...>` (estilo 15) y funciona porque `await` sobre un objeto plano no rompe. Subir a 15 no es necesario para ningún fix de esta lista; si se quiere, va aparte.

## Puntaje (Impeccable audit)

| # | Dimensión | Puntaje | Hallazgo clave |
|---|---|---|---|
| 1 | Accesibilidad | 1/4 | Carrito y paneles ocultos siguen siendo navegables con teclado; sin foco visible; texto gris #888 a 3.4:1 |
| 2 | Rendimiento | 2/4 | `/api/products` se genera estático en el build; todo el catálogo se baja en el cliente en cada página |
| 3 | Theming | 1/4 | 344 colores hex hardcodeados; los tokens `brand.*` de Tailwind se usan 3 veces |
| 4 | Responsive | 2/4 | Botón flotante de WhatsApp tapa el CTA del carrito; targets de 16–28 px; inputs que hacen zoom en iOS |
| 5 | Integridad | 2/4 | La tipografía de títulos no carga (bug de nombre de fuente); favoritos sin forma de agregar; datos estáticos vs DB mezclados |
| **Total** | | **8/20** | **Pobre — necesita trabajo grande** |

**Veredicto de integridad: no pasa.** La identidad (verde #4C674A, crema, DM Serif) es coherente en intención, pero la implementación la contradice: la serif de marca nunca se aplica (ver C3), la tienda muestra datos de dos fuentes distintas (JSON estático y Mongo) según la página, y hay funciones con UI a medias (favoritos, EmailModal sin usar). El detector mecánico sólo marcó `animate-bounce` (advisory); el resto de los hallazgos son de revisión manual.

**Resumen:** 7 críticos · 16 altos · 18 medios · 8 bajos.

---

## CRÍTICO (P0) — rompen ventas, datos o seguridad

### C1. El catálogo público queda congelado en el momento del deploy
- **Archivo:** `src/app/api/products/route.ts`
- **Problema:** el build marca `/api/products` como `○ (Static)`. En Next 14 un `GET` sin lectura del request se prerenderiza una vez y no se revalida nunca. Todo lo que se cambia en el admin (precio, stock, productos nuevos) **no aparece en la tienda hasta el próximo deploy**. Además ejecuta `seedIfEmpty` (createIndex + countDocuments) en cada request dinámico.
- **Fix:** `export const revalidate = 60` (o `dynamic = 'force-dynamic'` + header de cache actual) y llamar `revalidatePath`/`revalidateTag('products')` desde las rutas admin al guardar. Sacar `seedIfEmpty` del hot path (script de seed aparte).

### C2. Login sin contraseña si falta `ADMIN_PASSWORD`
- **Archivo:** `src/app/api/admin/login/route.ts:19`
- **Problema:** `password !== process.env.ADMIN_PASSWORD`; si la variable no está definida en un entorno (preview de Vercel, por ejemplo), un `POST {}` da `undefined !== undefined` → false → **sesión de admin válida**. Además `!==` no es tiempo constante y `req.json()` sin try da 500 con body inválido.
- **Fix:** si falta la env → 500 fijo. Comparar `sha256(input)` vs `sha256(env)` con `crypto.timingSafeEqual`. Validar que `password` sea string.

### C3. La fuente de títulos de la marca no se aplica en ningún lado
- **Archivos:** 21 usos de `style={{ fontFamily: "'DM Serif Display', serif" }}` (page.tsx, Header, CategoryPage, ProductDetail, admin, etc.)
- **Problema:** `next/font` registra la fuente como `__DM_Serif_Display_d501d1` (verificado en `.next/static/css`). El nombre literal `'DM Serif Display'` no existe → todos los títulos caen a la serif por defecto del sistema (Times/Georgia). Es el principal motivo de que el sitio se vea "genérico".
- **Fix:** reemplazar por la clase `font-serif` (ya mapeada a `var(--font-dm-serif)` en `tailwind.config.js`).

### C4. Las imágenes subidas desde el admin no persisten en Vercel
- **Archivo:** `src/app/api/admin/upload/route.ts`
- **Problema (confirmado):** escribe con `fs.writeFile` en `public/`. En Vercel el filesystem es de solo lectura/efímero → falla o se pierde. Encima: `topKey`/`subKey` no se sanitizan (`../` permite escribir fuera de `public/images`), la extensión sale del nombre del archivo (se puede guardar `.html`/`.svg` con MIME `image/png`), el MIME lo declara el cliente, y un archivo con el mismo nombre pisa al existente.
- **Fix propuesto:** **Vercel Blob** (`@vercel/blob`, `put()` con `addRandomSuffix`), es lo más simple en Vercel y sirve por CDN. Alternativa: Cloudinary si se quieren transformaciones (recorte, webp automático) — más setup. Validar magic bytes, forzar extensión según tipo real, whitelist de carpeta, límite 5 MB. Agregar el dominio de Blob a `images.remotePatterns`.

### C5. Crear un producto con un ID existente lo sobrescribe sin aviso
- **Archivos:** `src/lib/productsDb.ts:62` (`replaceOne(..., { upsert: true })`), `src/app/api/admin/products/route.ts`
- **Problema:** `POST` con un id repetido reemplaza el documento completo (se pierden `reviews`, imagen, etc.). "Duplicar" genera `slug + '-copia'`, que choca la segunda vez. El seed ya trae un id duplicado (`set-matero-completo`), y el admin usa `key={id-index}` para tapar eso.
- **Fix:** `insertOne` + índice único en `id`; responder 409 si existe. Dedupe del seed.

### C6. La página de producto renderiza "Producto no encontrado" en el HTML del servidor
- **Archivos:** `src/app/producto/[id]/page.tsx`, `src/components/ProductDetail.tsx`
- **Problema:** `ProductDetail` es client component y busca el producto en `allProducts` del contexto, que arranca en `{}`. El HTML servido (lo que ve Google y lo que ve el usuario en 4G hasta que llega el fetch) dice "Producto no encontrado". El LCP (foto del producto) no existe hasta después de hidratar + fetch. IDs inexistentes devuelven 200 (soft 404).
- **Fix:** que la page (server) lea el producto de Mongo (`getProductById`, cacheado con `revalidate`), llame `notFound()` si no existe, y pase el producto como prop. Sólo el botón de carrito/compartir queda client.

### C7. El carrito cobra precios viejos
- **Archivos:** `src/context/Cart.tsx`, `src/components/CartSidebar.tsx`
- **Problema:** el carrito guarda en localStorage una copia completa del producto (con `price`). Si subís precios (inflación), el cliente que tenía cosas en el carrito manda por WhatsApp el **precio viejo** y el total viejo. Tampoco se re-chequea stock al cargar. `JSON.parse` sin try: un localStorage corrupto rompe toda la app.
- **Fix:** guardar sólo `{id, quantity}`; derivar nombre/precio/stock de `allProducts` al renderizar; descartar/ajustar items sin stock con aviso. try/catch en el parse.

---

## ALTO (P1)

### Seguridad
- **A1. Rate-limit en memoria no sirve** — `middleware.ts:4` y `login/route.ts:6`. En serverless/edge cada instancia tiene su propio `Map` y se reinicia. **Fix:** Upstash Redis (`@upstash/ratelimit`) o Vercel KV para el login (5/15 min por IP); quitar el rate-limit genérico del middleware (no aporta y suma 27 KB al middleware).
- **A2. Sesión vencida rompe el admin en silencio** — `middleware.ts:37`. Para `/api/admin/*` sin cookie devuelve **redirect a HTML**; el admin hace `r.json()` → excepción → "Cargando productos..." infinito o toasts que no aparecen. **Fix:** 401 JSON para `/api/*`; el cliente redirige a login al recibir 401.
- **A3. Validación de servidor incompleta** — `api/admin/products/*`. `description`, `image`, `name`, `_topKey`, `_subKey` no se validan en tipo/largo/enum; `stock` acepta decimales; `price` acepta `"1e9"`. **Fix:** un validador chico por ruta (sin librería, o `zod` si se prefiere: ~12 KB sólo server) con enum de categorías, enteros, largos máximos, y `image` restringido a `/images/...` o al dominio de Blob.
- **A4. CSP bloquea Google Analytics** — `next.config.mjs`. `script-src` no incluye `https://www.googletagmanager.com` ni `connect-src` a `*.google-analytics.com` → GA no registra nada en producción. Además `'unsafe-eval'` en producción no hace falta. **Fix:** agregar los dominios de GA, quitar `unsafe-eval`.
- **A5. ID de AdSense distinto en dos lugares** — `layout.tsx:50` (`...2963155`) vs `layout.tsx:60` (`...2963115`). Uno de los dos está mal; AdSense no valida la cuenta. **Fix:** confirmar el ID real y unificar.

### Datos / bugs
- **A6. `price` es string** (confirmado) — `types/index.ts`, `productsDb.ts`, `ProductCard`, `CartSidebar`, `CategoryPage`. Se parsea con `parseFloat` en 10+ lugares, el orden/filtrado depende de eso y no se puede hacer `$inc`/`$mul` en Mongo para precios masivos. **Fix:** `price: number`; script `scripts/migrate-price.mjs` que haga `updateMany({price: {$type: 'string'}}, [{ $set: { price: { $toDouble: '$price' } } }])` con dry-run previo (cuenta y lista los que no parsean), backup de la colección (`products_backup_<fecha>` vía `$out`) antes de aplicar, sin borrar nada.
- **A7. Doble toast y toast falso al agregar al carrito** — `ProductCard.tsx:31` muestra "agregado" además del toast del contexto, incluso cuando el contexto rechazó por falta de stock. **Fix:** que `addToCart` devuelva boolean y un solo toast.
- **A8. Favoritos inalcanzable** — `useWishlist` existe y `/favoritos` existe, pero **no hay ningún botón para marcar favorito**. **Fix:** botón corazón en `ProductCard` y `ProductDetail` (Fase 3 le da la micro-interacción).
- **A9. Datos de dos fuentes** — `sitemap.ts`, `producto/[id]/page.tsx` (metadata + JSON-LD), `opengraph-image.tsx` y `findProductByHref` leen el **JSON estático**; la tienda lee Mongo. Productos creados en el admin no tienen metadata, OG ni entrada en sitemap; precios en Google quedan viejos. **Fix:** todo server-side desde `productsDb` con cache.
- **A10. "Destacados" hardcodeados** — `app/page.tsx:97`. Nombre, precio e imagen escritos a mano: si cambia el precio en el admin, la home muestra otro. **Fix:** campo `featured: boolean` en el producto (se gestiona desde el admin) y leerlos de la DB.
- **A11. Categoría muestra "No hay productos" mientras carga** — `CategoryPage.tsx:198`, ignora `isLoading`. Además el listado entero se arma en el cliente (SEO: las categorías llegan vacías en el HTML). **Fix:** server component que trae los productos de la categoría; filtros/orden como client island o vía `searchParams`.

### Accesibilidad
- **A12. Carrito, búsqueda y menú ocultos siguen en el orden de tabulación** — `CartSidebar.tsx:35`, `Header.tsx:187,232`. Se ocultan con `translate-x-full` / `max-h-0`, sin `inert`/`aria-hidden`. Con teclado o lector de pantalla se entra al carrito cerrado. El carrito no tiene `role="dialog"`, `aria-modal`, trap de foco ni devuelve el foco al cerrar. Los modales del admin tampoco. **Fix:** `inert` cuando está cerrado; `role="dialog" aria-modal aria-labelledby`; foco inicial y retorno. (WCAG 2.4.3, 4.1.2)
- **A13. Sin foco visible** — Todo el sitio: `focus:outline-none` reemplazado por un cambio de borde sutil, y botones/links sin estilo de foco. Ningún `focus-visible` en el código. **Fix:** anillo global `:focus-visible { outline: 2px solid #4C674A; outline-offset: 2px }` (variante clara sobre fondos verdes). (WCAG 2.4.7)
- **A14. Contraste insuficiente en texto** — `#888` sobre `#FAFAF8` = **3.39:1** (se usa en descripciones, contadores, breadcrumbs, labels); `#999` = 2.85; `#aaa`/`#bbb` sobre crema ≈ 2:1 (estados vacíos, ayudas del admin); footer `#4C674A` sobre `#1a2e19` = **2.31:1**; "Agotado" `red-400` = 2.77. **Fix:** usar `#666` (5.49:1) como gris mínimo para texto; en footer usar `#7F997C` (4.66:1). (WCAG 1.4.3)
- **A15. Controles sin nombre/estado** — dropdown "Productos" y menú mobile sin `aria-expanded`/`aria-controls`, el dropdown no se cierra con Esc ni navega con teclado; FAQ sin `aria-expanded`; botones `−`/`+` del carrito sin `aria-label`; "✕ Eliminar" sin nombre del producto; inputs de precio mín/máx y `<select>` de orden sin `<label>`; labels del admin y login sin `htmlFor`; columnas ordenables del admin son `<th onClick>` (no accesibles por teclado). (WCAG 1.3.1, 4.1.2)

### Mobile
- **A16. El botón flotante de WhatsApp tapa el checkout** — `Providers.tsx:30-31`, `WhatsAppButton.tsx`. Mismo `z-50` que el carrito y se renderiza después → en mobile (carrito a ancho completo) el círculo queda **encima de "Finalizar por WhatsApp" / "Vaciar carrito"**. También tapa el final de las cards. **Fix:** ocultarlo cuando el carrito está abierto y dejar `padding-bottom` de seguridad en el contenido; respetar `env(safe-area-inset-bottom)`.

---

## MEDIO (P2)

### Rendimiento
- **M1. Todo el catálogo se baja en el cliente en cada página** — `context/Cart.tsx:58`. Incluso la home y los legales esperan `/api/products` completo para el badge del carrito. **Fix:** las páginas reciben datos del server; el contexto del carrito sólo necesita los productos que están en el carrito (o el catálogo cacheado una vez).
- **M2. Footer, carrito y WhatsApp con `ssr: false`** — `Providers.tsx:12-14`. El footer (links internos, `#contacto`) no está en el HTML: peor SEO interno, el ancla `/#contacto` no funciona al cargar y hay salto de layout al montar. **Fix:** Footer como server component normal; dejar dinámico sólo el CartSidebar.
- **M3. Hero: dos imágenes `priority` y el título arranca invisible** — `app/page.tsx:53,62` precarga la versión desktop y la mobile (una de las dos siempre oculta) sin `sizes` (default 100vw). El `<h1>` tiene `fade-up` desde `opacity:0` con 0.2 s de delay → el LCP se retrasa ~0.9 s. **Fix:** una sola `<Image priority sizes="(min-width:768px) 50vw, 100vw">` con posicionamiento por CSS; el h1 sin animación de opacidad (o sólo `transform`).
- **M4. Imágenes pesadas fuera de `next/image`** — `feria-frente.png` (2.7 MB) y `nosotros-feria.jpg` (413 KB) como `background: url()`; `Logo.png` es 2000×2000 / 1 MB y se usa como favicon, ícono del manifest, logo del footer y OG de la home. `public/images` pesa 25 MB (`canarias-especial.png`, `pindare.png`, `termos.jpg`, etc.). **Fix:** pasar los fondos a `<Image fill>`; generar favicon/íconos 32/192/512 y un OG 1200×630; convertir PNG/JPG grandes a WebP/AVIF (o dejar que Blob/next-image lo haga).
- **M5. `content-visibility: auto` en todas las `<section>`** — `globals.css:52`. Con `contain-intrinsic-size: 600px` fijo, las anclas (`/#nosotros`, `/#faq`) aterrizan mal y la barra de scroll salta. **Fix:** quitarlo o limitarlo a secciones bajas y largas con alto estimado real.
- **M6. `will-change` permanente** — `globals.css:58-65` en todas las `.group img` y en `header`. Crea capas de GPU para cada imagen de producto (memoria en celulares gama baja). **Fix:** borrar; el hover con `transform` no lo necesita.
- **M7. CSS de react-toastify importado dos veces** — `globals.css:3` y `Providers.tsx:7`. **Fix:** dejar uno.
- **M8. Código y dependencias muertas** — `EmailModal.tsx` (+ `@emailjs/browser`, `lucide-react`), `lib/email.ts` (`sendOrderEmail` no se llama — se puede reusar para Pedidos), `hooks/useCart.ts` (duplica `useCart` del contexto), `components/Cart.css`, `@types/three`, `findProductWithMeta` duplicado en `ProductDetail.tsx`, FAQ duplicado en `Accordion.tsx` y `page.tsx`. **Fix:** borrar / unificar.
- **M9. Búsqueda** — `app/buscar/page.tsx`: sin fallback si Mongo falla (500), trae toda la colección para filtrar en JS, no ignora acentos ("yerba" ≠ "yérba"), linkea por `id` en vez de `href`, `q` vacío muestra `Resultados para ""`, no tiene input para refinar. **Fix:** query con regex escapada/`$text` + `collation` es/strength 1, fallback, input en la página.

### SEO
- **M10. JSON-LD de Product duplicado y distinto** — server (`page.tsx`) y client (`ProductDetail.tsx`) emiten dos `Product` con datos de fuentes distintas. **Fix:** uno solo, server, con `price` numérico, `sku`, `availability`, `image` absoluta, `priceValidUntil`.
- **M11. OG de la home usa `Logo.png` declarando 1200×630** — `app/page.tsx:23` (es 2000×2000). En WhatsApp/Instagram se ve recortado. **Fix:** usar `/og-image.jpg` (ya existe) o generar uno con `opengraph-image.tsx`.
- **M12. Schema `Store` apunta a `/mate.png` que no existe** — `app/page.tsx:234`. **Fix:** usar una imagen real.
- **M13. `/buscar` y `/favoritos` sin `noindex`** — `robots.txt` los bloquea pero eso no impide indexarlos si alguien los linkea. **Fix:** `robots: { index: false }` en su metadata.

### Diseño / UX
- **M14. Jerarquía de la home no vende primero** — orden actual: hero de pantalla completa → "Nuestra historia" + stats + 3 cards → destacados → categorías → FAQ. En celular hay que scrollear ~3 pantallas antes de ver un producto. **Fix:** hero más bajo en mobile (`min-h-[70svh]`), categorías + destacados antes de "Nosotros".
- **M15. Stats sin respaldo** — "500+ clientes", "4★ valoración promedio" (4★ resta más de lo que suma), "Respondemos al instante" en la barra vs "24hs" en stats, "Envíos gratis desde $100.000" en la barra vs "coordinamos el costo" en el FAQ. **Fix:** confirmar con vos qué es cierto y unificar (no cambio copy sin tu OK).
- **M16. Grilla de categoría a 1 columna en celular** — `CategoryPage.tsx:191` `grid-cols-1 sm:grid-cols-2`. Cards gigantes, mucho scroll para comparar. **Fix:** `grid-cols-2` desde mobile con card compacta.
- **M17. Inputs que hacen zoom en iOS** — buscador del header, precio mín/máx, inputs del admin usan `text-sm` (14 px) → Safari hace zoom al enfocar. **Fix:** `text-base` (16 px) en inputs en mobile.
- **M18. Targets táctiles chicos** — íconos del header 16 px (favoritos, buscar, admin), `−`/`+` del carrito 28 px, "✕" de eliminar ~14 px, puntos de la barra 6 px. **Fix:** área mínima 44×44 (padding, no ícono más grande).

---

## BAJO (P3)

- **B1. Barra de anuncios rota sola sin pausa** — `AnnouncementBar.tsx`. Cambia cada 3.8 s para siempre (WCAG 2.2.2) y no respeta reduced-motion. **Fix:** pausar en hover/foco y con `prefers-reduced-motion`.
- **B2. Sin `prefers-reduced-motion` en todo el sitio** — `animate-bounce` infinito en el hero (marcado por el detector), `fade-up` en cada card, zoom 105% en hovers. Se resuelve en Fase 3.
- **B3. WhatsAppButton anima `padding`, `border-radius` y `max-width`** — propiedades de layout. Fase 3 (transform/opacity).
- **B4. Link al admin visible en el header público** — `Header.tsx:147`. Ícono de llave al 20% de opacidad. No es una falla de seguridad (hay auth) pero expone la ruta y confunde. **Fix:** quitarlo; entrar por `/admin` directo.
- **B5. `manifest.json`** — `theme_color: #692904` (marrón, fuera de marca); declara `Logo.png` como 192 y 512 (es 2000) con `purpose: "any maskable"` sin zona segura. **Fix:** íconos reales y `theme_color: #3C503A`.
- **B6. `public/robots.txt` duplica `app/robots.ts`** — dos fuentes con reglas distintas. **Fix:** borrar el de `public/`.
- **B7. Headings salteados** — cards usan `<h5>` bajo un `<h1>`/`<h2>`; carrito usa `<h3>` sin contexto. **Fix:** `<h2>`/`<h3>` según jerarquía.
- **B8. ESLint no está configurado** — `npm run lint` abre el asistente interactivo (no hay `.eslintrc`). **Fix:** agregar `.eslintrc.json` con `next/core-web-vitals` (necesario para validar cada fase).

---

## Patrones sistémicos

- **Colores hardcodeados:** 344 valores `[#xxxxxx]` en clases; los tokens `brand` existen pero casi no se usan. Para el admin nuevo conviene definir tokens (`brand`, `cream`, `ink`, `muted`) y usarlos desde el principio; migrar la tienda gradual.
- **Todo es client component:** `Providers` envuelve el sitio entero; categoría, producto y favoritos dependen del fetch del contexto. Es la causa raíz de C6, A11, M1 y de buena parte del SEO.
- **Dos fuentes de verdad de datos:** JSON estático (`src/data`) para SEO/sitemap/OG y Mongo para la UI (C1, A9, A10).
- **Accesibilidad de overlays:** carrito, menú, búsqueda, dropdown y modales repiten el mismo problema (ocultos visualmente, no semánticamente).

## Lo que está bien
- Auth con HMAC + cookie `httpOnly`/`secure`/`sameSite=lax` y expiración — base correcta, sólo le falta lo de C2/A1.
- Headers de seguridad (HSTS, nosniff, X-Frame-Options, Referrer-Policy) ya configurados.
- Bundle JS chico: 87 KB compartido, 101–116 KB por ruta pública. El problema de rendimiento son datos e imágenes, no JS.
- Metadata por página, canonical, breadcrumbs JSON-LD, FAQPage schema y OG dinámico por producto ya existen; hay que alimentarlos con datos reales.
- `next/image` con `sizes` correctos en cards y categorías.
- La paleta (verde profundo + crema + serif editorial) tiene identidad y encaja con el producto artesanal.

## Build actual (línea base para comparar en Fase 2)

```
Route (app)                     Size     First Load JS
○ /                             1.98 kB  101 kB
○ /admin                        5.75 kB  107 kB
○ /admin/login                  1.74 kB  98.3 kB
○ /api/products   ← estático (C1)
ƒ /buscar                       185 B    99.3 kB
ƒ /categoria/[cat]              3.91 kB  114 kB
○ /favoritos                    3.42 kB  112 kB
ƒ /producto/[id]                5.09 kB  116 kB
First Load JS shared            87.2 kB
Middleware                      27.1 kB
```

## Plan por fase

| Fase | Hallazgos que cubre |
|---|---|
| 1 — Admin | C5, A2, A3, A6 (migración de price, porque los precios masivos la necesitan), A10 (`featured`), A15/A12 en el admin, B8 (ESLint primero) |
| 2 — Rendimiento y fixes | C1, C2, C3, C4, C6, C7, A1, A4, A5, A7, A9, A11, M1–M13, B5, B6 |
| 3 — Pulido y motion | A8 (favoritos), A12–A16, M14, M16–M18, B1–B4, B7 |

Comandos Impeccable sugeridos en orden: `/impeccable harden` (C2, C4, C5, A2, A3) → `/impeccable optimize` (C1, C6, M1–M6) → `/impeccable adapt` (A16, M16–M18) → `/impeccable typeset` (C3) → `/impeccable clarify` (M15) → `/impeccable animate` (B1–B3) → `/impeccable polish`.

## Decisiones que necesito de vos
1. **Storage de imágenes:** Vercel Blob (recomendado, menos setup) o Cloudinary.
2. **Rate-limit del login:** ¿OK sumar Upstash Redis (plan gratis) o preferís otra opción?
3. **AdSense:** ¿cuál es el ID correcto, `...2963155` o `...2963115`?
4. **Copy de confianza (M15):** qué datos son reales (clientes, valoración, envío gratis desde $100.000).
