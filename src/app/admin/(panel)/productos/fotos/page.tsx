'use client';

// Pasa las fotos viejas (las de /images, anteriores al procesado automático) por el mismo proceso que las nuevas:
// fondo, recorte, logo y .webp. Cada foto se guarda apenas sale y se puede deshacer una por una.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Undo2 } from 'lucide-react';
import type { FlatProduct } from '@/lib/productsDb';
import { api, notify } from '../../../_lib/api';
import { Button, EmptyState, PageHeader, Panel, Skeleton } from '../../../_components/ui';
import { PhotoOptions, STEP_LABEL, processAndUpload, usePhotoOpts } from '../_components/ImageDrop';
import { Thumb, imageSrc } from '../_components/Thumb';

type Result = { before: string; after?: string; status: 'pendiente' | 'listo' | 'error' | 'deshecho'; error?: string };

const isOld = (p: FlatProduct) => !!p.image && !p.image.includes('.blob.vercel-storage.com/');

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
        const old = products.filter(isOld);
        setProducts(old);
        setSelected(new Set(old.map((p) => p.id)));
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

  const queue = (products ?? []).filter((p) => selected.has(p.id) && results[p.id]?.status !== 'listo');

  async function run() {
    stopRef.current = false;
    for (const [i, p] of queue.entries()) {
      if (stopRef.current) break;
      const label = `${i + 1} de ${queue.length}: ${p.name}`;
      try {
        setStatus(`${label} — bajando la foto…`);
        const res = await fetch(imageSrc(p.image));
        if (!res.ok) throw new Error(`No se pudo leer la foto (${res.status})`);
        const blob = await res.blob();
        const file = new File([blob], `${p.id}.${blob.type.split('/')[1] || 'jpg'}`, { type: blob.type });
        const path = await processAndUpload(file, opts, { topKey: p._topKey, subKey: p._subKey, productName: p.name }, (s) => setStatus(`${label} — ${STEP_LABEL[s]}`));
        await api(`/api/admin/products/${encodeURIComponent(p.id)}`, { method: 'PATCH', body: { image: path } });
        setResults((r) => ({ ...r, [p.id]: { before: p.image, after: path, status: 'listo' } }));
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
      await api(`/api/admin/products/${encodeURIComponent(p.id)}`, { method: 'PATCH', body: { image: r.before } });
      setResults((x) => ({ ...x, [p.id]: { before: r.before, status: 'deshecho' } }));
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
        description="Pasá las fotos viejas por el mismo proceso que las nuevas (fondo, recorte, logo y .webp) para que todo el catálogo se vea parejo. Cada una se guarda al terminar y se puede deshacer."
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
                  {products ? `${products.length} producto(s) con foto vieja · ${selected.size} elegido(s)${done ? ` · ${done} listo(s)` : ''}` : 'Cargando…'}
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
            <EmptyState title="No quedan fotos viejas" body="Todas las fotos ya pasaron por el proceso nuevo." />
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
                    <Thumb src={r?.status === 'deshecho' ? r.before : p.image} size={56} />
                    {r?.after && <span aria-hidden className="text-muted">→</span>}
                    {r?.after && <Thumb src={r.after} size={56} />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{p.name}</p>
                      {r?.status === 'error' && <p className="text-[13px] text-danger">{r.error}</p>}
                      {r?.status === 'listo' && <p className="text-[13px] text-success">Guardada</p>}
                      {r?.status === 'deshecho' && <p className="text-[13px] text-muted">Volvió a la foto anterior</p>}
                    </div>
                    {r?.status === 'listo' && (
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
