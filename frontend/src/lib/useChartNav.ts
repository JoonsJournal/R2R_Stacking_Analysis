// RC5 2.2 · 2.3 one set of chart controls for every chart (③ FP 연속 차트, ④ FP 차트 창 · FP 전체 …): bound to the
// chart's box, it reads the wheel, drags, clicks and keys and turns them into the chart's range, selection and links.
//   wheel                 nothing — the page scrolls (the chart never takes it)
//   zoom key + wheel      zoom about the pointer: over the plot the main axis, over the value axis' zone the values
//   Shift + wheel         pan along the main axis          (with [확대·축소] chosen: a plain wheel zooms too)
//   drag                  the chosen tool: 이동 · 확대·축소 (to the dragged span) · 구간 선택 · Bar 보기
//   zoom key + drag = zoom · Shift + drag = select · Space + drag / middle button = pan
//   click                 select that point (again = stays selected; Esc or [해제] lets go)  · Shift + click = span
//   double click          open (③ → ④ Bar 보기, ④ → the layer's detail)
//   keys (pointer over the chart or the chart focused)  Esc · Home · ← → / ↑ ↓ · Space (no page scroll)
// A zoom-key wheel or Space over a chart never reaches the browser (no whole-page zoom, no page scroll).
import { useCallback, useEffect, useRef, useState } from 'react';
import { clampRange, panBy, type Range, wheelFactor, wheelPan, zoomAt } from './chartNav';
import { countUse, interaction, type Tool, wheelZooms, zoomHeld, zoomKey } from './interaction';

export interface NavSpec {
  axis: 'x' | 'y'; // the main axis on the screen (③ bars across, ④ layers up)
  full: Range; // the whole main range (units)
  range: Range | null; // the zoomed window (null = the whole)
  setRange: (r: Range | null) => void;
  unitAt: (clientX: number, clientY: number) => number; // a pointer → main-axis units
  minSpan?: number;
  tool: Tool;
  setTool: (t: Tool) => void;
  onPoint?: (u: number) => void; // a click: select that point
  onOpen?: (u: number) => void; // a double click / [Bar 보기] click
  onSpan?: (a: number, b: number) => void; // [구간 선택]
  onOpenSpan?: (a: number, b: number) => void; // [Bar 보기] drag
  onStep?: (dir: -1 | 1) => void; // ← → (↑ ↓ on a vertical main axis)
  onClear?: () => void; // Esc
  valueZone?: (target: EventTarget | null, clientX: number, clientY: number) => boolean; // the value axis' names · ticks
  onValueZoom?: (factor: number, at?: number) => void; // at = the value under the pointer (the zoom's centre)
  valueAt?: (clientX: number, clientY: number) => number; // a pointer → the value axis' units (RC6 1: Shift + wheel about the mouse)
  onValuePan?: (dPx: number) => void; // [이동] drag across the main axis
  name?: string; // for the use counts ("fprun", "fpwin" …)
}

export interface DragShown { a: number; b: number; mode: Tool }

let spaceHeld = false;
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => { if (e.key === ' ') spaceHeld = true; });
  window.addEventListener('keyup', (e) => { if (e.key === ' ') spaceHeld = false; });
  window.addEventListener('blur', () => { spaceHeld = false; });
}

