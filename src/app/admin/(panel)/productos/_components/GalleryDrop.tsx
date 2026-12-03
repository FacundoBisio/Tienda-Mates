'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, X } from 'lucide-react';
import { notify } from '@/app/admin/_lib/api';
import { cn } from '@/app/admin/_components/ui';
import { MAX_GALLERY } from '@/lib/pure';
import { STEP_LABEL, TYPES, checkFile, processAndUpload, type PhotoOpts, type UploadMeta } from './ImageDrop';
import { imageSrc } from './Thumb';

/** Fotos extra del producto: varias a la vez, ordenar, quitar o pasar a portada. */
export function GalleryDrop({
  value, onChange, onMakeCover, onBusyChange, opts, meta,
}: {
  value: string[];
  onChange: (paths: string[]) => void;
  onMakeCover: (path: string) => void;
  onBusyChange: (busy: boolean) => void;
  opts: PhotoOpts;
  meta: UploadMeta;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const [dragging, setDragging] = useState(false);
  const room = MAX_GALLERY - value.length;

  async function add(files: File[]) {
    if (!files.length) return;
    if (files.length > room) notify.error(new Error(`Sólo entran ${room} foto(s) más (máximo ${MAX_GALLERY}).`));
    const batch = files.slice(0, room);
    const added: string[] = [];
    onBusyChange(true);
    try {
      // En secuencia: quitar fondo usa mucha memoria y así se ve el avance
      for (const [i, f] of batch.entries()) {
        const bad = checkFile(f);
        if (bad) { notify.error(new Error(`${f.name}: ${bad}`)); continue; }
        try {
          const path = await processAndUpload(f, opts, meta, (s) => setStatus(`Foto ${i + 1} de ${batch.length}: ${STEP_LABEL[s]}`));
          added.push(path);
          onChange([...value, ...added]);
        } catch (e) {
          notify.error(e);
        }
      }
    } finally {
      setStatus('');
      onBusyChange(false);
    }
  }

  function move(i: number, d: -1 | 1) {
    const next = [...value];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  }

  const busy = !!status;

  return (
    <div>
      <p className="block text-[13px] font-medium text-ink mb-1.5">
        Fotos extra <span className="font-normal text-muted">({value.length}/{MAX_GALLERY})</span>
      </p>
      <input
        ref={fileRef}
        type="file"
        multiple
        accept={TYPES.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => { add(Array.from(e.target.files ?? [])); e.target.value = ''; }}
      />
      <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {value.map((src, i) => (
          <li key={src} className="group relative aspect-square overflow-hidden rounded-lg border border-line bg-cream-100">
            <Image src={imageSrc(src)} alt={`Foto extra ${i + 1}`} fill sizes="120px" className="object-cover" unoptimized={!imageSrc(src).startsWith('/')} />
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-white/90 p-0.5">
              <button type="button" className="p-1.5 disabled:opacity-30" aria-label="Mover a la izquierda" disabled={i === 0 || busy} onClick={() => move(i, -1)}>
                <ArrowLeft className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" className="p-1.5 disabled:opacity-30" aria-label="Usar como portada" title="Usar como portada" disabled={busy} onClick={() => onMakeCover(src)}>
                <Star className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" className="p-1.5 text-danger disabled:opacity-30" aria-label="Quitar foto" disabled={busy} onClick={() => onChange(value.filter((_, j) => j !== i))}>
                <X className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" className="p-1.5 disabled:opacity-30" aria-label="Mover a la derecha" disabled={i === value.length - 1 || busy} onClick={() => move(i, 1)}>
                <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </li>
        ))}
        {room > 0 && (
          <li>
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); if (!busy) add(Array.from(e.dataTransfer.files)); }}
              className={cn(
                'flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-center text-[12px] text-muted transition-colors duration-150',
                dragging ? 'border-brand bg-brand-wash' : 'border-line bg-cream hover:border-brand',
              )}
            >
              {busy
                ? <Loader2 className="h-5 w-5 animate-spin text-brand-dark motion-reduce:animate-none" aria-hidden />
                : <ImagePlus className="h-5 w-5 text-brand" aria-hidden />}
              {busy ? 'Procesando…' : 'Agregar fotos'}
            </button>
          </li>
        )}
      </ul>
      <p className="mt-1.5 text-[13px] text-muted" aria-live="polite">{status || 'Podés arrastrar varias juntas.'}</p>
    </div>
  );
}
