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
import { detailOnDouble } from '../shell/detailState';
import { shellMode } from './shellMode';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clampRange, panBy, type Range, wheelFactor, wheelPan, zoomAt } from './chartNav';
import { countUse, interaction, type Tool, wheelZooms, zoomHeld, zoomKey } from './interaction';

export interface NavSpec {
  axis: 'x' | 'y'; // the main axis on the screen (③ bars across, ④ layers up)
  full: Range; // the whole main range (units)
  range: Range | null; // the zoomed window (null = the whole)
  setRange: (r: Range | null) => void;
  unitAt: (clientX: number, clientY: number) => number; // a pointer → main-axis units
  /** 검토 S8-8 R-4: a pan along the main axis given in pixels (the chart moves its own window — e.g. the FP run's time axis, where
   *  the units are not even in pixels); none: the range moved by the units under the pointer, as before. */
  panPx?: (dPx: number) => void;
  /** R-3: '구간으로 확대' done by the chart itself (its span in its own columns — the FP run's); none: the range set to the drag's units. */
  onSpanZoom?: () => void;
  /** R-3: the chart's span IS its range (④ 층 프로파일 — the drag already shows only the span): no '구간으로 확대' there. */
  spanIsRange?: boolean;
  minSpan?: number;
  tool: Tool;
  setTool: (t: Tool) => void;
  onPoint?: (u: number) => void; // a click: select that point
  onOpen?: (u: number) => void; // a double click / [Bar 보기] click
  onEnter?: (u: number) => void; // Enter on the point chosen (a 2판 window — U-43: the double click is the detail pane there; none: the old rule)
  // review S4-23 (나) · U-80: a 2판 window does UI_02's keys (given only there — the old frame keeps its keys, U-86)
  onLayer?: (dir: -1 | 1, big: boolean) => void; // ↑ ↓ the chosen layer ± 1 (Shift ± 10) — B-20
  onSpanStep?: (dir: -1 | 1) => void; // Shift + ← → the span one step wider or narrower from the point — B-19
  onHomeAll?: () => void; // Home: both axes back — B-22 (Ctrl + A — B-23 — is the frame's: core/app/keys)
  onSpan?: (a: number, b: number) => void; // [구간 선택]
  onOpenSpan?: (a: number, b: number) => void; // [Bar 보기] drag
  onStep?: (dir: -1 | 1, shift?: boolean) => void; // ← → (↑ ↓ on a vertical main axis) when the chart has no onNudge (shift: B-20's ± 10)
  onNudge?: (dir: -1 | 1, big: boolean) => void; // RC6 1: ← → the chosen point a layer; with the zoom key a bar
  hasSelection?: () => boolean; // Esc: a selection is let go first, then the tool goes back to [선택]
  onContext?: (u: number, clientX: number, clientY: number, target: EventTarget | null) => boolean; // RC6 3 a right click (true = handled: no browser menu)
  onMenuKey?: () => void; // the menu key · Shift + F10: the menu of the selection
  onCopy?: () => void; // the zoom key + C: the selection's values (tab separated)
  onClear?: () => void; // Esc
  valueZone?: (target: EventTarget | null, clientX: number, clientY: number) => boolean; // the value axis' names · ticks
  onValueZoom?: (factor: number, at?: number) => void; // at = the value under the pointer (the zoom's centre)
  valueAt?: (clientX: number, clientY: number) => number; // a pointer → the value axis' units (RC6 1: Shift + wheel about the mouse)
  onValuePan?: (dPx: number) => void; // [이동] drag across the main axis
  name?: string; // for the use counts ("fprun", "fpwin" …)
}

export interface DragShown { a: number; b: number; mode: Tool }
export { last as lastPointer };

