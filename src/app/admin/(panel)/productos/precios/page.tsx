'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, CheckCircle2, Minus, Plus, Tag, TrendingUp } from 'lucide-react';
import type { FlatProduct } from '@/lib/productsDb';
import { api, notify } from '../../../_lib/api';
import { CATEGORY_KEYS, CATEGORY_LABELS, MATES_SUBS, formatARS } from '../../../_lib/format';
import { Button, ConfirmDialog, EmptyState, Input, PageHeader, Panel, Select, Skeleton, cn } from '../../../_components/ui';
import { todayAR } from '@/lib/pure';

type Change = { id: string; name: string; before: number; after: number };
type ScopeType = 'category' | 'ids' | 'all';
type Mode = 'percent' | 'amount';
type Action = 'price' | 'offer' | 'clear';
const ROUNDS = [0, 10, 100, 500, 1000] as const;

const backLink = 'inline-flex items-center gap-1.5 text-sm font-medium text-brand-dark hover:underline underline-offset-2';

export default function PreciosPage() {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <Precios />
    </Suspense>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: React.ReactNode; aria?: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-ink">{label}</p>
      <div role="group" aria-label={label} className="inline-flex rounded-lg border border-line bg-cream-100 p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            aria-label={o.aria}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex h-10 min-w-11 items-center justify-center gap-1.5 rounded-md px-3 text-sm transition-colors duration-150',
              value === o.value ? 'bg-white font-medium text-ink shadow-[0_1px_2px_rgba(28,28,28,0.08)]' : 'text-muted hover:text-ink',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function pct(before: number, after: number) {
  return before > 0 ? ((after - before) / before) * 100 : 0;
}

function formatPct(n: number) {
  const s = n.toLocaleString('es-AR', { maximumFractionDigits: 1 });
  return n > 0 ? `+${s}%` : `${s}%`;
}

function Precios() {
  const params = useSearchParams();
  const idsParam = useMemo(() => (params?.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean), [params]);

  const [products, setProducts] = useState<FlatProduct[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [scope, setScope] = useState<ScopeType>(idsParam.length ? 'ids' : 'category');
  const [topKey, setTopKey] = useState('MATES');
  const [subKey, setSubKey] = useState('');
  const [action, setAction] = useState<Action>(params?.get('accion') === 'oferta' ? 'offer' : 'price');
  const [label, setLabel] = useState('Liquidación');
  const [endsAt, setEndsAt] = useState('');
  const [mode, setMode] = useState<Mode>('percent');
  const [sign, setSign] = useState<'up' | 'down'>('up');
  const [value, setValue] = useState('');
  const [round, setRound] = useState<(typeof ROUNDS)[number]>(100);

  const [changes, setChanges] = useState<Change[] | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState<number | null>(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    setLoadError('');
    setProducts(null);
    try {
      setProducts((await api<{ products: FlatProduct[] }>('/api/admin/products')).products);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'No se pudieron cargar los productos.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const subs = useMemo(() => {
    const fromData = (products ?? []).filter((p) => p._topKey === 'MATES' && p._subKey).map((p) => p._subKey as string);
    return Array.from(new Set([...MATES_SUBS, ...fromData]));
  }, [products]);

  const num = Number(value.replace(',', '.'));
  const validValue = action === 'clear' || (value.trim() !== '' && Number.isFinite(num) && num > 0 && (action === 'price' || num < 100));
  const signed = sign === 'up' ? num : -num;

  // Body serializado: sirve de dependencia estable para el preview con debounce.
  const bodyKey = useMemo(() => {
    if (!products || !validValue) return '';
    const scopeBody =
      scope === 'ids' ? { type: 'ids', ids: idsParam }
      : scope === 'all' ? { type: 'ids', ids: products.map((p) => p.id) } // no hay scope "todo": mandamos todos los ids
      : { type: 'category', topKey, ...(topKey === 'MATES' && subKey ? { subKey } : {}) };
    if (action === 'clear') return JSON.stringify({ scope: scopeBody, action });
    if (action === 'offer') return JSON.stringify({ scope: scopeBody, action, value: num, label: label.trim(), round, ...(endsAt && { endsAt }) });
    return JSON.stringify({ scope: scopeBody, mode, value: signed, round });
  }, [products, validValue, scope, idsParam, topKey, subKey, mode, signed, num, round, action, label, endsAt]);

  useEffect(() => {
    const my = ++seq.current;
    if (!bodyKey) {
      setChanges(null);
      setPreviewError('');
      setPreviewing(false);
      return;
    }
    setPreviewing(true);
    const t = setTimeout(async () => {
      try {
        const res = await api<{ changes: Change[] }>('/api/admin/products/bulk-price', {
          method: 'POST',
          body: { ...JSON.parse(bodyKey), apply: false },
        });
        if (my !== seq.current) return;
        setChanges(res.changes);
        setPreviewError('');
      } catch (e) {
        if (my !== seq.current) return;
        setChanges(null);
        setPreviewError(e instanceof Error ? e.message : 'No se pudo calcular la vista previa.');
      } finally {
        if (my === seq.current) setPreviewing(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [bodyKey]);

  const summary = useMemo(() => {
    if (!changes) return null;
    const before = changes.reduce((s, c) => s + c.before, 0);
    const after = changes.reduce((s, c) => s + c.after, 0);
    const withPrice = changes.filter((c) => c.before > 0);
    const avg = withPrice.length ? withPrice.reduce((s, c) => s + pct(c.before, c.after), 0) / withPrice.length : 0;
    const changed = changes.filter((c) => c.after !== c.before).length;
    return { before, after, avg, changed };
  }, [changes]);

  async function apply() {
    if (!bodyKey || !summary) return;
    setApplying(true);
    try {
      await api('/api/admin/products/bulk-price', { method: 'POST', body: { ...JSON.parse(bodyKey), apply: true } });
      notify.ok(action === 'offer' ? `Pusiste en oferta ${summary.changed} productos` : action === 'clear' ? `Sacaste la oferta de ${summary.changed} productos` : `Actualizaste el precio de ${summary.changed} productos`);
      setApplied(summary.changed);
      setConfirming(false);
      setValue(''); // evita aplicar dos veces el mismo ajuste sobre los precios ya cambiados
      load();
    } catch (e) {
      notify.error(e);
    } finally {
      setApplying(false);
    }
  }

  const header = (
    <>
      <Link href="/admin/productos" className={cn(backLink, 'mb-3')}>
        <ArrowLeft className="w-4 h-4" aria-hidden /> Productos
      </Link>
      <PageHeader
        title="Ajustar precios"
        description="Subí o bajá precios, o poné productos en oferta (con el precio anterior tachado). Primero ves cómo quedan y después confirmás."
      />
    </>
  );

  if (loadError) {
    return (
      <>
        {header}
        <Panel>
          <EmptyState title="No se pudieron cargar los productos" body={loadError} action={<Button variant="primary" onClick={load}>Reintentar</Button>} />
        </Panel>
      </>
    );
  }
  if (!products) return <>{header}<FormSkeleton /></>;

  const canApply = Boolean(summary && summary.changed > 0 && validValue && !previewing && !previewError);
  const scopeOptions: { value: ScopeType; label: string }[] = [
    { value: 'category', label: 'Categoría' },
    ...(idsParam.length ? [{ value: 'ids' as const, label: `Selección (${idsParam.length})` }] : []),
    { value: 'all', label: 'Todo el catálogo' },
  ];

  return (
    <>
      {header}

      {applied !== null && (
        <div role="status" className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-success-wash px-4 py-3 text-sm text-success">
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden />
          <span className="font-medium">Listo: se actualizaron {applied} precios.</span>
          <Link href="/admin/productos" className={cn(backLink, 'text-success')}>Volver a productos <ArrowRight className="w-4 h-4" aria-hidden /></Link>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[340px_1fr] lg:items-start">
        <Panel title="Qué cambiar" className="lg:sticky lg:top-6">
          <div className="space-y-5 p-4 md:p-5">
            <Segmented
              label="Acción"
              value={action}
              options={[
                { value: 'price', label: 'Cambiar precio' },
                { value: 'offer', label: <><Tag className="w-4 h-4" aria-hidden /> Oferta</> },
                { value: 'clear', label: 'Quitar oferta' },
              ]}
              onChange={(a) => { setAction(a); setApplied(null); }}
            />
            <div className="space-y-3">
              <Segmented label="Productos" value={scope} options={scopeOptions} onChange={setScope} />
              {scope === 'category' && (
                <div className="grid grid-cols-2 gap-3">
                  <Select label="Categoría" value={topKey} onChange={(e) => { setTopKey(e.target.value); setSubKey(''); }} className={topKey === 'MATES' ? '' : 'col-span-2'}>
                    {CATEGORY_KEYS.map((k) => <option key={k} value={k}>{CATEGORY_LABELS[k]}</option>)}
                  </Select>
                  {topKey === 'MATES' && (
                    <Select label="Subcategoría" value={subKey} onChange={(e) => setSubKey(e.target.value)}>
                      <option value="">Todas</option>
                      {subs.map((s) => <option key={s} value={s}>{s}</option>)}
                    </Select>
                  )}
                </div>
              )}
              {scope === 'ids' && (
                <p className="text-[13px] text-muted">
                  {idsParam.length} {idsParam.length === 1 ? 'producto elegido' : 'productos elegidos'} en la lista.{' '}
                  <Link href="/admin/productos" className="font-medium text-brand-dark underline underline-offset-2">Cambiar selección</Link>
                </p>
              )}
              {scope === 'all' && <p className="text-[13px] text-muted">Se ajustan los {products.length} productos, incluidos los ocultos.</p>}
            </div>

            {action === 'offer' && (
              <Input
                label="Motivo (se muestra en la tienda)"
                placeholder="Liquidación"
                maxLength={30}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                hint="Ej.: Liquidación, Hot Sale, Día del Padre. El precio de antes se muestra tachado."
              />
            )}
            {action === 'offer' && (
              <Input
                label="Termina el (opcional)"
                type="date"
                min={todayAR()}
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                hint="Ese día a la noche los productos vuelven solos al precio de antes. En la tienda se ve “Hasta el …”."
              />
            )}
            {action === 'clear' && (
              <p className="text-[13px] text-muted">Los productos en oferta vuelven a su precio anterior y se quita el cartel.</p>
            )}

            {action === 'price' && <div className="flex flex-wrap gap-4">
              <Segmented
                label="Tipo"
                value={mode}
                options={[{ value: 'percent', label: 'Porcentaje' }, { value: 'amount', label: 'Monto fijo' }]}
                onChange={setMode}
              />
              <Segmented
                label="Dirección"
                value={sign}
                options={[
                  { value: 'up', label: <><Plus className="w-4 h-4" aria-hidden /> Aumento</> },
                  { value: 'down', label: <><Minus className="w-4 h-4" aria-hidden /> Rebaja</> },
                ]}
                onChange={setSign}
              />
            </div>}

            {action !== 'clear' && <div className="grid grid-cols-2 gap-3">
              <Input
                label={action === 'offer' ? 'Descuento (%)' : mode === 'percent' ? 'Porcentaje (%)' : 'Monto ($)'}
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                placeholder={action === 'offer' ? '30' : mode === 'percent' ? '10' : '1000'}
                value={value}
                onChange={(e) => { setValue(e.target.value.replace('-', '')); setApplied(null); }}
                error={value.trim() !== '' && !validValue ? (action === 'offer' ? 'Poné un descuento entre 1 y 99.' : 'Poné un número mayor a 0.') : undefined}
              />
              <Select label="Redondeo" value={round} onChange={(e) => setRound(Number(e.target.value) as (typeof ROUNDS)[number])}>
                {ROUNDS.map((r) => <option key={r} value={r}>{r === 0 ? 'Sin redondeo' : `A ${formatARS(r)}`}</option>)}
              </Select>
            </div>}
          </div>
        </Panel>

        <Panel title="Vista previa">
          <Preview
            changes={changes}
            summary={summary}
            loading={previewing}
            error={previewError}
            hasValue={validValue}
          />
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line px-4 py-3 md:px-5">
            <Button variant="primary" disabled={!canApply} onClick={() => setConfirming(true)} className="w-full sm:w-auto">
              <TrendingUp className="w-4 h-4" aria-hidden />
              {summary && summary.changed > 0 ? `Aplicar a ${summary.changed} ${summary.changed === 1 ? 'producto' : 'productos'}` : 'Aplicar cambios'}
            </Button>
          </div>
        </Panel>
      </div>

      <ConfirmDialog
        open={confirming}
        title={action === 'offer' ? '¿Poner en oferta?' : action === 'clear' ? '¿Quitar la oferta?' : sign === 'up' ? '¿Aplicar el aumento?' : '¿Aplicar la rebaja?'}
        body={summary && (
          <>
            Vas a cambiar el precio de <strong className="text-ink">{summary.changed} productos</strong>.
            La suma de precios pasa de {formatARS(summary.before)} a {formatARS(summary.after)} ({formatPct(summary.avg)} en promedio).
            Podés volver a ajustarlos después, pero no hay un deshacer automático.
          </>
        )}
        confirmLabel={action === 'offer' ? 'Poner en oferta' : action === 'clear' ? 'Quitar oferta' : sign === 'up' ? 'Aplicar aumento' : 'Aplicar rebaja'}
        loading={applying}
        onConfirm={apply}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}

function Preview({ changes, summary, loading, error, hasValue }: {
  changes: Change[] | null;
  summary: { before: number; after: number; avg: number; changed: number } | null;
  loading: boolean;
  error: string;
  hasValue: boolean;
}) {
  if (!hasValue) {
    return <EmptyState icon={<TrendingUp className="w-8 h-8" />} title="Elegí cuánto ajustar" body="Poné un porcentaje o un monto y acá vas a ver cómo queda cada precio antes de aplicarlo." />;
  }
  if (error) {
    return <div role="alert" className="m-4 rounded-lg bg-danger-wash px-4 py-3 text-sm text-danger md:m-5">{error}</div>;
  }
  if (!changes || !summary) {
    return (
      <div className="space-y-3 p-4 md:p-5" aria-busy>
        <Skeleton className="h-14 w-full" />
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-8 w-full" />)}
      </div>
    );
  }
  if (changes.length === 0) {
    return <EmptyState title="No hay productos en este alcance" body="Elegí otra categoría o volvé a la lista para seleccionar productos." />;
  }

  return (
    <div className={cn('transition-opacity duration-150', loading && 'opacity-60')} aria-busy={loading}>
      <dl className="grid grid-cols-3 gap-3 border-b border-line px-4 py-4 md:px-5" aria-live="polite">
        <div>
          <dt className="text-[13px] text-muted">Productos que cambian</dt>
          <dd className="mt-0.5 text-lg font-semibold text-ink">{summary.changed}<span className="text-sm font-normal text-muted"> de {changes.length}</span></dd>
        </div>
        <div>
          <dt className="text-[13px] text-muted">Suma de precios</dt>
          <dd className="mt-0.5 text-sm font-medium text-ink">{formatARS(summary.before)} → {formatARS(summary.after)}</dd>
        </div>
        <div>
          <dt className="text-[13px] text-muted">Variación promedio</dt>
          <dd className="mt-0.5 text-lg font-semibold text-ink">{formatPct(summary.avg)}</dd>
        </div>
      </dl>

      {/* Desktop */}
      <table className="hidden md:table w-full text-sm">
        <thead className="border-b border-line text-left text-[13px] text-muted">
          <tr>
            <th scope="col" className="px-5 py-2 font-medium">Producto</th>
            <th scope="col" className="px-3 py-2 font-medium text-right">Antes</th>
            <th scope="col" className="px-3 py-2 font-medium text-right">Después</th>
            <th scope="col" className="px-5 py-2 font-medium text-right">Diferencia</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {changes.map((c) => {
            const flag = c.after === 0 ? 'zero' : c.after === c.before ? 'same' : null;
            return (
              <tr key={c.id} className={cn(flag === 'zero' && 'bg-danger-wash', flag === 'same' && 'bg-cream-100')}>
                <td className="px-5 py-2.5 text-ink">
                  {c.name}
                  {flag === 'zero' && <span className="ml-2 text-[13px] text-danger">Queda en $0</span>}
                  {flag === 'same' && <span className="ml-2 text-[13px] text-muted">Sin cambio</span>}
                </td>
                <td className="px-3 py-2.5 text-right text-muted">{formatARS(c.before)}</td>
                <td className="px-3 py-2.5 text-right font-medium text-ink">{formatARS(c.after)}</td>
                <td className="px-5 py-2.5 text-right text-muted whitespace-nowrap">
                  {c.after - c.before >= 0 ? '+' : '−'}{formatARS(Math.abs(c.after - c.before))} · {formatPct(pct(c.before, c.after))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Mobile */}
      <ul className="md:hidden divide-y divide-line">
        {changes.map((c) => {
          const flag = c.after === 0 ? 'zero' : c.after === c.before ? 'same' : null;
          return (
            <li key={c.id} className={cn('px-4 py-3', flag === 'zero' && 'bg-danger-wash', flag === 'same' && 'bg-cream-100')}>
              <p className="text-sm font-medium text-ink">{c.name}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
                <span className="text-muted">{formatARS(c.before)}</span>
                <ArrowRight className="w-3.5 h-3.5 text-muted" aria-label="pasa a" role="img" />
                <span className="font-medium text-ink">{formatARS(c.after)}</span>
                <span className="text-[13px] text-muted">({formatPct(pct(c.before, c.after))})</span>
              </p>
              {flag === 'zero' && <p className="mt-0.5 text-[13px] text-danger">Queda en $0</p>}
              {flag === 'same' && <p className="mt-0.5 text-[13px] text-muted">Sin cambio</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
      <Panel><div className="space-y-4 p-5"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-2/3" /><Skeleton className="h-10 w-full" /></div></Panel>
      <Panel><div className="space-y-3 p-5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-8 w-full" />)}</div></Panel>
    </div>
  );
}
