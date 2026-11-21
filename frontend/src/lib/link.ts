// RC6 MULTIWINDOW 2 연동 상태 — the windows of this browser (the main window, ③'s separate · floating windows, ④'s FP
// windows) share three layers, sent by how often they change:
//   가리킴 (pointer)  the bar · layer under the mouse and the 재생 위치 — many times a second; kept OUT of the React
//                     state (4.1): only the marks layer of each chart listens (subscribePointer) and draws it
//   보기 (view)       parity · zoom · axis mode — when the person acts; each window redraws from the data it has
//   맥락 (context)    dataset · equipment · rolls — rarely; only the main window decides (the others ask, mainLink)
//   선택 (selection)  RC7 2-1: the one chosen roll · bar · layer · span, whichever view or window chose it — every view
//                     reads this one and writes it on the person's own act only (a view never writes back what it got).
//                     RC8 묶음 A (U-8 · U-27): with it "what is looked at" — the dataset, equipment · model, the chosen
//                     rolls (one set for ② ③ ④ ⑤ and the animation) and the value kind; kept for this browser tab, so the
//                     menu and back · forward open the same rolls and bar
// Each message carries this window's id and a sequence number: a window never takes back its own, a late one never
// overwrites a newer one (2.1). 🔗 off = this window gives and takes nothing; 📌 = its zoom and rolls stay (2.4).
// A BroadcastChannel: this browser only, no server.
import { useEffect, useSyncExternalStore } from 'react';
import { currentDataset } from '../api';
import { useUI } from '../store';

export const WIN_ID = Math.random().toString(36).slice(2, 10);
const CH = 'r2r-link';
const ch = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CH);
let seq = 0;

// ---- 🔗 · 📌 of this window ---------------------------------------------------------------------------------------
let linked = true, pinned = false;
const flagSubs = new Set<() => void>();
export const linkFlags = () => ({ linked, pinned });
export function setLinked(v: boolean): void { const was = linked; linked = v; flagSubs.forEach((f) => f()); if (v && !was) hello(); } // (linked again: catch up — RB7)
export function setPinned(v: boolean): void { pinned = v; flagSubs.forEach((f) => f()); }
export function subscribeFlags(f: () => void): () => void { flagSubs.add(f); return () => { flagSubs.delete(f); }; }

// ---- 가리킴 ----------------------------------------------------------------------------------------------------------
/** The bar (uid) and layer under the mouse in some window (layer null = the bar as a whole); `play` = the 재생 위치. */
export interface Pointer { uid: string | null; layer: number | null; from: string; play?: { uid: string; layer: number } | null }
let pointer: Pointer = { uid: null, layer: null, from: WIN_ID, play: null };
const ptrSubs = new Set<(p: Pointer) => void>();
let lastIn = new Map<string, number>(); // the newest sequence number taken from each window
export const getPointer = (): Pointer => pointer;
export function subscribePointer(f: (p: Pointer) => void): () => void { ptrSubs.add(f); return () => { ptrSubs.delete(f); }; }

// one send per screen update: the newest only (2.1 "밀리면 마지막 것만")
let outPtr: Pointer | null = null, rafOn = false;
const flush = () => {
  rafOn = false;
  if (!outPtr || !ch || !linked) { outPtr = null; return; }
  ch.postMessage({ t: 'ptr', from: WIN_ID, seq: ++seq, p: { uid: outPtr.uid, layer: outPtr.layer, play: outPtr.play ?? null } });
  outPtr = null;
};
const deliver = (p: Pointer) => { pointer = p; ptrSubs.forEach((f) => f(p)); };
/** Send what waits for the next frame now — a closing window draws no next frame (RC6 ANIMATION 10.1 #21). */
export function flushNow(): void { flush(); }

/** This window's mouse: the bar · layer it points at (null = left the chart). Shown here at once, sent to the others
 *  once per frame. */
