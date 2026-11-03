'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Check, EyeOff, MessageSquareText, Star, Trash2 } from 'lucide-react';
import type { Review, ReviewStatus } from '@/types';
import { api, notify } from '../../_lib/api';
import { Badge, Button, ConfirmDialog, EmptyState, PageHeader, Panel, Skeleton, cn } from '../../_components/ui';

type AdminReview = Review & { id: string; productId: string; productName: string };
type Filter = ReviewStatus | 'all';

const FILTERS: { key: Filter; label: string; empty: string }[] = [
  { key: 'pending', label: 'Por moderar', empty: 'No hay reseñas esperando moderación. Las nuevas aparecen acá antes de mostrarse en la tienda.' },
  { key: 'approved', label: 'Aprobadas', empty: 'Todavía no aprobaste ninguna reseña.' },
  { key: 'hidden', label: 'Ocultas', empty: 'No hay reseñas ocultas.' },
  { key: 'all', label: 'Todas', empty: 'Cuando un cliente deje una reseña en un producto, la vas a ver acá.' },
];

// Reseñas viejas no tienen status: cuentan como aprobadas.
const statusOf = (r: Review): ReviewStatus => r.status ?? 'approved';

export default function ResenasPage() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Resenas />
    </Suspense>
  );
}

function Resenas() {
  const router = useRouter();
  const pathname = usePathname() ?? '/admin/resenas';
  const params = useSearchParams() ?? new URLSearchParams();
  const filter = (FILTERS.find((f) => f.key === params.get('status'))?.key ?? 'pending') as Filter;

  const [reviews, setReviews] = useState<AdminReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AdminReview | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Se trae todo una vez y se filtra acá: así los contadores y el cambio de estado optimista son inmediatos.
  const load = useCallback(() => {
    setError(null);
    setReviews(null);
    api<{ reviews: AdminReview[] }>('/api/admin/reviews')
      .then((d) => setReviews(d.reviews))
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { pending: 0, approved: 0, hidden: 0, all: reviews?.length ?? 0 };
    for (const r of reviews ?? []) c[statusOf(r)]++;
    return c;
  }, [reviews]);

  const visible = (reviews ?? []).filter((r) => filter === 'all' || statusOf(r) === filter);

  async function setStatus(r: AdminReview, status: ReviewStatus) {
    const prev = reviews;
    setReviews((list) => list?.map((x) => (x.id === r.id && x.productId === r.productId ? { ...x, status } : x)) ?? list);
    try {
      await api('/api/admin/reviews', { method: 'PATCH', body: { productId: r.productId, reviewId: r.id, status } });
      notify.ok(status === 'approved' ? 'Reseña aprobada' : 'Reseña oculta de la tienda');
    } catch (e) {
      setReviews(prev);
      notify.error(e);
    }
  }

  async function remove() {
    if (!deleting) return;
    const r = deleting;
    const prev = reviews;
    setDeleteBusy(true);
    setReviews((list) => list?.filter((x) => !(x.id === r.id && x.productId === r.productId)) ?? list);
    try {
      await api('/api/admin/reviews', { method: 'DELETE', body: { productId: r.productId, reviewId: r.id } });
      notify.ok('Reseña eliminada');
    } catch (e) {
      setReviews(prev);
      notify.error(e);
    } finally {
      setDeleteBusy(false);
      setDeleting(null);
    }
  }

  function setFilter(key: Filter) {
    router.replace(key === 'pending' ? pathname : `${pathname}?status=${key}`, { scroll: false });
  }

  const current = FILTERS.find((f) => f.key === filter)!;

  return (
    <>
      <PageHeader title="Reseñas" description="Aprobá las reseñas para que se vean en la tienda u ocultá las que no correspondan." />

      <div role="group" aria-label="Filtrar por estado" className="-mx-4 mb-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:px-0">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(f.key)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 h-10 rounded-lg px-3 text-sm transition-colors duration-150',
                active ? 'bg-brand-dark text-white font-medium' : 'bg-white border border-line text-ink hover:border-brand',
              )}
            >
              {f.label}
              {reviews && <span className={cn('text-[13px]', active ? 'text-brand-mist' : 'text-muted')}>{counts[f.key]}</span>}
            </button>
          );
        })}
      </div>

      <p className="sr-only" aria-live="polite">{reviews ? `${visible.length} reseñas` : ''}</p>

      {error ? (
        <Panel>
          <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <p className="text-sm text-danger">No se pudieron cargar las reseñas: {error}</p>
            <Button onClick={load}>Reintentar</Button>
          </div>
        </Panel>
      ) : !reviews ? (
        <ListSkeleton />
      ) : visible.length === 0 ? (
        <Panel>
          <EmptyState icon={<MessageSquareText className="w-8 h-8" />} title="Nada por acá" body={current.empty} />
        </Panel>
      ) : (
        <Panel>
          <ul className="divide-y divide-line">
            {visible.map((r) => (
              <ReviewRow
                key={`${r.productId}-${r.id}`}
                review={r}
                showStatus={filter === 'all'}
                onStatus={(s) => setStatus(r, s)}
                onDelete={() => setDeleting(r)}
              />
            ))}
          </ul>
        </Panel>
      )}

      <ConfirmDialog
        open={!!deleting}
        title="¿Eliminar esta reseña?"
        body={deleting && <>Se borra para siempre la reseña de <strong className="text-ink">{deleting.author}</strong>. Si sólo querés que no se vea, ocultala.</>}
        confirmLabel="Eliminar reseña"
        tone="danger"
        loading={deleteBusy}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </>
  );
}

