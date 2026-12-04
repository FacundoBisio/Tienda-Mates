'use client';

// Pasa las fotos viejas (las de /images, anteriores al procesado automático) por el mismo proceso que las nuevas:
// fondo, encuadre, logo y .webp. Las ya procesadas se pueden regenerar desde su original con otras opciones.
// Cada foto se guarda apenas sale; las viejas se pueden deshacer una por una.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Undo2 } from 'lucide-react';
import type { FlatProduct } from '@/lib/productsDb';
import { api, notify } from '../../../_lib/api';
import { Button, EmptyState, PageHeader, Panel, Skeleton } from '../../../_components/ui';
import { PhotoOptions, STEP_LABEL, regenerateFrom, usePhotoOpts } from '../_components/ImageDrop';
import { Thumb } from '../_components/Thumb';

type Result = { before: string; after?: string; status: 'pendiente' | 'listo' | 'error' | 'deshecho'; error?: string };

const isOld = (p: FlatProduct) => !!p.image && !p.image.includes('.blob.vercel-storage.com/');
// Origen para procesar: el original guardado o, si es una foto vieja, la foto misma
const sourceOf = (p: FlatProduct) => p.imageSource || (isOld(p) ? p.image : '');

export default function FotosPage() {
  const [products, setProducts] = useState<FlatProduct[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<Record<string, Result>>({});
  const [status, setStatus] = useState('');
  const [opts, setOpts] = usePhotoOpts();
  const stopRef = useRef(false);
  const running = !!status;

  useEffect(() => {
    api<{ products: FlatProduct[] }>('/api/admin/products')
      .then(({ products }) => {
        setProducts(products.filter((p) => sourceOf(p)));
        setSelected(new Set(products.filter((p) => isOld(p) && !p.imageSource).map((p) => p.id))); // las ya procesadas se eligen a mano
      })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  // No cerrar la pestaña a mitad de camino
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);

  const queue = (products ?? []).filter((p) => selected.has(p.id));

  async function run() {
    stopRef.current = false;
    for (const [i, p] of queue.entries()) {
      if (stopRef.current) break;
      const label = `${i + 1} de ${queue.length}: ${p.name}`;
      try {
        setStatus(`${label} — bajando la foto…`);
        const source = sourceOf(p);
        const path = await regenerateFrom(source, opts, { topKey: p._topKey, subKey: p._subKey, productName: p.name }, (s) => setStatus(`${label} — ${STEP_LABEL[s]}`));
        // La foto vieja queda guardada como original: se puede regenerar o deshacer
        await api(`/api/admin/products/${encodeURIComponent(p.id)}`, { method: 'PATCH', body: { image: path, imageSource: source } });
        setResults((r) => ({ ...r, [p.id]: { before: r[p.id]?.before ?? p.image, after: path, status: 'listo' } }));
        setProducts((ps) => ps && ps.map((x) => (x.id === p.id ? { ...x, image: path, imageSource: source } : x)));
        setSelected((s) => { const n = new Set(s); n.delete(p.id); return n; });
      } catch (e) {
        setResults((r) => ({ ...r, [p.id]: { before: p.image, status: 'error', error: e instanceof Error ? e.message : 'Falló' } }));
      }
    }
    setStatus('');
    notify.ok(stopRef.current ? 'Proceso detenido' : 'Fotos procesadas');
  }

  async function undo(p: FlatProduct) {
    const r = results[p.id];
    if (!r?.after) return;
    try {
      // La foto nueva queda sin uso y el server la borra de Blob
      const wasOld = !r.before.includes('.blob.vercel-storage.com/');
      await api(`/api/admin/products/${encodeURIComponent(p.id)}`, { method: 'PATCH', body: { image: r.before, ...(wasOld && { imageSource: null }) } });
      setResults((x) => ({ ...x, [p.id]: { before: r.before, status: 'deshecho' } }));
      setProducts((ps) => ps && ps.map((x) => (x.id === p.id ? { ...x, image: r.before, imageSource: wasOld ? undefined : x.imageSource } : x)));
    } catch (e) {
      notify.error(e);
    }
  }

  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const done = Object.values(results).filter((r) => r.status === 'listo').length;

  return (
    <div>
      <Link href="/admin/productos" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-brand-dark hover:underline underline-offset-2">
        <ArrowLeft className="w-4 h-4" aria-hidden /> Productos
      </Link>
      <PageHeader
        title="Unificar fotos"
        description="Pasá las fotos viejas por el mismo proceso que las nuevas, o regenerá las ya procesadas con otro fondo: siempre se parte de la foto original. Cada una se guarda al terminar."
      />

      <div className="space-y-4">
        <PhotoOptions value={opts} onChange={setOpts} />

        <Panel>
          <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
            {running ? (
              <>
                <p className="min-w-0 flex-1 text-sm text-ink" aria-live="polite">{status}</p>
                <Button onClick={() => { stopRef.current = true; }}>Detener después de esta</Button>
              </>
            ) : (
              <>
                <p className="min-w-0 flex-1 text-sm text-muted">
                  {products ? `${products.filter((p) => !p.imageSource).length} sin procesar · ${products.filter((p) => p.imageSource).length} para regenerar · ${selected.size} elegido(s)${done ? ` · ${done} listo(s)` : ''}` : 'Cargando…'}
                </p>
                {products && products.length > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => setSelected(selected.size === products.length ? new Set() : new Set(products.map((p) => p.id)))}>
                    {selected.size === products.length ? 'Ninguno' : 'Todos'}
                  </Button>
                )}
                <Button variant="primary" disabled={!queue.length || opts.bg === 'original'} onClick={run}>
                  Procesar {queue.length || ''}
                </Button>
              </>
            )}
          </div>
          {opts.bg === 'original' && !running && (
            <p className="border-b border-line px-4 py-2.5 text-[13px] text-muted">Elegí un fondo (por ejemplo Verde marca) para unificarlas.</p>
          )}

          {loadError ? (
            <EmptyState title="No se pudieron cargar los productos" body={loadError} />
          ) : !products ? (
            <div className="space-y-2 p-4" aria-busy><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>
          ) : products.length === 0 ? (
            <EmptyState title="No hay fotos para procesar" body="Las fotos subidas antes de que se guardaran los originales no se pueden regenerar: volvé a subirlas desde el editor." />
          ) : (
            <ul className="divide-y divide-line">
              {products.map((p) => {
                const r = results[p.id];
                return (
                  <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-[#3C503A]"
                      checked={selected.has(p.id)}
                      disabled={running}
                      onChange={() => toggle(p.id)}
                      aria-label={`Elegir ${p.name}`}
                    />
                    {r?.status === 'listo' ? (
                      <>
                        <Thumb src={r.before} size={56} />
                        <span aria-hidden className="text-muted">→</span>
                        <Thumb src={r.after} size={56} />
                      </>
                    ) : (
                      <Thumb src={p.image} size={56} />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{p.name}</p>
                      {r?.status === 'error' && <p className="text-[13px] text-danger">{r.error}</p>}
                      {r?.status === 'listo' && <p className="text-[13px] text-success">Guardada · elegila de nuevo para regenerar con otro fondo</p>}
                      {!r && p.imageSource && <p className="text-[13px] text-muted">Ya procesada · se puede regenerar</p>}
                      {r?.status === 'deshecho' && <p className="text-[13px] text-muted">Volvió a la foto anterior</p>}
                    </div>
                    {/* Sólo las viejas: una foto procesada que se reemplaza se borra de Blob */}
                    {r?.status === 'listo' && !r.before.includes('.blob.vercel-storage.com/') && (
                      <Button size="sm" variant="ghost" disabled={running} onClick={() => undo(p)}>
                        <Undo2 className="w-4 h-4" aria-hidden /> Deshacer
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
