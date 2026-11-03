import Image from 'next/image';
import { ImageOff } from 'lucide-react';
import { cn } from '@/app/admin/_components/ui';

/** Normaliza rutas guardadas (a veces con "\" o prefijos de disco) para que next/image no rompa. */
export function imageSrc(path?: string): string {
  const p = (path ?? '').trim().replace(/\\/g, '/');
  if (!p) return '';
  if (/^(https?:|blob:|data:)/.test(p)) return p;
  const i = p.indexOf('/images/');
  if (i !== -1) return p.slice(i);
  return p.startsWith('/') ? p : `/${p}`;
}

export function Thumb({ src, size = 40, className }: { src?: string; size?: number; className?: string }) {
  const s = imageSrc(src);
  return (
    <div
      className={cn('relative shrink-0 overflow-hidden rounded-md border border-line bg-cream-100 flex items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      {s ? (
        <Image src={s} alt="" fill sizes={`${size}px`} className="object-cover" unoptimized={!s.startsWith('/')} />
      ) : (
        <ImageOff className="w-4 h-4 text-muted" aria-hidden />
      )}
    </div>
  );
}