export function setPointer(uid: string | null, layer: number | null = null): void {
  if (pointer.uid === uid && pointer.layer === layer && pointer.from === WIN_ID) return;
  const p: Pointer = { uid, layer, from: WIN_ID, play: pointer.play ?? null };
  deliver(p);
  outPtr = p;
  if (!rafOn) { rafOn = true; (typeof requestAnimationFrame === 'undefined' ? (f: () => void) => setTimeout(f, 16) : requestAnimationFrame)(flush); }
}
/** The animation's 재생 위치 (RC6 ANIMATION · MULTIWINDOW 2.3) — the same layer as the pointer; null = stopped. */
export function setPlayhead(play: { uid: string; layer: number } | null): void {
  const p: Pointer = { ...pointer, from: WIN_ID, play };
  deliver(p);
  outPtr = p;
  if (!rafOn) { rafOn = true; (typeof requestAnimationFrame === 'undefined' ? (f: () => void) => setTimeout(f, 16) : requestAnimationFrame)(flush); }
}

// ---- 선택 (RC7 2-1 · 2-3 · 2-4) -------------------------------------------------------------------------------------------
/** A span: a bar range (first · last uid) and/or a layer range; either may be absent. `ends`: over several bars, the first
 *  bar's first layer and the last bar's last layer (RC7 묶음 7 B30 — without it the other windows took the whole bars). */
export interface SelSpan { bars: [string, string] | null; layers: [number, number] | null; ends?: [number, number] | null }
/** The selection: `n` counts this window's own choices, `at` orders the windows' (the later act wins, also when the
 *  same thing is chosen again — 2-4). */
export interface Selection {
  roll: string | null; uid: string | null; layer: number | null; span: SelSpan | null; from: string; at: number; n: number;
  /** RC8 묶음 A: the set looked at — dataset, equipment · model, the chosen rolls (null = none chosen), the value kind
   *  ('raw' | 'actual' | 'rel' — U-27: ③ ↔ ④ keep it) */
  ds?: string | null; eq?: string | null; product?: string | null; rolls?: string[] | null; value?: string | null;
}
const NO_SEL: Selection = { roll: null, uid: null, layer: null, span: null, from: '', at: 0, n: 0 };
const KEEP = 'r2r.sel'; // (this browser tab: sessionStorage — a reload, the menu and back · forward find it)
const ss = (): Storage | null => { try { return typeof window === 'undefined' ? null : window.sessionStorage; } catch { return null; } };
function kept(): Selection {
  try { const v = JSON.parse(ss()?.getItem(KEEP) ?? 'null') as Selection | null; return v && typeof v === 'object' ? { ...v, from: '', n: 0 } : NO_SEL; } catch { return NO_SEL; }
}
let selection: Selection = kept(), selN = 0, lastAt = selection.at || 0;
const selSubs = new Set<() => void>();
export const getSelection = (): Selection => selection;
export function subscribeSelection(f: () => void): () => void { selSubs.add(f); return () => { selSubs.delete(f); }; }
/** React: the selection (re-renders on every choice, here or in another window). */
export const useSelection = (): Selection => useSyncExternalStore(subscribeSelection, getSelection);
const setSel = (s: Selection) => {
  selection = s;
  try { ss()?.setItem(KEEP, JSON.stringify(s)); } catch { /* not kept */ }
  selSubs.forEach((f) => f());
};
/** The set looked at, for this dataset (null when it belongs to another dataset or none was chosen). */
export function lookedAt(ds: string | null = currentDataset()): { eq: string; product: string | null; rolls: string[]; uid: string | null; layer: number | null; value: string | null } | null {
  const s = selection;
  if (!s.eq || (s.ds && ds && s.ds !== ds)) return null;
  return { eq: s.eq, product: s.product ?? null, rolls: s.rolls ?? [], uid: s.uid, layer: s.layer, value: s.value ?? null };
}
/** The person chose in this window. A value left out stays; a new bar without a layer or span clears them (the old
 *  layer belonged to the other bar) — the same bar again keeps them (2-3: a chart that cannot draw layers passes the
 *  bar on and keeps what it got). Sent to the other windows at once (a choice is rare, unlike the pointer). */
