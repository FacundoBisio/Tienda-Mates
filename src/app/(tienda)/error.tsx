'use client';

// Error al cargar una página de la tienda (p. ej. la base no responde): header y footer siguen andando.
import Link from 'next/link';
import { useEffect } from 'react';

export default function TiendaError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('[tienda]', error); }, [error]);

  return (
    <div className="min-h-[60svh] flex items-center justify-center px-6 py-24 bg-[#F5F0EA]">
      <div className="max-w-md w-full text-center">
        <h1 className="text-3xl md:text-4xl text-[#1C1C1C] font-normal font-serif">
          Se nos enfrió el <em className="text-[#4C674A]">agua</em>
        </h1>
        <p className="mt-4 text-[#6B6A62] leading-relaxed">
          No pudimos cargar esta página. Probá de nuevo en un momento o escribinos por WhatsApp.
        </p>
        <div className="mt-8 flex flex-wrap gap-3 justify-center">
          <button
            onClick={reset}
            className="min-h-[44px] px-7 py-3 bg-[#3C503A] hover:bg-[#2d4a2b] text-white rounded-full text-sm font-semibold tracking-wide transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4C674A]"
          >
            Reintentar
          </button>
          <Link
            href="/"
            className="min-h-[44px] px-7 py-3 border border-[#D9D3C9] text-[#1C1C1C] rounded-full text-sm font-medium tracking-wide hover:border-[#4C674A] transition-colors"
          >
            Volver al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}