let spaceHeld = false;
let active: HTMLElement | null = null; // the chart the pointer is in (entered, not left)
let last: { x: number; y: number } | null = null; // the pointer's last place on the page (any element)
if (typeof window !== 'undefined') window.addEventListener('pointermove', (e) => { last = { x: e.clientX, y: e.clientY }; }, { capture: true, passive: true });
/** The chart under the mouse now (by the pointer's last place — enter / leave events miss a re-drawn chart). */
const under = (el: HTMLElement) => { if (active === el) return true; if (!last) return false; const r = el.getBoundingClientRect(); return last.x >= r.left && last.x <= r.right && last.y >= r.top && last.y <= r.bottom; };
const keysHeld = { zoom: false, shift: false };
// 검토 S8-8 R-3 (field 12/15 — '구간 선택 확대' was lost moving to 2판): every chart that picks a span here can zoom to it — the
// command '고른 구간으로 확대' (Z · the ribbon's 보기 · the search) asks the chart under the pointer (else the one used last) and a
// small [⤢ 확대] stands at the span's end right after the drag (gone on Esc · a press elsewhere · its own press).
const spans = new Map<HTMLElement, { span: () => [number, number] | null; zoom: () => void }>();
let lastUsed: HTMLElement | null = null;
const spanChart = () => { const a = active && spans.get(active)?.span() ? active : null; return a ?? (lastUsed && spans.get(lastUsed)?.span() ? lastUsed : null); };
/** A chart (under the pointer, else the one used last) has a span chosen by its own drag. */
export const spanZoomReady = (): boolean => !!spanChart();
/** Zoom that chart to its span (false: none). */
export function spanZoomNow(): boolean { const el = spanChart(); if (!el) return false; spans.get(el)!.zoom(); return true; }
let zoomBtn: HTMLButtonElement | null = null;
const dropZoomBtn = () => { zoomBtn?.remove(); zoomBtn = null; };
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => { if (zoomBtn && e.target !== zoomBtn) dropZoomBtn(); }, { capture: true });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') dropZoomBtn(); });
}
function showZoomBtn(x: number, y: number, run: () => void) {
  dropZoomBtn();
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn sm span-zoom-btn'; b.dataset.testid = 'span-zoom-btn'; b.textContent = '⤢ 확대'; b.title = '고른 구간으로 확대 (Z)';
  Object.assign(b.style, { position: 'fixed', left: `${Math.min(window.innerWidth - 80, x + 8)}px`, top: `${Math.max(4, y - 30)}px`, zIndex: '70' });
  b.addEventListener('click', () => { dropZoomBtn(); run(); });
  document.body.appendChild(b); zoomBtn = b;
}
type Mode = Tool | 'shiftpan';
if (typeof window !== 'undefined') {
  // RC6 1: a zoom-key wheel never zooms the whole page over the analysis screens (③ ④ and their windows, data-zoom-guard) —
  // also between the charts and over the tool rows; the browser's zoom is Ctrl + + / − there
  window.addEventListener('wheel', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.target instanceof Element && e.target.closest('[data-zoom-guard]')) e.preventDefault();
  }, { passive: false });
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
    let down: { id: number; clientX: number; clientY: number; u: number; mode: Mode; lastX: number; lastY: number; lock: 'main' | 'value' | null; moved: boolean } | null = null;
    let zoomOutUntil = 0;
    if (el.matches(':hover')) active = el;
    let lastPoint: number | null = null, lastPointAt = 0;
    let span: [number, number] | null = null; // (R-3: the span this chart's own drag chose — what '구간으로 확대' zooms to)
    const zoomSpan = () => { const c = s.current; if (!span) return; count('span.zoom'); if (c.onSpanZoom) c.onSpanZoom(); else c.setRange(clampRange([span[0], span[1]], c.full, c.minSpan)); };
    spans.set(el, { span: () => span, zoom: zoomSpan });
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
        if (e.deltaY > 0) { zoomOutUntil = Date.now() + 300; cursor(); setTimeout(cursor, 320); }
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
    // RC6 1 (조작 2판): left drag = the tool (선택 → a span, 이동 → pan, 확대·축소 → zoom to the span); the zoom key + drag =
    // zoom; Shift + drag = pan, locked at 8 px to its direction (along the main axis = the main range, across = that row's
    // values); Space + drag · the middle button = pan; a click (under 4 px) = select that point, Shift + click = a span
    const pdown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 1) return;
      const c = s.current;
      if (c.valueZone?.(e.target, e.clientX, e.clientY)) return; // the value axis' zone: no drag (its own wheel)
      if (e.target instanceof Element && e.target.closest('[data-nav-skip]')) return; // a link inside the chart (a column title …)
      const mode: Mode = e.button === 1 || spaceHeld ? 'pan' : zoomHeld(e) ? 'zoom' : e.shiftKey ? 'shiftpan' : c.tool;
      if (e.button === 1) e.preventDefault();
      down = { id: e.pointerId, clientX: e.clientX, clientY: e.clientY, u: c.unitAt(e.clientX, e.clientY), mode, lastX: e.clientX, lastY: e.clientY, lock: null, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch { /* the drag still ends on pointerup */ }
      cursor();
    };
    const pmove = (e: PointerEvent) => {
      last = { x: e.clientX, y: e.clientY };
      active = el;
      if (!down || e.pointerId !== down.id) return;
      const c = s.current;
      if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 4) down.moved = true;
      if (down.mode === 'shiftpan' && !down.lock) {  // the direction at 8 px, kept until the button is let go
        const da = Math.abs(along(e) - along(down)), dx = Math.abs(across(e) - across(down));
        if (Math.max(da, dx) < 8) return;
        down.lock = da >= dx ? 'main' : 'value';
      }
      if (down.mode === 'pan' || down.mode === 'shiftpan') {
        if (down.mode === 'pan' || down.lock === 'main') {
          if (c.panPx) { const dp = along(e) - along({ clientX: down.lastX, clientY: down.lastY }); if (dp) c.panPx(dp); } else {
          const du = c.unitAt(down.lastX, down.lastY) - c.unitAt(e.clientX, e.clientY);
          if (du) c.setRange(panBy(c.range, c.full, du, c.minSpan)); }
        }
        if (c.onValuePan && (down.mode === 'pan' || down.lock === 'value')) c.onValuePan(across(e) - across({ clientX: down.lastX, clientY: down.lastY }));
        down.lastX = e.clientX; down.lastY = e.clientY;
        return;
      }
      if (Math.abs(along(e) - along(down)) > 4) setDrag({ a: down.u, b: c.unitAt(e.clientX, e.clientY), mode: down.mode === 'zoom' ? 'zoom' : 'select' });
    };
    const pup = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const c = s.current, d = down;
      down = null;
      setDrag(null);
      try { el.releasePointerCapture(e.pointerId); } catch { /* released */ }
      cursor();
      const u = c.unitAt(e.clientX, e.clientY);
      const [a, b] = [Math.min(d.u, u), Math.max(d.u, u)];
      if (d.moved && Math.abs(along(e) - along(d)) > 4 && (d.mode === 'zoom' || d.mode === 'select')) {
        count(`drag.${d.mode}`);
        if (d.mode === 'zoom') c.setRange(clampRange([a, b], c.full, c.minSpan));
        else if (c.onSpan) { c.onSpan(a, b); if (!c.spanIsRange) { span = [a, b]; lastUsed = el; showZoomBtn(e.clientX, e.clientY, zoomSpan); } }
        return;
      }
      if (d.moved) { count(`drag.${d.mode}`); return; } // a pan
      if (d.mode === 'pan' && (e.button === 1 || spaceHeld)) return;
      if (e.shiftKey && lastPoint != null) { count('key.shift+click'); if (c.onSpan) { c.onSpan(Math.min(lastPoint, u), Math.max(lastPoint, u)); if (!c.spanIsRange) { span = [Math.min(lastPoint, u), Math.max(lastPoint, u)]; lastUsed = el; } } return; }
      if (d.mode === 'zoom' && c.tool === 'zoom' && !zoomHeld(e)) { count('click.zoom'); c.setRange(zoomAt(c.range, c.full, u, 0.5, c.minSpan)); return; }
      lastPoint = u; lastPointAt = Date.now(); span = null; // (a point: the span let go)
      c.onPoint?.(u); // selected at once; the same point again stays selected (no toggle: no clash with a double click)
    };
    const ctx = (e: MouseEvent) => {  // RC6 3: on the chart only (text and inputs keep the browser's menu)
      const c = s.current;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (c.onContext?.(c.unitAt(e.clientX, e.clientY), e.clientX, e.clientY, e.target)) e.preventDefault();
    };
    const dbl = (e: MouseEvent) => {
      const c = s.current;
      if (c.valueZone?.(e.target, e.clientX, e.clientY)) return;
      count('click.double');
      if (detailOnDouble()) return; // v0.7.0 U-43: the new frame's double click = the detail window; ④ is Enter (below)
      // (RC7 묶음 7 B9: the point its own clicks just chose — the double click's position could map a few columns off, so
      // ④ opened another layer than the one shown)
      c.onOpen?.(lastPoint != null && Date.now() - lastPointAt < 800 ? lastPoint : c.unitAt(e.clientX, e.clientY));
    };
    // keys: the chart under the mouse (or the one holding the focus) takes them — RC6 1
    const key = (e: KeyboardEvent) => {
      if (!under(el) && !el.contains(document.activeElement)) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      const c = s.current;
      const back = c.axis === 'x' ? 'ArrowLeft' : 'ArrowDown', fwd = c.axis === 'x' ? 'ArrowRight' : 'ArrowUp';
      if (e.key === ' ') { e.preventDefault(); return; } // Space + drag pans; the page does not scroll
      if ((e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) && c.onMenuKey) { e.preventDefault(); count('key.menu'); c.onMenuKey(); return; }
      if ((e.key === 'c' || e.key === 'C') && zoomHeld(e) && c.onCopy && !window.getSelection()?.toString()) { e.preventDefault(); count('key.copy'); c.onCopy(); return; }
      if (e.key === 'Escape' && down) {  // (RC7 묶음 7 T-4: Esc while dragging drops the drag — letting go makes no span)
        count('key.esc.drag');
        if (el.hasPointerCapture?.(down.id)) el.releasePointerCapture(down.id);
        down = null; setDrag(null); cursor();
        return;
      }
      if (e.key === 'Escape') {  // one step a press: the selection, then the tool back to [선택] (a menu closes itself first)
        count('key.esc');
        span = null;
        if (c.hasSelection?.()) c.onClear?.(); else { c.onClear?.(); c.setTool('select'); }
        return;
      }
      if (e.key === 'Home' && c.onHomeAll) { e.preventDefault(); count('key.home'); c.onHomeAll(); return; }
      if (e.key === 'Home') { e.preventDefault(); count('key.home'); c.setRange(null); return; }
      if (c.axis === 'x' && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && c.onLayer) { e.preventDefault(); count('key.updown'); c.onLayer(e.key === 'ArrowUp' ? 1 : -1, e.shiftKey); return; }
      if ((e.key === back || e.key === fwd) && e.shiftKey && c.onSpanStep) { e.preventDefault(); count('key.shift+arrow'); c.onSpanStep(e.key === fwd ? 1 : -1); return; }
      // v0.7.0 U-43: Enter = Bar 분석 on the point chosen (the new frame; the old one had the double click for it)
      if (e.key === 'Enter' && lastPoint != null && (c.onEnter || (shellMode() === 'new' && c.onOpen))) { e.preventDefault(); count('key.enter'); (c.onEnter ?? c.onOpen)!(lastPoint); return; }
      if (e.key === back || e.key === fwd) {
        const dir = e.key === fwd ? 1 : -1, big = zoomHeld(e);
        if (c.onNudge) { e.preventDefault(); count(big ? 'key.zoom+arrow' : 'key.arrow'); c.onNudge(dir, big); return; } // (⌘ + ← on a Mac would go back a page)
        if (c.onStep) { e.preventDefault(); count('key.arrow'); c.onStep(dir, e.shiftKey); }
      }
    };
    // the pointer's look (RC6 1): the tool, the zoom key (magnifier), Shift (hand), a zoom-out wheel (magnifier −) for 0.3 s
    const cursor = () => {
      const c = s.current;
      if (down) { el.style.cursor = down.mode === 'pan' || down.mode === 'shiftpan' ? 'grabbing' : ''; if (el.style.cursor) return; }
      el.style.cursor = zoomOutUntil > Date.now() ? 'zoom-out' : keysHeld.zoom ? 'zoom-in' : keysHeld.shift ? 'grab'
        : c.tool === 'pan' ? 'grab' : c.tool === 'zoom' ? 'zoom-in' : 'crosshair';
    };
    const keyLook = (e: KeyboardEvent) => {
      keysHeld.zoom = zoomKey() === 'meta' ? e.metaKey : e.ctrlKey;
      keysHeld.shift = e.shiftKey;
      if (under(el)) cursor();
    };
    const enter = () => { active = el; cursor(); };
    const leave = () => { if (active === el) active = null; };
    const aux = (e: MouseEvent) => { if (e.button === 1) e.preventDefault(); }; // no auto-scroll on a middle click
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('pointerdown', pdown);
    el.addEventListener('pointermove', pmove);
    el.addEventListener('pointerup', pup);
    el.addEventListener('pointercancel', pup);
    el.addEventListener('dblclick', dbl);
    el.addEventListener('contextmenu', ctx);
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('mousedown', aux);
    window.addEventListener('keydown', key);
    window.addEventListener('keydown', keyLook);
    window.addEventListener('keyup', keyLook);
    cursor();
    return () => {
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('pointerdown', pdown);
      el.removeEventListener('pointermove', pmove);
      el.removeEventListener('pointerup', pup);
      el.removeEventListener('pointercancel', pup);
      el.removeEventListener('dblclick', dbl);
      el.removeEventListener('contextmenu', ctx);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('mousedown', aux);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keydown', keyLook);
      window.removeEventListener('keyup', keyLook);
      if (active === el) active = null;
      spans.delete(el); if (lastUsed === el) lastUsed = null;
    };
  }, [el]);
  return { ref, drag };
}

/** The tool a held key stands for (its button lights while held, 2.3): zoom key → 확대·축소, Shift · Space → 이동 (RC6 1). */
export function useHeldTool(): Tool | null {
  const [held, setHeld] = useState<Tool | null>(null);
  useEffect(() => {
    const zk = zoomKey() === 'meta' ? 'Meta' : 'Control';
    const of = (e: KeyboardEvent): Tool | null => (e.type === 'keyup' ? null
      : e.key === zk ? 'zoom' : e.key === 'Shift' || (e.key === ' ' && !(e.target instanceof HTMLInputElement)) ? 'pan' : null); // RC6 1: Shift + drag = 이동
    const on = (e: KeyboardEvent) => { const t = of(e); if (e.type === 'keydown' && t) setHeld(t); if (e.type === 'keyup') setHeld(null); };
    const off = () => setHeld(null);
    window.addEventListener('keydown', on); window.addEventListener('keyup', on); window.addEventListener('blur', off);
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', on); window.removeEventListener('blur', off); };
  }, []);
  return held;
}
