'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ImagePlus, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { api, notify } from '@/app/admin/_lib/api';
import { Button, cn, Input } from '@/app/admin/_components/ui';
import { imageSrc } from './Thumb';

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX = 4 * 1024 * 1024;

/** Imagen del producto: arrastrar, elegir archivo o pegar URL/ruta. Sube al instante con preview local. */
export function ImageDrop({
  value, onChange, onBusyChange, topKey, subKey, productName, error,
}: {
  value: string;
  onChange: (path: string) => void;
  onBusyChange: (busy: boolean) => void;
  topKey: string;
  subKey?: string;
  productName: string;
  error?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState('');

  // Liberar el blob de la preview cuando se reemplaza o se desmonta.
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function upload(file: File) {
    setLocalError('');
    if (!TYPES.includes(file.type)) return setLocalError('Formato no soportado. Usá JPG, PNG, WebP o GIF.');
    if (file.size > MAX) return setLocalError(`La imagen pesa ${(file.size / 1024 / 1024).toFixed(1)} MB. El máximo es 4 MB.`);

    setPreview(URL.createObjectURL(file));
    setUploading(true);
    onBusyChange(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('topKey', topKey);
      if (subKey) fd.append('subKey', subKey);
      if (productName.trim()) fd.append('productName', productName.trim());
      const { path } = await api<{ path: string }>('/api/admin/upload', { method: 'POST', body: fd });
      onChange(path);
    } catch (e) {
      setPreview(null);
      setLocalError(e instanceof Error ? e.message : 'No se pudo subir la imagen.');
      notify.error(e);
    } finally {
      setUploading(false);
      onBusyChange(false);
    }
  }

  const shown = preview ?? imageSrc(value);
  const msg = localError || error;

  return (
    <div>
      <p className="block text-[13px] font-medium text-ink mb-1.5">Imagen</p>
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
            <p className="text-[13px] text-muted" aria-live="polite">{uploading ? 'Subiendo imagen…' : 'Imagen lista'}</p>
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
          <span className="text-[13px] text-muted">JPG, PNG, WebP o GIF, hasta 4 MB</span>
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
