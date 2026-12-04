'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ImagePlus, Loader2, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { api, notify } from '@/app/admin/_lib/api';
import { Button, cn, Input } from '@/app/admin/_components/ui';
import { processImage, sourceCopy, type ProcessOptions } from '@/app/admin/_lib/processImage';
import { imageSrc } from './Thumb';

export const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
// La foto se achica en el navegador antes de subir, así que se aceptan fotos grandes del celular
const MAX = 25 * 1024 * 1024;

export type PhotoOpts = Pick<ProcessOptions, 'bg' | 'logo'> & { fill: number; frame: 'auto' | 'original' };
export type UploadMeta = { topKey: string; subKey?: string; productName: string };
type Step = 'fondo' | 'optimizando' | 'subiendo';
export const STEP_LABEL: Record<Step, string> = {
  fondo: 'Quitando el fondo… (la primera vez tarda más)',
  optimizando: 'Optimizando…',
  subiendo: 'Subiendo imagen…',
};

export function checkFile(file: File): string | null {
  if (!TYPES.includes(file.type)) return 'Formato no soportado. Usá JPG, PNG o WebP (si es HEIC de iPhone, exportala como JPG).';
  if (file.size > MAX) return `La imagen pesa ${(file.size / 1024 / 1024).toFixed(1)} MB. El máximo es 25 MB.`;
  return null;
}

/** Procesa (fondo + logo + webp) y sube. Devuelve la ruta guardada. */
async function uploadFile(file: File, meta: UploadMeta, nameSuffix = ''): Promise<string> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('topKey', meta.topKey);
  if (meta.subKey) fd.append('subKey', meta.subKey);
  const name = meta.productName.trim();
  if (name) fd.append('productName', name + nameSuffix);
  const { path } = await api<{ path: string }>('/api/admin/upload', { method: 'POST', body: fd });
  return path;
}

export async function processAndUpload(file: File, opts: PhotoOpts, meta: UploadMeta, onStep: (s: Step) => void): Promise<string> {
  const out = await processImage(file, { ...opts, onStep });
  onStep('subiendo');
  return uploadFile(out, meta);
}

/** Sube la copia sin procesar (para regenerar después). Si falla, se sigue sin ella. */
export async function uploadSource(file: File, meta: UploadMeta): Promise<string | undefined> {
  try {
    return await uploadFile(await sourceCopy(file), meta, ' original');
  } catch (e) {
    console.warn('[fotos] no se pudo guardar el original', e);
    return undefined;
  }
}

/** Vuelve a procesar el original guardado con las opciones actuales (otro fondo, encuadre o logo). */
export async function regenerateFrom(source: string, opts: PhotoOpts, meta: UploadMeta, onStep: (s: Step) => void): Promise<string> {
  const res = await fetch(imageSrc(source));
  if (!res.ok) throw new Error(`No se pudo leer la foto original (${res.status})`);
  const blob = await res.blob();
  return processAndUpload(new File([blob], 'original.webp', { type: blob.type }), opts, meta, onStep);
}

const BG_OPTIONS = [
  { value: 'original', label: 'Original' },
  { value: '#4C674A', label: 'Verde marca' }, // mismo verde del fondo de las fotos en la tienda
  { value: '#ffffff', label: 'Blanco' },
  { value: '#f5efe6', label: 'Crema' },
];

/** Fondo y logo para las fotos nuevas. Se recuerda en el navegador. */
export function usePhotoOpts() {
  const [opts, setOpts] = useState<PhotoOpts>({ bg: 'original', logo: true, fill: 0.8, frame: 'original' });
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('admin-photo-opts') ?? 'null');
      if (saved && typeof saved.bg === 'string' && typeof saved.logo === 'boolean') setOpts({ fill: 0.8, ...saved, frame: saved.v === 2 ? saved.frame : 'original' }); // v2: el encuadre guardado antes era siempre "centrar"
    } catch { /* sin preferencias guardadas */ }
  }, []);
  const update = (o: PhotoOpts) => {
    setOpts(o);
    localStorage.setItem('admin-photo-opts', JSON.stringify({ ...o, v: 2 }));
  };
  return [opts, update] as const;
}

