'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, Minus, Plus } from 'lucide-react';
import { cn } from '@/app/admin/_components/ui';

type Status = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Número editable en la fila: guarda con Enter o al salir si cambió, Esc revierte.
 * `onSave` debe lanzar si falla (el padre hace el rollback optimista).
 */
export function InlineNumber({
  value, onSave, label, kind,
}: {
  value: number;
  onSave: (n: number) => Promise<void>;
  label: string;
  kind: 'price' | 'stock';
}) {
  const [draft, setDraft] = useState(String(value));
  const [status, setStatus] = useState<Status>('idle');
  const [msg, setMsg] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const skipBlur = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Si el valor cambia desde afuera (rollback, acción masiva) y no se está editando, reflejarlo.
  useEffect(() => {
    if (document.activeElement !== inputRef.current) setDraft(String(value));
  }, [value]);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function commit(n: number) {
    if (n === value) return;
    if (!Number.isFinite(n) || n < 0 || (kind === 'stock' && !Number.isInteger(n))) {
      setDraft(String(value));
      setStatus('error');
      setMsg(kind === 'stock' ? 'El stock tiene que ser un número entero desde 0.' : 'El precio tiene que ser un número desde 0.');
      return;
    }
    clearTimeout(timer.current);
    setDraft(String(n));
    setStatus('saving');
    setMsg('Guardando…');
    try {
      await onSave(n);
      setStatus('saved');
      setMsg('Guardado');
      timer.current = setTimeout(() => setStatus('idle'), 1500);
    } catch {
      setDraft(String(value));
      setStatus('error');
      setMsg('No se pudo guardar');
    }
  }

  const step = 'shrink-0 inline-flex items-center justify-center rounded-lg border border-line bg-white text-ink hover:border-brand disabled:opacity-50 w-11 h-11 md:w-8 md:h-8 transition-colors duration-150';

  return (
    <div className="flex items-center gap-1">
      {kind === 'stock' && (
        <button type="button" className={step} aria-label={`Restar 1 a ${label}`} disabled={value <= 0} onClick={() => commit(value - 1)}>
          <Minus className="w-4 h-4" aria-hidden />
        </button>
      )}
      <div className="relative">
        {kind === 'price' && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted text-sm" aria-hidden>$</span>}
        <input
          ref={inputRef}
          type="number"
          inputMode={kind === 'price' ? 'decimal' : 'numeric'}
          min={0}
          step={kind === 'price' ? 'any' : 1}
          aria-label={label}
          aria-invalid={status === 'error' || undefined}
          value={draft}
          onChange={(e) => { setDraft(e.target.value); if (status === 'error') setStatus('idle'); }}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              skipBlur.current = true;
              setDraft(String(value));
              e.currentTarget.blur();
            }
          }}
          onBlur={(e) => {
            if (skipBlur.current) { skipBlur.current = false; return; }
            const raw = e.currentTarget.value.trim();
            if (raw === '') { setDraft(String(value)); return; }
            commit(Number(raw));
          }}
          className={cn(
            'h-11 md:h-9 rounded-lg border border-line bg-white text-base md:text-sm text-ink text-right tabular-nums',
            'hover:border-brand focus:border-brand focus:outline-none aria-[invalid=true]:border-danger transition-colors duration-150',
            '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
            kind === 'price' ? 'w-24 md:w-28 pl-6 pr-2.5' : 'w-14 px-2',
          )}
        />
      </div>
      {kind === 'stock' && (
        <button type="button" className={step} aria-label={`Sumar 1 a ${label}`} onClick={() => commit(value + 1)}>
          <Plus className="w-4 h-4" aria-hidden />
        </button>
      )}
      <span className="w-4 shrink-0" title={status === 'error' ? msg : undefined}>
        {status === 'saving' && <Loader2 className="w-4 h-4 animate-spin text-muted motion-reduce:animate-none" aria-hidden />}
        {status === 'saved' && <Check className="w-4 h-4 text-success" aria-hidden />}
        {status === 'error' && <AlertCircle className="w-4 h-4 text-danger" aria-hidden />}
      </span>
      <span className="sr-only" aria-live="polite">{status === 'idle' ? '' : `${label}: ${msg}`}</span>
    </div>
  );
}
