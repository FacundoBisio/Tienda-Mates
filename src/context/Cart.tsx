'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { toast } from 'react-toastify';
import type { Product, CartItem, CartContextValue, ProductsData } from '@/types';

// addToCart devuelve si se agregó; cartCount sirve para el badge antes de que cargue el catálogo
type CartCtx = Omit<CartContextValue, 'addToCart'> & {
  addToCart: (product: Product) => boolean;
  cartCount: number;
};

type StoredItem = { id: string; quantity: number };

const STORAGE_KEY = 'cartItems';

const CartContext = createContext<CartCtx | undefined>(undefined);

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
};

// Lee el carrito guardado. Formato viejo (producto completo) → se queda sólo con id/quantity.
function readStored(): StoredItem[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((i) => i && typeof i.id === 'string' && Number.isInteger(i.quantity) && i.quantity > 0)
      .map((i) => ({ id: i.id, quantity: i.quantity }));
  } catch {
    return [];
  }
}

function buildCatalog(data: ProductsData | Record<string, never>): Map<string, Product> {
  const map = new Map<string, Product>();
  for (const [catKey, cat] of Object.entries(data)) {
    const label = catKey.charAt(0) + catKey.slice(1).toLowerCase();
    const list: Product[] = Array.isArray(cat) ? cat : Object.values(cat as Record<string, Product[]>).flat();
    for (const p of list) if (!map.has(p.id)) map.set(p.id, { ...p, category: p.category || label });
  }
  return map;
}

export const CartProvider = ({ children }: { children: React.ReactNode }) => {
  const [allProducts, setAllProducts] = useState<ProductsData | Record<string, never>>({});
  const [catalogReady, setCatalogReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [stored, setStored] = useState<StoredItem[]>([]);
  const hydrated = useRef(false);

  const catalog = useMemo(() => buildCatalog(allProducts), [allProducts]);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/products', { signal: controller.signal })
      .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
      .then(data => { setAllProducts(data); setCatalogReady(true); })
      .catch(err => { if (err?.name !== 'AbortError') console.error('Error cargando productos:', err); })
      .finally(() => setIsLoading(false));
    return () => controller.abort();
  }, []);

  // Persistir antes de hidratar: así el primer render (vacío) no pisa lo guardado
  useEffect(() => {
    if (hydrated.current) localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  }, [stored]);

  useEffect(() => {
    setStored(readStored());
    hydrated.current = true;
  }, []);

  // Con el catálogo cargado: saca lo que ya no existe / no tiene stock y ajusta cantidades. Avisa una vez.
  const reconciled = useRef(false);
  useEffect(() => {
    if (!catalogReady || reconciled.current || !hydrated.current) return;
    reconciled.current = true;
    let changed = false;
    const next: StoredItem[] = [];
    for (const item of stored) {
      const stock = catalog.get(item.id)?.stock ?? 0;
      if (stock <= 0) { changed = true; continue; }
      if (item.quantity > stock) changed = true;
      next.push({ id: item.id, quantity: Math.min(item.quantity, stock) });
    }
    if (changed) {
      setStored(next);
      toast.info('Actualizamos tu carrito: algunos productos ya no están disponibles o cambió el stock.', { autoClose: 4000 });
    }
  }, [catalogReady, catalog, stored]);

  const cartItems = useMemo<CartItem[]>(
    () => stored.flatMap(({ id, quantity }) => {
      const p = catalog.get(id);
      return p ? [{ ...p, quantity }] : [];
    }),
    [stored, catalog]
  );

  const cartCount = useMemo(() => stored.reduce((acc, i) => acc + i.quantity, 0), [stored]);

  const getAvailableStock = useCallback((id: string): number => {
    const product = catalog.get(id);
    if (!product) return 0;
    const inCart = stored.find(i => i.id === id)?.quantity ?? 0;
    return product.stock - inCart;
  }, [catalog, stored]);

  const addToCart = useCallback((product: Product): boolean => {
    const stock = catalog.get(product.id)?.stock ?? product.stock;
    const inCart = stored.find(i => i.id === product.id)?.quantity ?? 0;
    if (stock - inCart <= 0) {
      toast.error(`No hay suficiente stock disponible para ${product.name}`, { autoClose: 2000, hideProgressBar: true });
      return false;
    }
    setStored(prev => prev.some(i => i.id === product.id)
      ? prev.map(i => i.id === product.id ? { ...i, quantity: i.quantity + 1 } : i)
      : [...prev, { id: product.id, quantity: 1 }]);
    toast.success(`${product.name} añadido al carrito`, { autoClose: 1800, hideProgressBar: true });
    return true;
  }, [catalog, stored]);

  const removeFromCart = useCallback((id: string) => {
    setStored(prev => prev.filter(i => i.id !== id));
  }, []);

  const clearCart = useCallback(() => {
    setStored([]);
  }, []);

  const updateQuantity = useCallback((id: string, newQuantity: number) => {
    if (newQuantity < 1) { removeFromCart(id); return; }
    const product = catalog.get(id);
    if (product && newQuantity > product.stock) {
      toast.warn(`Solo quedan ${product.stock} unidades.`);
      return;
    }
    setStored(prev => prev.map(i => i.id === id ? { ...i, quantity: newQuantity } : i));
  }, [catalog, removeFromCart]);

  const contextValue = useMemo<CartCtx>(() => ({
    cartItems,
    cartCount,
    addToCart,
    removeFromCart,
    clearCart,
    updateQuantity,
    allProducts,
    isLoading,
    getAvailableStock,
  }), [cartItems, cartCount, addToCart, removeFromCart, clearCart, updateQuantity, allProducts, isLoading, getAvailableStock]);

  return (
    <CartContext.Provider value={contextValue}>
      {children}
    </CartContext.Provider>
  );
};

export { CartContext };
export default CartProvider;
