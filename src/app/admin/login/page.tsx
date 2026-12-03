'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { Button, IconButton, Input } from '../_components/ui';
import { navigate } from '@/lib/viewTransition';

export default function AdminLoginPage() {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[1.1fr_1fr]">
      {/* Panel de marca: foto real del producto con el verde de la tienda encima */}
      <aside className="on-dark [view-transition-name:admin-brand] relative isolate overflow-hidden bg-brand-night text-brand-mist h-[38svh] min-h-[260px] lg:h-auto">
        <Image
          src="/images/mates/imperiales/ImperialConBase.webp"
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 55vw, 100vw"
          className="-z-10 object-cover object-center opacity-45"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-brand-night via-brand-night/70 to-brand-night/20 lg:bg-gradient-to-r lg:from-brand-night lg:via-brand-night/75 lg:to-brand-night/10" />

        <div className="flex h-full flex-col justify-between p-6 pb-16 sm:p-8 sm:pb-16 lg:p-12">
          <Link
            href="/"
            className="inline-flex w-fit items-center gap-2 rounded-md text-sm text-brand-mist transition-colors duration-150 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Volver a la tienda
          </Link>

          <div>
            <p className="w-fit [view-transition-name:admin-wordmark] font-serif text-5xl leading-none text-white sm:text-6xl lg:text-7xl">FF.Mates</p>
            <p className="mt-3 max-w-xs text-[15px] leading-relaxed text-brand-mist lg:mt-4 lg:text-base">
              Productos, pedidos y precios de la tienda, en un solo lugar.
            </p>
          </div>
        </div>
      </aside>

      <main className="flex items-start justify-center bg-cream-100 px-4 pb-12 lg:items-center lg:px-12 lg:py-12">
        <div className="relative -mt-10 w-full max-w-sm lg:mt-0">
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

// Sólo rutas internas del panel: evita redirecciones abiertas con ?next=//otro-sitio.
function safeNext(next: string | null) {
  return next && next.startsWith('/admin') && !next.startsWith('//') ? next : '/admin';
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams() ?? new URLSearchParams();
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const expired = params.get('next') !== null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!password) {
      setError('Escribí la contraseña.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        const next = safeNext(params.get('next'));
        // El Resumen hace su entrada escalonada sólo cuando se llega desde acá
        if (next === '/admin') sessionStorage.setItem('ff-admin-intro', '1');
        router.refresh();
        navigate(router, next, { replace: true });
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'Contraseña incorrecta.');
    } catch {
      setError('No hay conexión con el servidor. Revisá internet y probá de nuevo.');
    }
    setLoading(false);
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-6 rounded-2xl border border-line bg-white p-6 shadow-[0_18px_40px_-24px_rgba(27,36,26,0.45)] sm:p-8 lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none"
    >
      <div>
        <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-wash text-brand-dark" aria-hidden>
          <Lock className="h-5 w-5" />
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Ingresar al panel</h1>
        <p className="mt-1.5 text-sm text-muted">
          {expired ? 'Tu sesión terminó. Ingresá de nuevo para seguir donde estabas.' : 'Usá la contraseña de administración de la tienda.'}
        </p>
      </div>

      <div className="relative">
        <Input
          label="Contraseña"
          type={show ? 'text' : 'password'}
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(e) => { setPassword(e.target.value); if (error) setError(null); }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'login-error' : undefined}
          className="[&_input]:h-12 [&_input]:pr-12 [&_input]:md:h-12"
        />
        <IconButton
          aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          aria-pressed={show}
          onClick={() => setShow((s) => !s)}
          className="absolute bottom-1 right-1"
        >
          {show ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
        </IconButton>
      </div>

      {error && (
        <p id="login-error" role="alert" className="flex items-start gap-2 rounded-lg bg-danger-wash px-3 py-2.5 text-sm text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {error}
        </p>
      )}

      <Button type="submit" variant="primary" loading={loading} className="h-12 w-full text-[15px]">
        {loading ? 'Ingresando…' : 'Ingresar'}
      </Button>

      <p className="text-[13px] text-muted">
        ¿No te acordás la contraseña? Hablá con el administrador.
      </p>
    </form>
  );
}
