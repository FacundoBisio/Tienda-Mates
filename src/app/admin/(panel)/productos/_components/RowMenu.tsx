'use client';

import { useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, Eye, EyeOff, MoreHorizontal, Pencil, Star, StarOff, Trash2 } from 'lucide-react';
import type { FlatProduct } from '@/lib/productsDb';
import { cn, IconButton } from '@/app/admin/_components/ui';

export type RowAction = 'edit' | 'duplicate' | 'toggleHidden' | 'toggleFeatured' | 'delete';

const MENU_W = 232;
const MENU_H = 290;

/** Menú de acciones por producto. position: fixed para que no lo recorte el overflow de la tabla. */
export function RowMenu({ product, onAction }: { product: FlatProduct; onAction: (a: RowAction) => void }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = pos !== null;

  function toggle() {
    if (open) return setPos(null);
    const r = btn.current!.getBoundingClientRect();
    const below = window.innerHeight - r.bottom > MENU_H;
    setPos({
      top: below ? r.bottom + 4 : Math.max(8, r.top - MENU_H - 4),
      left: Math.max(8, Math.min(r.right - MENU_W, window.innerWidth - MENU_W - 8)),
    });
  }

  function close(focusButton = true) {
    setPos(null);
    if (focusButton) btn.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) setPos(null);
    };
    const onScroll = () => setPos(null);
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  function onKeyDown(e: React.KeyboardEvent) {
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') setPos(null);
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); items[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1]?.focus(); }
  }

  function run(a: RowAction) {
    close(a !== 'edit' && a !== 'delete');
    onAction(a);
  }

  const item = 'flex w-full items-center gap-2.5 rounded-md px-3 h-11 md:h-9 text-sm text-left text-ink hover:bg-cream-100 focus:bg-cream-100 focus:outline-none';

  return (
    <>
      <IconButton
        ref={btn}
        aria-label={`Acciones para ${product.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
        className="w-11 h-11 md:w-9 md:h-9"
      >
        <MoreHorizontal className="w-5 h-5" aria-hidden />
      </IconButton>
      {open && (
        <div
          ref={menu}
          role="menu"
          aria-label={`Acciones para ${product.name}`}
          onKeyDown={onKeyDown}
          style={{ top: pos.top, left: pos.left, width: MENU_W }}
          className="fixed z-40 rounded-lg border border-line bg-white p-1 shadow-[0_12px_32px_-8px_rgba(28,28,28,0.25)]"
        >
          <button role="menuitem" tabIndex={-1} className={item} onClick={() => run('edit')}>
            <Pencil className="w-4 h-4 text-muted" aria-hidden /> Editar
          </button>
          <button role="menuitem" tabIndex={-1} className={item} onClick={() => run('duplicate')}>
            <Copy className="w-4 h-4 text-muted" aria-hidden /> Duplicar
          </button>
          <button role="menuitem" tabIndex={-1} className={item} onClick={() => run('toggleHidden')}>
            {product.hidden
              ? <><Eye className="w-4 h-4 text-muted" aria-hidden /> Publicar en la tienda</>
              : <><EyeOff className="w-4 h-4 text-muted" aria-hidden /> Ocultar de la tienda</>}
          </button>
          <button role="menuitem" tabIndex={-1} className={item} onClick={() => run('toggleFeatured')}>
            {product.featured
              ? <><StarOff className="w-4 h-4 text-muted" aria-hidden /> Quitar de destacados</>
              : <><Star className="w-4 h-4 text-muted" aria-hidden /> Marcar como destacado</>}
          </button>
          <a
            role="menuitem"
            tabIndex={-1}
            href={`/producto/${encodeURIComponent(product.id)}`}
            target="_blank"
            rel="noreferrer"
            className={item}
            onClick={() => close(false)}
          >
            <ExternalLink className="w-4 h-4 text-muted" aria-hidden /> Ver en la tienda
          </a>
          <div className="my-1 border-t border-line" role="separator" />
          <button role="menuitem" tabIndex={-1} className={cn(item, 'text-danger')} onClick={() => run('delete')}>
            <Trash2 className="w-4 h-4" aria-hidden /> Eliminar
          </button>
        </div>
      )}
    </>
  );
}
