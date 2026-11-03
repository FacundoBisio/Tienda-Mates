'use client';

import {
  forwardRef, useEffect, useId, useRef,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
  type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from 'react';
import { Loader2, X } from 'lucide-react';
import type { OrderStatus } from '@/types';
import { ORDER_STATUS_LABELS, stockState } from '../_lib/format';

export function cn(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

/* ── Button ─────────────────────────────────────────────── */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

const variants: Record<Variant, string> = {
  primary: 'bg-brand-dark text-white hover:bg-brand-contrast active:bg-brand-contrast',
  secondary: 'bg-white text-ink border border-line hover:border-brand hover:bg-cream active:bg-cream-100',
  ghost: 'text-ink hover:bg-cream-100 active:bg-cream-200',
  danger: 'bg-danger text-white hover:bg-[#912018] active:bg-[#912018]',
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-[13px] gap-1.5',
  md: 'h-11 px-4 text-sm gap-2',
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, disabled, className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors duration-150',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant], sizes[size], className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

/** Botón de sólo ícono: siempre requiere aria-label. Área táctil 40px. */
export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { 'aria-label': string }>(
  function IconButton({ className, type = 'button', ...rest }, ref) {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center w-10 h-10 rounded-lg text-muted hover:text-ink hover:bg-cream-100 transition-colors duration-150 disabled:opacity-50',
          className,
        )}
        {...rest}
      />
    );
  },
);

/* ── Form fields ───────────────────────────────────────── */

const control =
  'w-full rounded-lg border border-line bg-white px-3 text-base md:text-sm text-ink placeholder:text-muted ' +
  'transition-colors duration-150 hover:border-[#D3CCC1] focus:border-brand focus:outline-none ' +
  'disabled:bg-cream-100 disabled:text-muted aria-[invalid=true]:border-danger';

type FieldProps = { label?: string; hint?: string; error?: string; className?: string };

function FieldShell({ id, label, hint, error, className, children }: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      {label && <label htmlFor={id} className="block text-[13px] font-medium text-ink mb-1.5">{label}</label>}
      {children}
      {error
        ? <p id={`${id}-msg`} className="mt-1.5 text-[13px] text-danger">{error}</p>
        : hint && <p id={`${id}-msg`} className="mt-1.5 text-[13px] text-muted">{hint}</p>}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldProps>(
  function Input({ label, hint, error, className, id: idProp, ...rest }, ref) {
    const auto = useId();
    const id = idProp ?? auto;
    return (
      <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
        <input
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          className={cn(control, 'h-11 md:h-10')}
          {...rest}
        />
      </FieldShell>
    );
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & FieldProps>(
  function Select({ label, hint, error, className, id: idProp, children, ...rest }, ref) {
    const auto = useId();
    const id = idProp ?? auto;
    return (
      <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
        <select
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          className={cn(control, 'h-11 md:h-10 pr-8 cursor-pointer')}
          {...rest}
        >
          {children}
        </select>
      </FieldShell>
    );
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps>(
  function Textarea({ label, hint, error, className, id: idProp, ...rest }, ref) {
    const auto = useId();
    const id = idProp ?? auto;
    return (
      <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
        <textarea
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          className={cn(control, 'py-2.5 min-h-[96px] resize-y')}
          {...rest}
        />
      </FieldShell>
    );
  },
);

/* ── Badges ───────────────────────────────────────────── */

type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

const tones: Record<Tone, string> = {
  neutral: 'bg-cream-100 text-muted',
  brand: 'bg-brand-wash text-brand-dark',
  success: 'bg-success-wash text-success',
  warning: 'bg-warning-wash text-warning',
  danger: 'bg-danger-wash text-danger',
};

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', tones[tone], className)}>
      {children}
    </span>
  );
}

export function StockBadge({ stock, threshold }: { stock: number; threshold: number }) {
  const s = stockState(stock, threshold);
  if (s === 'agotado') return <Badge tone="danger">Agotado</Badge>;
  if (s === 'bajo') return <Badge tone="warning">Stock bajo</Badge>;
  return <Badge tone="success">En stock</Badge>;
}

const orderTone: Record<OrderStatus, Tone> = {
  pendiente: 'warning',
  confirmado: 'brand',
  entregado: 'success',
  cancelado: 'neutral',
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={orderTone[status]}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

/* ── Layout helpers ───────────────────────────────────── */

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, actions, children, className }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-xl border border-line bg-white', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-5">
          {title && <h2 className="text-[15px] font-semibold text-ink">{title}</h2>}
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-md bg-cream-200 motion-reduce:animate-none', className)} />;
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center px-6 py-14">
      {icon && <div className="mb-3 text-brand" aria-hidden>{icon}</div>}
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-cream px-1 font-sans text-[11px] text-muted">
      {children}
    </kbd>
  );
}

/* ── Dialog (native <dialog>: trap de foco, Esc y retorno de foco los da el navegador) ── */

export function Dialog({
  open, onClose, title, description, children, footer, side = 'center', size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  side?: 'center' | 'right';
  size?: 'sm' | 'md' | 'lg';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const width = { sm: 'sm:max-w-sm', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl' }[size];

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cn(
        'admin-dialog m-0 p-0 bg-transparent max-w-none max-h-none backdrop:bg-ink/40',
        side === 'right'
          ? 'ml-auto h-dvh w-full sm:w-[480px]'
          : 'w-full h-dvh sm:h-auto sm:m-auto sm:w-[calc(100%-2rem)]',
        side === 'center' && width,
      )}
    >
      {open && (
        <div
          className={cn(
            'flex flex-col bg-white text-ink shadow-[0_24px_60px_-12px_rgba(28,28,28,0.35)]',
            side === 'right' ? 'h-full' : 'h-full sm:h-auto sm:max-h-[85dvh] sm:rounded-xl',
          )}
        >
          <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
              {description && <div className="mt-0.5 text-sm text-muted">{description}</div>}
            </div>
            <IconButton aria-label="Cerrar" onClick={onClose} className="-mr-2 -mt-1">
              <X className="w-5 h-5" aria-hidden />
            </IconButton>
          </header>
          <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
          {footer && (
            <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}

export function ConfirmDialog({
  open, title, body, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', tone = 'primary', loading, onConfirm, onCancel,
}: {
  open: boolean;
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button onClick={onCancel} disabled={loading}>{cancelLabel}</Button>
          <Button variant={tone} onClick={onConfirm} loading={loading} autoFocus>{confirmLabel}</Button>
        </>
      }
    >
      {body && <div className="text-sm text-muted leading-relaxed">{body}</div>}
    </Dialog>
  );
}
