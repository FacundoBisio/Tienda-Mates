'use client';

import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'wishlist';
const EVENT = 'wishlist-change'; // misma pestaña ('storage' sólo llega a las otras)

function read(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((i): i is string => typeof i === 'string') : [];
  } catch {
    return [];
  }
}

export function useWishlist() {
  const [wishlist, setWishlist] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => setWishlist(read());
    sync();
    const onStorage = (e: StorageEvent) => { if (e.key === STORAGE_KEY) sync(); };
    window.addEventListener('storage', onStorage);
    window.addEventListener(EVENT, sync);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(EVENT, sync);
    };
  }, []);

  const toggle = useCallback((id: string) => {
    const prev = read();
    const next = prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  }, []);

  const isWishlisted = useCallback((id: string) => wishlist.includes(id), [wishlist]);

  return { wishlist, toggle, isWishlisted };
}