export function useChartNav(spec: NavSpec): { ref: (el: HTMLElement | null) => void; drag: DragShown | null } {
  const s = useRef(spec);
  s.current = spec;
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [drag, setDrag] = useState<DragShown | null>(null);
  const ref = useCallback((x: HTMLElement | null) => setEl(x), []);
  useEffect(() => {
    if (!el) return;
    let hover = el.matches(':hover'), down: { id: number; clientX: number; clientY: number; u: number; mode: Tool; lastX: number; lastY: number } | null = null;
    let lastPoint: number | null = null;
    const along = (e: { clientX: number; clientY: number }) => (s.current.axis === 'x' ? e.clientX : e.clientY);
    const across = (e: { clientX: number; clientY: number }) => (s.current.axis === 'x' ? e.clientY : e.clientX);
    const count = (k: string) => countUse(`${s.current.name ?? 'chart'}.${k}`);
    const wheel = (e: WheelEvent) => {
      const c = s.current;
      const zoomIt = wheelZooms(e) || (c.tool === 'zoom' && !e.shiftKey);
      if (zoomIt) {
        e.preventDefault(); // (also keeps Ctrl+wheel from zooming the whole page)
        count(wheelZooms(e) ? 'key.zoom+wheel' : 'tool.zoom+wheel');
        if (c.onValueZoom && c.valueZone?.(e.target, e.clientX, e.clientY)) { c.onValueZoom(wheelFactor(e.deltaY), c.valueAt?.(e.clientX, e.clientY)); return; }
        // RC6 6 axis_keys = screen: the zoom key zooms the screen's horizontal axis — on ④ (main axis up) that is the values
        if (c.onValueZoom && c.axis === 'y' && wheelZooms(e) && interaction().axis_keys === 'screen') { c.onValueZoom(wheelFactor(e.deltaY), c.valueAt?.(e.clientX, e.clientY)); return; }
        c.setRange(zoomAt(c.range, c.full, c.unitAt(e.clientX, e.clientY), wheelFactor(e.deltaY), c.minSpan));
        return;
      }
      if (e.shiftKey && c.onValueZoom) {  // RC6 1: Shift + wheel = the value axis of the row under the mouse, about the mouse
        e.preventDefault(); // (a Windows browser gives Shift + wheel as deltaX: either way it is the value zoom)
        count('key.shift+wheel');
        const d = e.deltaY || e.deltaX;
        if (d) c.onValueZoom(wheelFactor(d), c.valueAt?.(e.clientX, e.clientY));
        return;
      }
      if (e.shiftKey || (e.deltaX && !e.deltaY)) {  // a chart without a value zoom: Shift + wheel pans; a sideways swipe pans
        e.preventDefault();
        count(e.shiftKey ? 'key.shift+wheel' : 'wheel.sideways');
        const d = e.deltaX || e.deltaY;
        c.setRange(panBy(c.range, c.full, (c.axis === 'y' ? -1 : 1) * wheelPan(c.range, c.full, d), c.minSpan));
      }
      // a plain wheel: the page scrolls
    };
    const pdown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 1) return;
      const c = s.current;
      if (c.valueZone?.(e.target, e.clientX, e.clientY)) return; // the value axis' zone: no drag (its own wheel)
      if (e.target instanceof Element && e.target.closest('[data-nav-skip]')) return; // a link inside the chart (a column title …)
      const mode: Tool = e.button === 1 || spaceHeld ? 'pan' : zoomHeld(e) ? 'zoom' : e.shiftKey ? 'select' : c.tool;
      if (e.button === 1) e.preventDefault();
      down = { id: e.pointerId, clientX: e.clientX, clientY: e.clientY, u: c.unitAt(e.clientX, e.clientY), mode, lastX: e.clientX, lastY: e.clientY };
      try { el.setPointerCapture(e.pointerId); } catch { /* the drag still ends on pointerup */ }
    };
    const pmove = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const c = s.current;
      if (down.mode === 'pan') {
        const du = c.unitAt(down.lastX, down.lastY) - c.unitAt(e.clientX, e.clientY);
        if (du) c.setRange(panBy(c.range, c.full, du, c.minSpan));
        if (c.onValuePan) c.onValuePan(across(e) - across({ clientX: down.lastX, clientY: down.lastY }));
        down.lastX = e.clientX; down.lastY = e.clientY;
        return;
      }
      if (Math.abs(along(e) - along(down)) > 4) setDrag({ a: down.u, b: c.unitAt(e.clientX, e.clientY), mode: down.mode });
    };
    const pup = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const c = s.current, d = down;
      down = null;
      setDrag(null);
      try { el.releasePointerCapture(e.pointerId); } catch { /* released */ }
      const u = c.unitAt(e.clientX, e.clientY);
      const moved = Math.abs(along(e) - along(d)) > 4 || (d.mode === 'pan' && Math.abs(across(e) - across(d)) > 4);
      const [a, b] = [Math.min(d.u, u), Math.max(d.u, u)];
      if (moved) {
        count(`drag.${d.mode}`);
        if (d.mode === 'zoom') c.setRange(clampRange([a, b], c.full, c.minSpan));
        else if (d.mode === 'select') c.onSpan?.(a, b);
        else if (d.mode === 'bar') c.onOpenSpan?.(a, b);
        return;
      }
      if (d.mode === 'pan' && (e.button === 1 || spaceHeld)) return;
      if (e.shiftKey && lastPoint != null) { count('key.shift+click'); c.onSpan?.(Math.min(lastPoint, u), Math.max(lastPoint, u)); return; }
      if (d.mode === 'zoom') { count('click.zoom'); c.setRange(zoomAt(c.range, c.full, u, 0.5, c.minSpan)); return; }
      if (d.mode === 'bar') { count('click.bar'); c.onOpen?.(u); return; }
      lastPoint = u;
      c.onPoint?.(u); // selected at once; the same point again stays selected (no toggle: no clash with a double click)
    };
    const dbl = (e: MouseEvent) => {
      const c = s.current;
      if (c.valueZone?.(e.target, e.clientX, e.clientY)) return;
      count('click.double');
      c.onOpen?.(c.unitAt(e.clientX, e.clientY));
    };
    const key = (e: KeyboardEvent) => {
      if (!hover && !el.contains(document.activeElement)) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      const c = s.current;
      const back = c.axis === 'x' ? 'ArrowLeft' : 'ArrowDown', fwd = c.axis === 'x' ? 'ArrowRight' : 'ArrowUp';
      if (e.key === ' ') { e.preventDefault(); return; } // Space + drag pans; the page does not scroll
      if (e.key === 'Escape') { count('key.esc'); c.onClear?.(); c.setTool('pan'); return; }
      if (e.key === 'Home') { e.preventDefault(); count('key.home'); c.setRange(null); return; }
      if ((e.key === back || e.key === fwd) && c.onStep) { e.preventDefault(); count('key.arrow'); c.onStep(e.key === fwd ? 1 : -1); }
    };
    const enter = () => { hover = true; };
    const leave = () => { hover = false; };
    const aux = (e: MouseEvent) => { if (e.button === 1) e.preventDefault(); }; // no auto-scroll on a middle click
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('pointerdown', pdown);
    el.addEventListener('pointermove', pmove);
    el.addEventListener('pointerup', pup);
    el.addEventListener('pointercancel', pup);
    el.addEventListener('dblclick', dbl);
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('mousedown', aux);
    window.addEventListener('keydown', key);
    return () => {
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('pointerdown', pdown);
      el.removeEventListener('pointermove', pmove);
      el.removeEventListener('pointerup', pup);
      el.removeEventListener('pointercancel', pup);
      el.removeEventListener('dblclick', dbl);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('mousedown', aux);
      window.removeEventListener('keydown', key);
    };
  }, [el]);
  return { ref, drag };
}

/** The tool a held key stands for (its button lights while held, 2.3): zoom key → 확대·축소, Shift → 구간 선택, Space → 이동. */
export function useHeldTool(): Tool | null {
  const [held, setHeld] = useState<Tool | null>(null);
  useEffect(() => {
    const zk = zoomKey() === 'meta' ? 'Meta' : 'Control';
    const of = (e: KeyboardEvent): Tool | null => (e.type === 'keyup' ? null
      : e.key === zk ? 'zoom' : e.key === 'Shift' ? 'select' : e.key === ' ' && !(e.target instanceof HTMLInputElement) ? 'pan' : null);
    const on = (e: KeyboardEvent) => { const t = of(e); if (e.type === 'keydown' && t) setHeld(t); if (e.type === 'keyup') setHeld(null); };
    const off = () => setHeld(null);
    window.addEventListener('keydown', on); window.addEventListener('keyup', on); window.addEventListener('blur', off);
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', on); window.removeEventListener('blur', off); };
  }, []);
  return held;
}
