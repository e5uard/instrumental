import { useRef, type PointerEvent } from "react";
import { clamp } from "./model";

type View = { x: number; y: number; zoom: number };
type Position = { clientX: number; clientY: number };

// Once two fingers meet, the gesture belongs to the camera until both lift.
// The spot under their midpoint remains fixed relative to the fingers.
export function usePinch(view: View, setView: (v: View) => void) {
  const touches = useRef(new Map<number, Position>());
  const start = useRef<null | {
    x: number;
    y: number;
    span: number;
    view: View;
  }>(null);
  function measure(stage: HTMLElement) {
    const [a, b] = [...touches.current.values()];
    const r = stage.getBoundingClientRect();
    return {
      x: (a.clientX + b.clientX - r.left - r.right) / 2,
      y: (a.clientY + b.clientY - r.top - r.bottom) / 2,
      span: Math.max(
        1,
        Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      ),
    };
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "touch") return false;
    touches.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });
    if (touches.current.size === 2)
      start.current = { ...measure(e.currentTarget), view };
    return !!start.current;
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!touches.current.has(e.pointerId)) return false;
    touches.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });
    const origin = start.current;
    if (!origin) return false;
    if (touches.current.size === 2) {
      const { x, y, span } = measure(e.currentTarget);
      const z = clamp((origin.view.zoom * span) / origin.span, 0.35, 6);
      setView({
        zoom: z,
        x: x + ((origin.view.x - origin.x) * z) / origin.view.zoom,
        y: y + ((origin.view.y - origin.y) * z) / origin.view.zoom,
      });
    }
    return true;
  }
  function end(id: number) {
    touches.current.delete(id);
    if (!touches.current.size) start.current = null;
  }
  return { down, move, end };
}
