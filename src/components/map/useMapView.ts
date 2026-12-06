import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Pt } from './geo';

export interface View { k: number; tx: number; ty: number }
export interface Padding { top?: number; right?: number; bottom?: number; left?: number }
const MAX_K = 6;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Pan / zoom engine for the demo map: view = {k (zoom), tx, ty (screen offset)} over a flat "world".
 * Handles mouse drag, touch drag, pinch, wheel/trackpad, keyboard and animated fly-to.
 * A real map SDK would replace this hook (and MapCanvas) — nothing else depends on it.
 */
export function useMapView(world: { w: number; h: number }, fitPoints: Pt[], resetKey: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setViewState] = useState<View>({ k: 1, tx: 0, ty: 0 });
  const viewRef = useRef(view);
  const sizeRef = useRef(size);
  const anim = useRef<number | undefined>(undefined);
  const pointers = useRef(new Map<number, Pt>());
  const gesture = useRef({ moved: false, startX: 0, startY: 0, pinchDist: 0 });
  const suppressClick = useRef(false);

  const minK = useCallback(() => Math.min(size.w / world.w, size.h / world.h) * 0.8 || 0.1, [size, world]);
  const clamp = useCallback((v: View): View => {
    const k = Math.min(MAX_K, Math.max(minK(), v.k));
    // keep the viewport center inside the world so the user can never lose the map
    const cx = Math.min(world.w, Math.max(0, (sizeRef.current.w / 2 - v.tx) / k));
    const cy = Math.min(world.h, Math.max(0, (sizeRef.current.h / 2 - v.ty) / k));
    return { k, tx: sizeRef.current.w / 2 - cx * k, ty: sizeRef.current.h / 2 - cy * k };
  }, [minK, world]);
  const setView = useCallback((v: View) => { const c = clamp(v); viewRef.current = c; setViewState(c); }, [clamp]);
  const stopAnim = () => { if (anim.current) cancelAnimationFrame(anim.current); anim.current = undefined; };

  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => { const s = { w: e.contentRect.width, h: e.contentRect.height }; sizeRef.current = s; setSize(s); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    stopAnim();
    const v = viewRef.current; const k = Math.min(MAX_K, Math.max(minK(), v.k * factor));
    setView({ k, tx: cx - ((cx - v.tx) * k) / v.k, ty: cy - ((cy - v.ty) * k) / v.k });
  }, [minK, setView]);
  const zoomBy = useCallback((factor: number) => zoomAt(factor, sizeRef.current.w / 2, sizeRef.current.h / 2), [zoomAt]);

  const animateTo = useCallback((target: View) => {
    stopAnim();
    const from = viewRef.current; const to = clamp(target);
    if (reducedMotion()) { setView(to); return; }
    const t0 = performance.now(), dur = 450;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur); const e = 1 - Math.pow(1 - t, 3);
      const k = Math.exp(Math.log(from.k) + (Math.log(to.k) - Math.log(from.k)) * e);
      setView({ k, tx: from.tx + (to.tx - from.tx) * e, ty: from.ty + (to.ty - from.ty) * e });
      anim.current = t < 1 ? requestAnimationFrame(step) : undefined;
    };
    anim.current = requestAnimationFrame(step);
  }, [clamp, setView]);

  /** Center a world point in the free area of the viewport (pad = space covered by panels / sheets). */
  const flyTo = useCallback((p: Pt, zoom?: number, pad: Padding = {}) => {
    const s = sizeRef.current; const k = Math.min(MAX_K, Math.max(minK(), zoom ?? viewRef.current.k));
    const sx = ((pad.left ?? 0) + (s.w - (pad.right ?? 0))) / 2, sy = ((pad.top ?? 0) + (s.h - (pad.bottom ?? 0))) / 2;
    animateTo({ k, tx: sx - p.x * k, ty: sy - p.y * k });
  }, [animateTo, minK]);

  const fit = useCallback((pts: Pt[], animate = true, pad: Padding = {}) => {
    const s = sizeRef.current; if (!s.w || !s.h) return;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const [x0, x1, y0, y1] = pts.length ? [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] : [0, world.w, 0, world.h];
    const margin = 64, availW = s.w - (pad.left ?? 0) - (pad.right ?? 0) - margin * 2, availH = s.h - (pad.top ?? 0) - (pad.bottom ?? 0) - margin * 2;
    const k = Math.min(MAX_K, Math.max(minK(), Math.min(availW / Math.max(40, x1 - x0), availH / Math.max(40, y1 - y0))));
    const target = { k, tx: (pad.left ?? 0) + (s.w - (pad.left ?? 0) - (pad.right ?? 0)) / 2 - ((x0 + x1) / 2) * k, ty: (pad.top ?? 0) + (s.h - (pad.top ?? 0) - (pad.bottom ?? 0)) / 2 - ((y0 + y1) / 2) * k };
    if (animate) animateTo(target); else setView(target);
  }, [animateTo, minK, setView, world]);

  // Initial fit once the container has a size, and again when the community changes.
  const fitRef = useRef(fitPoints); fitRef.current = fitPoints;
  const lastKey = useRef<string>('');
  useEffect(() => {
    if (!size.w || !size.h) return;
    if (lastKey.current !== resetKey) { lastKey.current = resetKey; fit(fitRef.current, false); }
  }, [size.w, size.h, resetKey, fit]);

  useEffect(() => () => stopAnim(), []);

  // Wheel / trackpad pinch (non-passive native listener so the page doesn't scroll).
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const local = (e: PointerEvent): Pt => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    stopAnim();
    pointers.current.set(e.pointerId, local(e));
    const g = gesture.current;
    if (pointers.current.size === 1) { g.moved = false; g.startX = e.clientX; g.startY = e.clientY; }
    if (pointers.current.size === 2) { const [a, b] = [...pointers.current.values()]; g.pinchDist = Math.hypot(a.x - b.x, a.y - b.y); g.moved = true; }
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const prev = pointers.current.get(e.pointerId)!, cur = local(e), g = gesture.current;
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]; const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (g.pinchDist > 0 && dist > 0) {
        const v = viewRef.current, mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, k = Math.min(MAX_K, Math.max(minK(), v.k * (dist / g.pinchDist)));
        setView({ k, tx: mid.x - ((mid.x - v.tx) * k) / v.k + (cur.x - prev.x) / 2, ty: mid.y - ((mid.y - v.ty) * k) / v.k + (cur.y - prev.y) / 2 });
      }
      g.pinchDist = dist; return;
    }
    if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > 6) {
      g.moved = true;
      try { ref.current?.setPointerCapture(e.pointerId); } catch { /* pointer already released */ }
    }
    if (g.moved) { const v = viewRef.current; setView({ k: v.k, tx: v.tx + cur.x - prev.x, ty: v.ty + cur.y - prev.y }); }
  };
  const onPointerUp = (e: PointerEvent) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (g.moved) { suppressClick.current = true; window.setTimeout(() => { suppressClick.current = false; }, 0); }
    if (pointers.current.size < 2) g.pinchDist = 0;
    if (pointers.current.size === 0) g.moved = false;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    const v = viewRef.current, step = 90;
    const pan = (dx: number, dy: number) => { e.preventDefault(); stopAnim(); setView({ k: v.k, tx: v.tx + dx, ty: v.ty + dy }); };
    if (e.key === 'ArrowLeft') pan(step, 0); else if (e.key === 'ArrowRight') pan(-step, 0);
    else if (e.key === 'ArrowUp') pan(0, step); else if (e.key === 'ArrowDown') pan(0, -step);
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1.4); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(1 / 1.4); }
    else if (e.key === '0') { e.preventDefault(); fit(fitRef.current); }
  };

  const containerProps = { ref, onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onKeyDown, tabIndex: 0 } as const;
  const toScreen = useCallback((p: Pt): Pt => ({ x: p.x * view.k + view.tx, y: p.y * view.k + view.ty }), [view]);
  const zoomPercent = useMemo(() => Math.round((view.k / (minK() / 0.8)) * 100), [view.k, minK]);

  return { containerProps, view, size, toScreen, zoomBy, zoomAt, flyTo, fit, zoomPercent, wasDragged: () => suppressClick.current };
}
