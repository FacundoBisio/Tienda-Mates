import { useRef, type PointerEvent, type RefObject } from 'react';

/**
 * Arrastrar un bottom sheet hacia abajo desde su handle (el handle lleva touch-action:none).
 * Mientras arrastra, el sheet sigue al dedo sin transición; al soltar se borra el transform inline
 * y las clases de abierto/cerrado del sheet animan desde donde quedó: cierra si bajó > 30% de su
 * altura o si soltó rápido hacia abajo; si no, vuelve con su ease-out de entrada.
 */
export function useSheetDrag(sheetRef: RefObject<HTMLElement | null>, onDismiss: () => void) {
  const drag = useRef<{ startY: number; y: number; t: number; v: number } | null>(null);

  const end = (cancelled: boolean) => {
    const sheet = sheetRef.current;
    const d = drag.current;
    drag.current = null;
    if (!sheet || !d) return;
    const dy = d.y - d.startY;
    sheet.style.transition = '';
    sheet.style.transform = '';
    // v en px/ms: 0.5 ≈ un flick
    if (!cancelled && (dy > sheet.offsetHeight * 0.3 || (d.v > 0.5 && dy > 16))) onDismiss();
  };

  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.button !== 0 || !sheetRef.current) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { startY: e.clientY, y: e.clientY, t: e.timeStamp, v: 0 };
      sheetRef.current.style.transition = 'none';
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const d = drag.current;
      const sheet = sheetRef.current;
      if (!d || !sheet) return;
      const dt = e.timeStamp - d.t;
      if (dt > 0) d.v = (e.clientY - d.y) / dt;
      d.y = e.clientY;
      d.t = e.timeStamp;
      sheet.style.transform = `translateY(${Math.max(0, d.y - d.startY)}px)`;
    },
    onPointerUp: () => end(false),
    onPointerCancel: () => end(true),
  };
}
