'use client';

// src/components/AnnouncementBar.tsx
import React, { useState, useEffect } from 'react';

const IconTruck = () => (
  <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1" y="3" width="15" height="13" rx="1"/>
    <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
    <circle cx="5.5" cy="18.5" r="2.5"/>
    <circle cx="18.5" cy="18.5" r="2.5"/>
  </svg>
);

const IconCraft = () => (
  <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 20h9"/>
    <path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z"/>
  </svg>
);

const IconChat = () => (
  <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/>
  </svg>
);

const IconShield = () => (
  <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
    <polyline points="9 12 11 14 15 10"/>
  </svg>
);

const messages = [
  { Icon: IconTruck,  text: 'Envíos gratis a partir de $150.000 · Embalaje seguro garantizado' },
  { Icon: IconCraft,  text: 'Piezas únicas hechas a mano · Calidad artesanal en cada detalle' },
  { Icon: IconChat,   text: 'Atención personalizada por WhatsApp · Respondemos al instante' },
  { Icon: IconShield, text: 'Compra 100% segura · Coordinamos pago y entrega por WhatsApp' },
];

export default function AnnouncementBar() {
  const [current, setCurrent]   = useState(0);
  const [visible, setVisible]   = useState(true);
  const [paused, setPaused]     = useState(false);
  // Rota sola sólo si la pestaña está visible y no hay reduced-motion (WCAG 2.2.2)
  const [autoplay, setAutoplay] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAutoplay(!mq.matches && document.visibilityState === 'visible');
    update();
    mq.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      mq.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (!autoplay || paused) return;
    let swap: ReturnType<typeof setTimeout> | undefined;
    const interval = setInterval(() => {
      setVisible(false);
      swap = setTimeout(() => {
        setCurrent(prev => (prev + 1) % messages.length);
        setVisible(true);
      }, 260);
    }, 3800);
    return () => { clearInterval(interval); clearTimeout(swap); setVisible(true); };
  }, [autoplay, paused]);

  const { Icon, text } = messages[current];

  return (
    <div
      role="region"
      aria-label="Novedades"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false); }}
      className="relative w-full min-h-[36px] bg-[#ECEAE5] text-[#3C503A] text-center py-2 px-4 sm:px-28 flex items-center justify-center gap-2 overflow-hidden border-b border-[#DDD9D2]"
    >
      <span
        aria-live="off"
        className={`min-w-0 max-w-full text-[11.5px] tracking-[0.04em] sm:tracking-[0.1em] font-medium flex items-center gap-2 transition-[transform,opacity] motion-reduce:translate-y-0 ${
          visible
            ? 'opacity-100 translate-y-0 duration-[var(--dur-ui)] ease-[var(--ease-out)]'
            : 'opacity-0 -translate-y-[5px] duration-[200ms] ease-[var(--ease-in)]'
        } motion-reduce:duration-[120ms]`}
      >
        <Icon />
        <span className="min-w-0 whitespace-nowrap overflow-hidden text-ellipsis">{text}</span>
      </span>

      <div className="absolute right-3 hidden sm:flex items-center">
        {messages.map((_, i) => (
          <button
            key={i}
            onClick={() => { setCurrent(i); setVisible(true); }}
            className="group w-6 h-6 flex items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#4C674A]"
            aria-label={`Mensaje ${i + 1}`}
            aria-current={i === current ? 'true' : undefined}
          >
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full transition-colors duration-[var(--dur-ui)] ${i === current ? 'bg-[#4C674A]' : 'bg-[#C5BFB3] group-hover:bg-[#8F8A80]'}`}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
