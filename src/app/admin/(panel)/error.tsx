'use client';

// Error en una pantalla del admin: el menú lateral sigue andando.
import { useEffect } from 'react';
import { Button } from '../_components/ui';

export default function PanelError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('[admin]', error); }, [error]);

  return (
    <div role="alert" className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-lg font-semibold text-ink">Esta pantalla no cargó</h1>
      <p className="mt-2 text-sm text-muted">Puede ser la conexión o la base de datos. Lo que ya guardaste no se perdió.</p>
      <Button className="mt-6" onClick={reset}>Reintentar</Button>
    </div>
  );
}
