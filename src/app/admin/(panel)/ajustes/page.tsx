'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Download, LogOut } from 'lucide-react';
import type { StoreSettings } from '@/types';
import { api, notify } from '../../_lib/api';
import { Button, Input, PageHeader, Panel, Skeleton } from '../../_components/ui';
import CsvImport from './_components/CsvImport';

export default function AjustesPage() {
  return (
    <>
      <PageHeader title="Ajustes" />
      <div className="space-y-6 max-w-3xl">
        <StockThreshold />
        <DiscountStock />
        <Panel title="Catálogo en CSV">
          <div className="space-y-5 p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">Descargá todos los productos para editarlos en una planilla.</p>
              <a
                href="/api/admin/products/export"
                className="inline-flex items-center gap-2 h-11 px-4 rounded-lg border border-line bg-white text-sm font-medium text-ink hover:border-brand hover:bg-cream transition-colors duration-150"
              >
                <Download className="w-4 h-4" aria-hidden /> Exportar CSV
              </a>
            </div>
            <CsvImport />
          </div>
        </Panel>
        <Panel title="Migración de precios">
          <div className="space-y-2 p-4 text-sm text-muted md:p-5">
            <p>Si hay precios guardados como texto en la base, corré una vez desde la terminal del proyecto:</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li><code className="rounded bg-cream-100 px-1.5 py-0.5 text-[13px] text-ink">node scripts/migrate-price.mjs</code> para ver qué cambiaría.</li>
              <li><code className="rounded bg-cream-100 px-1.5 py-0.5 text-[13px] text-ink">node scripts/migrate-price.mjs --apply</code> para guardarlo.</li>
            </ol>
          </div>
        </Panel>
        <Session />
      </div>
    </>
  );
}

// Default de la casilla "Descontar stock" al confirmar/entregar pedidos (se puede cambiar en cada pedido).
function DiscountStock() {
  const [value, setValue] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ settings: StoreSettings }>('/api/admin/settings').then((d) => setValue(d.settings.discountStock)).catch(notify.error);
  }, []);

  async function toggle(next: boolean) {
    setValue(next);
    setSaving(true);
    try {
      await api('/api/admin/settings', { method: 'PUT', body: { discountStock: next } });
      notify.ok(next ? 'Los pedidos van a descontar stock' : 'Los pedidos no van a descontar stock');
    } catch (err) {
      setValue(!next);
      notify.error(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel title="Pedidos y stock">
      <div className="p-4 md:p-5">
        {value === null ? (
          <Skeleton className="h-12 w-full" />
        ) : (
          <label className="flex items-start gap-3 text-sm text-ink">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-brand-dark"
              checked={value}
              disabled={saving}
              onChange={(e) => toggle(e.target.checked)}
            />
            <span>
              Descontar stock al confirmar o entregar pedidos
              <span className="mt-0.5 block text-[13px] text-muted">
                Es lo que viene tildado en cada pedido; igual lo podés cambiar pedido por pedido. Apagalo mientras el stock no esté al día.
              </span>
            </span>
          </label>
        )}
      </div>
    </Panel>
  );
}

function StockThreshold() {
  const [saved, setSaved] = useState<number | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setError(null);
    setSaved(null);
    api<{ settings: StoreSettings }>('/api/admin/settings')
      .then((d) => { setSaved(d.settings.lowStockThreshold); setValue(String(d.settings.lowStockThreshold)); })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const n = Number(value);
  const invalid = value.trim() === '' || !Number.isInteger(n) || n < 0 || n > 1000;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (invalid) return;
    setSaving(true);
    try {
      const d = await api<{ settings: StoreSettings }>('/api/admin/settings', { method: 'PUT', body: { lowStockThreshold: n } });
      setSaved(d.settings.lowStockThreshold);
      notify.ok('Umbral guardado');
    } catch (err) {
      notify.error(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel title="Stock bajo">
      <div className="p-4 md:p-5">
        {error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-danger">
            <span>No se pudo cargar el ajuste: {error}</span>
            <Button size="sm" onClick={load}>Reintentar</Button>
          </div>
        ) : saved === null ? (
          <div aria-busy className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <div className="flex gap-2"><Skeleton className="h-10 w-32" /><Skeleton className="h-10 w-32" /></div>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-wrap items-start gap-3">
            <Input
              label="Avisar cuando queden"
              type="number"
              inputMode="numeric"
              min={0}
              max={1000}
              step={1}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              error={value !== '' && invalid ? 'Poné un número entero entre 0 y 1000.' : undefined}
              hint="unidades o menos. Se usa en el resumen y en Productos."
              className="w-full sm:w-72"
            />
            <Button type="submit" variant="primary" loading={saving} disabled={invalid || n === saved} className="sm:mt-[26px]">
              Guardar cambios
            </Button>
          </form>
        )}
      </div>
    </Panel>
  );
}

function Session() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      await fetch('/api/admin/logout', { method: 'POST' });
      router.push('/admin/login');
    } catch {
      notify.error(new Error('No se pudo cerrar la sesión. Revisá la conexión y probá de nuevo.'));
      setBusy(false);
    }
  }

  return (
    <Panel title="Sesión">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-5">
        <p className="text-sm text-muted">Cerrá la sesión si usaste un dispositivo compartido.</p>
        <Button onClick={logout} loading={busy}>
          <LogOut className="w-4 h-4" aria-hidden /> Cerrar sesión
        </Button>
      </div>
    </Panel>
  );
}