export function PhotoOptions({ value, onChange }: { value: PhotoOpts; onChange: (o: PhotoOpts) => void }) {
  const custom = !BG_OPTIONS.some((o) => o.value === value.bg);
  return (
    <fieldset className="rounded-lg border border-line bg-cream px-3 py-2.5">
      <legend className="px-1 text-[13px] font-medium text-ink">Fotos nuevas</legend>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] text-muted">Fondo:</span>
        {BG_OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value.bg === o.value}
            onClick={() => onChange({ ...value, bg: o.value })}
            className={cn(
              'flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 text-[13px]',
              value.bg === o.value ? 'border-brand bg-brand-wash text-ink' : 'border-line bg-white text-muted hover:border-brand',
            )}
          >
            {o.value !== 'original' && <span className="h-3.5 w-3.5 rounded-full border border-line" style={{ background: o.value }} aria-hidden />}
            {o.label}
          </button>
        ))}
        <label className={cn(
          'flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-[13px]',
          custom ? 'border-brand bg-brand-wash text-ink' : 'border-line bg-white text-muted hover:border-brand',
        )}>
          <input
            type="color"
            className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
            value={custom ? value.bg : '#d9e4d4'}
            onChange={(e) => onChange({ ...value, bg: e.target.value })}
          />
          Otro color
        </label>
      </div>
      {value.bg !== 'original' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-muted">Encuadre:</span>
          {([['auto', 'Centrar el producto'], ['original', 'Como la foto']] as const).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={value.frame === v}
              onClick={() => onChange({ ...value, frame: v })}
              className={cn(
                'min-h-9 rounded-md border px-2.5 text-[13px]',
                value.frame === v ? 'border-brand bg-brand-wash text-ink' : 'border-line bg-white text-muted hover:border-brand',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {value.bg !== 'original' && value.frame === 'auto' && (
        <label className="mt-2 flex min-h-9 items-center gap-3 text-[13px] text-ink">
          <span className="shrink-0">Tamaño del producto</span>
          <input
            type="range"
            min={60}
            max={95}
            step={5}
            value={Math.round(value.fill * 100)}
            onChange={(e) => onChange({ ...value, fill: Number(e.target.value) / 100 })}
            className="w-full accent-brand-dark"
            aria-valuetext={`${Math.round(value.fill * 100)}% del cuadro`}
          />
          <span className="w-10 shrink-0 text-right tabular-nums text-muted">{Math.round(value.fill * 100)}%</span>
        </label>
      )}
      <label className="mt-2 flex min-h-9 cursor-pointer items-center gap-2 text-[13px] text-ink">
        <input type="checkbox" className="h-4 w-4 accent-brand-dark" checked={value.logo} onChange={(e) => onChange({ ...value, logo: e.target.checked })} />
        Agregar el logo abajo a la derecha
      </label>
      <p className="mt-1 text-[12px] text-muted">Se achican, se encuadran y se pasan a WebP solas. Con fondo cambiado y “Centrar el producto”, se centra y se agranda solo; si una mano o un brazo entra desde el borde, se deja como está la foto. “Como la foto” nunca recentra: sólo cambia el fondo y pone el logo.</p>
    </fieldset>
  );
}

/** Imagen del producto: arrastrar, elegir archivo o pegar URL/ruta. Sube al instante con preview local. */
export function ImageDrop({
  value, source, onChange, onBusyChange, topKey, subKey, productName, error, opts,
}: {
  opts: PhotoOpts;
  value: string;
  source?: string; // original sin procesar de la portada actual (si hay, se puede regenerar)
  onChange: (path: string, source?: string) => void;
  onBusyChange: (busy: boolean) => void;
  topKey: string;
  subKey?: string;
  productName: string;
  error?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const uploading = step !== null;
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState('');

  // Liberar el blob de la preview cuando se reemplaza o se desmonta.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function upload(file: File) {
    setLocalError('');
    const bad = checkFile(file);
    if (bad) return setLocalError(bad);

    setPreview(URL.createObjectURL(file));
    setStep('optimizando');
    onBusyChange(true);
    try {
      const meta = { topKey, subKey, productName };
      const src = uploadSource(file, meta); // en paralelo con el procesado
      const path = await processAndUpload(file, opts, meta, setStep);
      setPreview(null);
      onChange(path, await src);
    } catch (e) {
      setPreview(null);
      setLocalError(e instanceof Error ? e.message : 'No se pudo subir la imagen.');
      notify.error(e);
    } finally {
      setStep(null);
      onBusyChange(false);
    }
  }

  async function regenerate() {
    if (!source) return;
    setLocalError('');
    setStep('optimizando');
    onBusyChange(true);
    try {
      onChange(await regenerateFrom(source, opts, { topKey, subKey, productName }, setStep), source);
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : 'No se pudo regenerar la foto.');
      notify.error(e);
    } finally {
      setStep(null);
      onBusyChange(false);
    }
  }

  const shown = preview ?? imageSrc(value);
  const msg = localError || error;

  return (
    <div>
      <p className="block text-[13px] font-medium text-ink mb-1.5">Foto de portada</p>
      <input
        ref={fileRef}
        type="file"
        accept={TYPES.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
          e.target.value = '';
        }}
      />

      {shown ? (
        <div className="flex items-start gap-4">
          <div className="relative w-28 h-28 shrink-0 overflow-hidden rounded-lg border border-line bg-cream-100">
            <Image src={shown} alt="Vista previa de la imagen" fill sizes="112px" className="object-cover" unoptimized={!shown.startsWith('/')} />
            {uploading && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/70">
                <Loader2 className="w-5 h-5 animate-spin text-brand-dark motion-reduce:animate-none" aria-hidden />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-[13px] text-muted" aria-live="polite">{step ? STEP_LABEL[step] : 'Imagen lista'}</p>
            {source && (
              <Button size="sm" onClick={regenerate} disabled={uploading} title="Vuelve a procesar la foto original con el fondo, encuadre y logo elegidos arriba">
                <Sparkles className="w-4 h-4" aria-hidden /> Regenerar con otro fondo
              </Button>
            )}
            <Button size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
              <RefreshCw className="w-4 h-4" aria-hidden /> Reemplazar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setPreview(null); onChange(''); }} disabled={uploading}>
              <Trash2 className="w-4 h-4" aria-hidden /> Quitar
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) upload(f);
          }}
          aria-describedby="image-drop-msg"
          className={cn(
            'flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center transition-colors duration-150',
            dragging ? 'border-brand bg-brand-wash' : 'border-line bg-cream hover:border-brand',
            msg && 'border-danger',
          )}
        >
          <ImagePlus className="w-6 h-6 text-brand" aria-hidden />
          <span className="text-sm font-medium text-ink">Arrastrá una imagen o tocá para elegirla</span>
          <span className="text-[13px] text-muted">JPG, PNG o WebP, hasta 25 MB</span>
        </button>
      )}

      <p id="image-drop-msg" className={cn('mt-1.5 text-[13px]', msg ? 'text-danger' : 'sr-only')} aria-live="polite">{msg}</p>

      <Input
        className="mt-3"
        label="O pegá una URL o ruta"
        placeholder="/images/mates/mi-mate.webp"
        value={value}
        onChange={(e) => { setPreview(null); onChange(e.target.value); }}
        disabled={uploading}
      />
    </div>
  );
}