export function choose(c: { roll?: string | null; uid?: string | null; layer?: number | null; span?: SelSpan | null;
  eq?: string | null; product?: string | null; rolls?: string[] | null; value?: string | null }): void {
  const same = c.uid === undefined || c.uid === selection.uid;
  const at = Math.max(Date.now(), lastAt + 1); // (two choices in one millisecond: still in order)
  lastAt = at;
  const ds = currentDataset();
  const otherDs = !!selection.ds && !!ds && selection.ds !== ds;
  // a bar's uid names its equipment · model ('EQ|MODEL|time|Bar|S'): the set follows a bar chosen elsewhere
  const parts = c.uid ? c.uid.split('|') : null;
  const eq = c.eq !== undefined ? c.eq : parts && parts.length >= 2 ? parts[0] : otherDs ? null : selection.eq ?? null;
  const product = c.product !== undefined ? c.product : parts && parts.length >= 2 ? parts[1] : otherDs ? null : selection.product ?? null;
  const moved = eq !== (otherDs ? null : selection.eq ?? null) || (product ?? null) !== (otherDs ? null : selection.product ?? null);
  const s: Selection = {
    roll: c.roll !== undefined ? c.roll : selection.roll,
    uid: c.uid !== undefined ? c.uid : selection.uid,
    layer: c.layer !== undefined ? c.layer : same ? selection.layer : null,
    span: c.span !== undefined ? c.span : same || keepSpan ? selection.span : null,
    from: WIN_ID, at, n: ++selN,
    ds, eq, product,
    // (another equipment · model: its own rolls — the old set was of the other one)
    rolls: c.rolls !== undefined ? c.rolls : moved ? null : selection.rolls ?? null,
    value: c.value !== undefined ? c.value : selection.value ?? null,
  };
  setSel(s);
  if (ch && linked) ch.postMessage({ t: 'sel', from: WIN_ID, seq: ++seq, s });
}
/** RC8 묶음 B (U-7): the next choice of another bar keeps the span (a click inside the span of a bar chart). */
let keepSpan = false;
export function keepSpanNext(): void { keepSpan = true; queueMicrotask(() => { keepSpan = false; }); }
/** RC8 묶음 B (U-7): a bar chart's own span (first · last bar) kept the same as the one selection's — set or let go in any
 *  view or window; the returned function lets it go here and everywhere (Esc · a right click outside it). */