const STATUS_BADGE: Record<ReviewStatus, { tone: 'warning' | 'success' | 'neutral'; label: string }> = {
  pending: { tone: 'warning', label: 'Por moderar' },
  approved: { tone: 'success', label: 'Aprobada' },
  hidden: { tone: 'neutral', label: 'Oculta' },
};

function ReviewRow({
  review: r, showStatus, onStatus, onDelete,
}: {
  review: AdminReview;
  showStatus: boolean;
  onStatus: (s: ReviewStatus) => void;
  onDelete: () => void;
}) {
  const status = statusOf(r);
  const badge = STATUS_BADGE[status];
  return (
    <li className="px-4 py-4 md:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <a
          href={`/producto/${encodeURIComponent(r.productId)}`}
          target="_blank"
          rel="noreferrer"
          className="text-sm font-medium text-ink underline-offset-2 hover:text-brand-dark hover:underline"
        >
          {r.productName}<span className="sr-only"> (se abre en otra pestaña)</span>
        </a>
        {showStatus && <Badge tone={badge.tone}>{badge.label}</Badge>}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-muted">
        <Stars rating={r.rating} />
        <span>{r.author}</span>
        <span aria-hidden>·</span>
        <span>{formatDay(r.date)}</span>
      </div>
      <p className="mt-2 max-w-prose whitespace-pre-line text-sm text-ink">{r.text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {status !== 'approved' && (
          <Button size="sm" variant="primary" onClick={() => onStatus('approved')}>
            <Check className="w-4 h-4" aria-hidden /> Aprobar
          </Button>
        )}
        {status !== 'hidden' && (
          <Button size="sm" onClick={() => onStatus('hidden')}>
            <EyeOff className="w-4 h-4" aria-hidden /> Ocultar
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onDelete} className="text-danger">
          <Trash2 className="w-4 h-4" aria-hidden /> Eliminar
        </Button>
      </div>
    </li>
  );
}

const dayFmt = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

// date viene como 'yyyy-mm-dd': al mediodía local para que el huso horario no la corra un día.
function formatDay(date: string) {
  const d = new Date(`${date}T12:00:00`);
  return isNaN(d.getTime()) ? date : dayFmt.format(d);
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${rating} de 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          className={cn('w-3.5 h-3.5', n <= rating ? 'fill-brand text-brand' : 'text-line')}
        />
      ))}
    </span>
  );
}

function ListSkeleton() {
  return (
    <Panel>
      <div className="divide-y divide-line" aria-busy>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="space-y-2 px-4 py-4 md:px-5">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-4 w-full max-w-prose" />
            <div className="flex gap-2 pt-1">
              <Skeleton className="h-9 w-24" />
              <Skeleton className="h-9 w-24" />
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
