'use client';

import { useRef, useState, type DragEvent } from 'react';
import { CircleCheck, FileUp, TriangleAlert } from 'lucide-react';
import { api, notify } from '../../../_lib/api';
import { Button, cn } from '../../../_components/ui';

type Preview = { create: number; update: number; errors: { line: number; error: string }[]; applied: boolean };

export default function CsvImport() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<'preview' | 'apply' | null>(null);
  const [dragging, setDragging] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      notify.error(new Error('El archivo tiene que ser .csv'));
      return;
    }
    const text = await file.text();
    setFileName(file.name);
    setCsv(text);
    setPreview(null);
    setBusy('preview');
    try {
      setPreview(await api<Preview>('/api/admin/products/import', { method: 'POST', body: { csv: text, apply: false } }));
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(null);
    }
  }

  async function apply() {
    if (!csv) return;
    setBusy('apply');
    try {
      const r = await api<Preview>('/api/admin/products/import', { method: 'POST', body: { csv, apply: true } });
      notify.ok(`Importación lista: ${r.create} creados, ${r.update} actualizados`);
      reset();
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(null);
    }
  }

  function reset() {
    setCsv(null);
    setFileName(null);
    setPreview(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files[0]);
  }

  const hasErrors = !!preview?.errors.length;

  return (
    <div className="space-y-3 border-t border-line pt-5">
      <div>
        <h3 className="text-sm font-medium text-ink">Importar</h3>
        <p className="mt-0.5 text-[13px] text-muted">
          Columnas: id, name, price, stock, category, subcategory, description, image, hidden, featured.
          Actualiza por id y crea los nuevos; no borra productos ni reseñas.
        </p>
      </div>

      <label
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-6 text-center transition-colors duration-150',
          'focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2',
          dragging ? 'border-brand bg-brand-wash' : 'border-line bg-cream hover:border-brand',
        )}
      >
        <FileUp className="w-6 h-6 text-brand" aria-hidden />
        <span className="text-sm font-medium text-ink">{fileName ?? 'Elegí un archivo .csv o soltalo acá'}</span>
        <span className="text-[13px] text-muted">Primero te mostramos qué va a cambiar.</span>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(e) => pick(e.target.files?.[0])}
          disabled={!!busy}
        />
      </label>

      <div aria-live="polite">
        {busy === 'preview' && <p className="text-sm text-muted">Revisando el archivo…</p>}
        {preview && (
          <div className="space-y-3 rounded-lg border border-line p-3">
            <p className="flex items-center gap-2 text-sm text-ink">
              {hasErrors
                ? <TriangleAlert className="w-4 h-4 text-danger" aria-hidden />
                : <CircleCheck className="w-4 h-4 text-success" aria-hidden />}
              Se crean <strong>{preview.create}</strong> y se actualizan <strong>{preview.update}</strong> productos.
            </p>
            {hasErrors && (
              <div>
                <p className="text-sm font-medium text-danger">
                  {preview.errors.length === 1 ? 'Hay 1 error' : `Hay ${preview.errors.length} errores`}. Corregilos en el archivo y volvé a subirlo.
                </p>
                <ul className="mt-1 max-h-48 space-y-0.5 overflow-y-auto text-[13px]">
                  {preview.errors.map((er) => (
                    <li key={`${er.line}-${er.error}`}>
                      <span className="font-medium text-ink">Línea {er.line}:</span> <span className="text-muted">{er.error}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={apply} loading={busy === 'apply'} disabled={hasErrors || !!busy}>
                Importar
              </Button>
              <Button variant="ghost" onClick={reset} disabled={!!busy}>Descartar</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