export function useSpanFollow(span: [string, string] | null, setSpan: (s: [string, string] | null) => void): () => void {
  // (RC8 5장 S-B1: a tab opened after the span was drawn elsewhere shows it too — it followed only later changes)
  useEffect(() => { const bars = selection.span?.bars; if (bars && !span) setSpan(bars); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => subscribeSelection(() => {
    const bars = selection.span?.bars ?? null;
    if (!bars) { if (span) setSpan(null); return; }
    if (!span || span[0] !== bars[0] || span[1] !== bars[1]) setSpan(bars);
  }), [span?.[0], span?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return () => { setSpan(null); if (selection.span) choose({ span: null }); };
}
/** Let go of the selection here and everywhere (Esc · [해제]). */
export function clearSelection(): void { choose({ roll: selection.roll, uid: null, layer: null, span: null }); }
function takeSel(s: Selection) {
  if (s.at < selection.at || (s.at === selection.at && s.from <= selection.from)) return; // (the later act wins; a tie: one order for all)
  lastAt = Math.max(lastAt, s.at);
  setSel(s);
}

// ---- 보기 --------------------------------------------------------------------------------------------------------------
const VIEW_KEYS = ['parity', 'paritySplit', 'rollZoom', 'rollAxisMode', 'rtCond', 'rtFocus', 'animState'] as const; // (rtCond: RC6 4-3 the analysis condition · rtFocus: 4-6 the stressed item)
type ViewKey = typeof VIEW_KEYS[number];
const PIN_KEYS: ReadonlySet<ViewKey> = new Set(['rollZoom']); // 📌: the zoom stays (the rolls: fprunCtx, mainLink)
let applying = false;
let zoomTimer: ReturnType<typeof setTimeout> | null = null, zoomOut: unknown = undefined;

function onView(keys: Partial<Record<ViewKey, unknown>>) {
  if (!ch || !linked || applying) return;
  const { rollZoom, ...rest } = keys;
  if (Object.keys(rest).length) ch.postMessage({ t: 'view', from: WIN_ID, seq: ++seq, v: rest });
  if (rollZoom !== undefined) {  // the zooming window draws at once; the others follow every 0.1 s and once at the end (2.1)
    zoomOut = rollZoom;
    if (!zoomTimer) zoomTimer = setTimeout(() => { zoomTimer = null; ch.postMessage({ t: 'view', from: WIN_ID, seq: ++seq, v: { rollZoom: zoomOut } }); }, 100);
  }
}

// ---- receiving ---------------------------------------------------------------------------------------------------------
type Msg = { t: 'ptr'; from: string; seq: number; p: Omit<Pointer, 'from'> } | { t: 'view'; from: string; seq: number; v: Partial<Record<ViewKey, unknown>> } | { t: 'hello'; from: string; seq: number }
  | { t: 'sel'; from: string; seq: number; s: Selection };

function receive(m: Msg) {
  if (!m || m.from === WIN_ID || !linked) return; // (never one's own; 🔗 off: nothing)
  if (m.t === 'hello') { // a window just opened, reloaded or linked again asks for the view now (prerelease RB7: it kept its own)
    if (ch) ch.postMessage({ t: 'view', from: WIN_ID, seq: ++seq, v: Object.fromEntries(VIEW_KEYS.map((k) => [k, useUI.getState()[k]])) });
    // (and the selection it holds — whoever made it: once the window that made it is closed, a window opened again must still
    // learn it; the act's own time and maker order the copies — RC7 묶음 7 B14)
    if (ch && selection.at) ch.postMessage({ t: 'sel', from: WIN_ID, seq: ++seq, s: selection });
    return;
  }
  if (m.t === 'sel') { takeSel(m.s); return; } // (ordered by the time of the act, not per window: lastIn is not used)
  const last = lastIn.get(m.from) ?? 0;
  if (m.seq <= last) return; // a late one never overwrites a newer one
  lastIn.set(m.from, m.seq);
  if (m.t === 'ptr') {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { pointer = { ...m.p, from: m.from }; return; } // (a hidden window does no work; it draws the last one when shown)
    deliver({ ...m.p, from: m.from });
    return;
  }
  const patch: Record<string, unknown> = {};
  for (const k of VIEW_KEYS) if (k in m.v && !(pinned && PIN_KEYS.has(k))) patch[k] = m.v[k];
  if (!Object.keys(patch).length) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { held = { ...held, ...patch }; return; } // (MULTIWINDOW 4.3: no data fetched nor drawn while hidden)
  applyView(patch);
}
let held: Record<string, unknown> | null = null; // the view changes taken while this window was hidden
function applyView(patch: Record<string, unknown>) {
  applying = true;
  try { useUI.getState().set(patch as never); } finally { applying = false; }
}

function hello() { if (ch && linked) ch.postMessage({ t: 'hello', from: WIN_ID, seq: ++seq }); }
/** Mounted once per window (App): sends this window's view changes, takes the others'. */
export function startLink(): () => void {
  if (!ch) return () => undefined;
  const on = (e: MessageEvent<Msg>) => receive(e.data);
  ch.addEventListener('message', on);
  hello();
  let prev = Object.fromEntries(VIEW_KEYS.map((k) => [k, useUI.getState()[k]])) as Record<ViewKey, unknown>;
  const unsub = useUI.subscribe((s) => {
    const changed: Partial<Record<ViewKey, unknown>> = {};
    for (const k of VIEW_KEYS) if (s[k] !== prev[k]) changed[k] = s[k];
    if (!Object.keys(changed).length) return;
    prev = Object.fromEntries(VIEW_KEYS.map((k) => [k, s[k]])) as Record<ViewKey, unknown>;
    onView(changed);
  });
  const vis = () => {  // shown again: the last view and pointer, once
    if (document.visibilityState !== 'visible') return;
    if (held) { const h = held; held = null; applyView(h); }
    deliver(pointer);
  };
  document.addEventListener('visibilitychange', vis);
  return () => { ch.removeEventListener('message', on); unsub(); document.removeEventListener('visibilitychange', vis); };
}

/** Tests: the parts without a channel. */
export const __test = { receive, held: () => held, reset: () => { held = null; lastIn = new Map(); pointer = { uid: null, layer: null, from: WIN_ID, play: null }; linked = true; pinned = false; selection = NO_SEL; lastAt = 0; } };

/** A small part that shows the pointer (a mark, a chip) — re-renders that part only, never the chart under it. */
export function usePointer<T>(pick: (p: Pointer) => T): T {
  return useSyncExternalStore((f) => subscribePointer(() => f()), () => pick(pointer), () => pick(pointer));
}
