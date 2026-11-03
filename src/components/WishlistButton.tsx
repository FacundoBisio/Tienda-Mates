'use client';

import { useState } from 'react';
import { useWishlist } from '@/hooks/useWishlist';

export default function WishlistButton({ id, className = '' }: { id: string; className?: string }) {
  const { isWishlisted, toggle } = useWishlist();
  const active = isWishlisted(id);
  // Sólo anima tras un click (no al hidratar desde localStorage)
  const [anim, setAnim] = useState<'' | 'wish-on' | 'wish-off'>('');

  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setAnim(active ? 'wish-off' : 'wish-on'); toggle(id); }}
      aria-pressed={active}
      aria-label={active ? 'Quitar de favoritos' : 'Agregar a favoritos'}
      className={`flex items-center justify-center w-11 h-11 ${anim} ${className}`}
    >
      <span className="wish-icon relative flex">
        <svg className="w-5 h-5" fill={active ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
        </svg>
      </span>
    </button>
  );
}
