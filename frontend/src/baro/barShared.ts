// 6단계 (Bar 분석의 창들): what each window of one bar needs — the bar asked as the FP chart asks it (the frame's question
// 'bar' — its waiting · failing the frame's words; the last answer kept while the next is asked), and the window's host of
// the moved values (barStore.MOVED): the group's layer number → its place in this bar (rc8's store speaks the place —
// PRECHECK_6 §2 ①; none when this bar has no such layer).
import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import type { BarDetail } from '../api';
import { useResult, type Question } from '../core/results';
import { keyOf, type TargetRef } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';
import { initialSetting } from '../lib/analysisSettings';
import type { BarHost } from '../lib/barHost';
import type { useUI } from '../store';
import type { Pointer, Selection } from '../lib/link';
import { useWindowHandlers } from '../core/app/handlers';
import { copyText } from '../core/platform';

export function useBarDetail(resolved: BodyProps['resolved'], win: string) {
  const ref = resolved.units[0]?.ref;
  const uid = ref?.kind === 'bar' ? ref.id : null, dataset = ref?.root ?? null;
  const target = ref?.kind === 'bar' ? `ok|whole|${keyOf(ref)}[]` : '';
  const q = useMemo<Question | null>(() => (uid && dataset ? { what: 'bar', root: dataset, target, opt: { mode: 'all' } } : null), [uid, dataset, target]);
  const r = useResult(win, q, 'sum');
  const last = useRef<{ uid: string | null; d: BarDetail | null }>({ uid: null, d: null });
  const got = (r.cell?.data ?? null) as BarDetail | null;
  if (got) last.current = { uid, d: got }; else if (last.current.uid !== uid) last.current = { uid, d: null };
  return { uid, dataset, detail: got ?? last.current.d, r };
}

const NO_SEL: Selection = { roll: null, uid: null, layer: null, span: null, from: '', at: 0, n: 0 };
type UIState = ReturnType<typeof useUI.getState>;

/** The host of the moved values for a window of one bar: `selectedLayer` — the group's layer NUMBER ↔ this bar's place (read:
 *  `indexOf` · set: `layer_idx[i]` → the group's selection) · `own`: the window's own values (read · kept by the window) · the
 *  setter made once (rc8's parts clear themselves when their setter changes) · the rest given back (the old store's still). */
/** The cause waterfall's choices — the group's, live (shown in its windows, not kept · review S6-5 §3: seen together as on rc8's
 *  Bar screen — the camera bold in the 3D · the column in the layer profiles · the what-if dashed in their margin column). */
const GROUP_LIVE = { focusCol: 'bar.focusCol', focusCam: 'bar.focusCam', whatIf: 'bar.whatIf',
  // (6단계 설명 사슬 — S6_설명사슬_설계 ②: what the chain explains · layer numbers, as rc8's)
  explain: 'bar.explain', selSeg: 'bar.selSeg', storyIndex: 'bar.storyIndex' } as const;
/** 6단계 걸음 7: the window's own values (its options where the kind has them — else the app's defaults, never the old frame's
 *  live store): the coordinates shown · the moving average's layers. */
const WIN_KEYS = ['coord', 'ma', 'offMode', 'preset', 'perspective', 'fpMode', 'fpOff', 'hiddenDash', 'gfx', 'axesMode', 'ghost'] as const;
type WinKey = (typeof WIN_KEYS)[number];
const isWin = (k: string): k is WinKey => (WIN_KEYS as readonly string[]).includes(k);
const FULL_RANGE: [number, number] = [0, 100000]; // (no range — rc8's first value · one array: a stable snapshot)
const WIN_FIRST: Record<WinKey, () => unknown> = { // (rc8's first values — store.ts — never the old frame's live choice)
  coord: () => initialSetting('coord'), ma: () => 31, offMode: () => initialSetting('off'), preset: () => 'iso', perspective: () => false,
  fpMode: () => initialSetting('fpmode'), fpOff: () => initialSetting('fpoff'), hiddenDash: () => initialSetting('hidden') === '1', gfx: () => 'auto', axesMode: () => 'auto',
  ghost: () => initialSetting('ghost') === '1',
};
const winDefault = (k: WinKey): unknown => WIN_FIRST[k]();
export type WinOpts = { get: (k: WinKey | 'section') => unknown; set: (k: WinKey, v: unknown) => void } | null; // ('section' — the 3D's 층 보기 option, read for sectionMode: S7-56b B12)

export const groupLiveKey = (k: keyof typeof GROUP_LIVE): string => GROUP_LIVE[k];
const isLive = (k: string): k is keyof typeof GROUP_LIVE => k in GROUP_LIVE;

export function useBarHost(view: BodyProps['view'], uid: string | null, detail: BarDetail | null, win = '', dataset: string | null = null, opts: WinOpts = null) {
  const sel = (view.get('sel') as Selection | undefined) ?? null;
  const layer = sel && sel.uid === uid ? sel.layer : null;
  const k = layer != null && detail ? detail.layers.layer_idx.indexOf(layer) : -1;
  const cur = useRef({ uid, detail, view, win, opts }); cur.current = { uid, detail, view, win, opts };
  const set = useMemo(() => (patch: Partial<UIState>): Partial<UIState> => {
    const c = cur.current, rest: Partial<UIState> = {};
    for (const [key, v] of Object.entries(patch) as [keyof UIState, never][]) {
      if (key === 'hoverLayer') { // (the group's pointer — live, not kept · this bar's place → its number)
        const i = v as unknown as number | null, n = i == null || !c.detail ? null : c.detail.layers.layer_idx[i] ?? null;
        const was = (c.view.get('ptr') as Pointer | undefined) ?? null;
        if (was && was.uid === (n == null ? was.uid : c.uid) && was.layer === n && was.from === c.win) continue;
        c.view.live('ptr', { uid: n == null ? null : c.uid, layer: n, from: c.win, play: null } satisfies Pointer, 'ptr');
      } else if (key === 'selectedLayer') {
        if (!c.uid || !c.detail) continue;
        const i = v as unknown as number | null, n = i == null ? null : c.detail.layers.layer_idx[i] ?? null;
        const was = (c.view.get('sel') as Selection | undefined) ?? NO_SEL;
        c.view.set('sel', { ...was, uid: c.uid, layer: n, span: null, from: c.win, at: Date.now(), n: (was.n ?? 0) + 1 } satisfies Selection);
      } else if (key === 'layerRange') { // (S7-13 §2: the layer range — the group's, as the FP 차트's: one range for the group's windows)
        // (S7-56b §1-2: rc8's let-go of a segment restores { sectionMode: 'full', layerRange: [0, 1e5] } — a range with a mode that is
        //  not 'range' is none: the group had kept the full sentinel as a range)
        c.view.set('layerRange', patch.sectionMode !== undefined && patch.sectionMode !== 'range' ? null : v ?? null);
      } else if (key === 'sectionMode') { if (v !== 'range') c.view.set('layerRange', null); // ('range' comes with its layerRange)
      } else if (isWin(key)) {
        c.opts?.set(key, key === 'preset' ? (v as unknown as { name: string }).name : v); // (rc8's preset carries a nonce — the option keeps its name)
      } else if (isLive(key)) {
        if (c.view.get(GROUP_LIVE[key]) !== v) c.view.live(GROUP_LIVE[key], v ?? null);
      } else (rest as Record<string, unknown>)[key] = v;
    }
    return rest;
  }, []);
  // (the pointer: read when asked — it changes many a second, the host is not made again for it · told once a frame)
  const hoverNow = useMemo(() => () => { const c = cur.current; const ptr = (c.view.get('ptr') as Pointer | undefined) ?? null;
    if (!ptr || ptr.layer == null || ptr.uid !== c.uid || !c.detail) return null; const i = c.detail.layers.layer_idx.indexOf(ptr.layer); return i >= 0 ? i : null; }, []);
  const sub = useMemo(() => (key: keyof UIState, fn: () => void) => {
    if (isLive(key)) return cur.current.view.sub(GROUP_LIVE[key], fn);
    if (key !== 'hoverLayer') return () => {};
    let raf = 0;
    const off = cur.current.view.sub('ptr', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fn(); }); });
    return () => { off(); if (raf) cancelAnimationFrame(raf); };
  }, []);
  // (rc8's preset is { name, nonce } — a new nonce turns the view again: given when the window's option names another view)
  const presetR = useRef({ name: '', nonce: 0 });
  const presetOf = (name: string) => { if (presetR.current.name !== name) presetR.current = { name, nonce: presetR.current.nonce + 1 }; return presetR.current; };
  const host = useMemo<BarHost>(() => ({
    get: (key) => (key === 'selectedLayer' ? ((k >= 0 ? k : null) as never) : key === 'hoverLayer' ? (hoverNow() as never)
      : key === 'layerRange' ? (((cur.current.view.get('layerRange') as [number, number] | null | undefined) ?? FULL_RANGE) as never)
      : key === 'sectionMode' ? ((opts?.get('section') === undefined ? (cur.current.view.get('layerRange') ? 'range' : 'full') // (a window without the 층 보기 option — FP 모두 · 층 성분: the group's range is its zoom, as before)
        : opts.get('section') === 'section' ? 'section' : opts.get('section') === 'range' ? 'range' : 'full') as never) // (검토 S7-134a: the 3D — what its button says is what is drawn; the group's range alone no longer makes it 'range' — under 'full' it is marked) // (S7-56b B12: the 3D's 층 보기 — 단면 · 범위 its option; a range of the group still draws as 범위)
      : isLive(key) ? ((cur.current.view.get(GROUP_LIVE[key]) ?? null) as never)
      : isWin(key) ? ((key === 'preset' ? presetOf((opts?.get('preset') as string | undefined) ?? 'iso') : opts?.get(key) ?? winDefault(key)) as never) : undefined), // (the moved values — barStore.MOVED: never undefined — never the old store's)
    set, dataset, sub,
  }), [k, set, dataset, sub, hoverNow, opts]);
  return { layer, k, host };
}

/** The group's pointer as this window's layer number (a data attribute for the checks — the group's, not the old store's). */
export function useGroupHover(view: BodyProps['view'], uid: string | null): number | null {
  const subscribe = useCallback((fn: () => void) => view.sub('ptr', fn), [view]);
  return useSyncExternalStore(subscribe, () => { const p = (view.get('ptr') as Pointer | undefined) ?? null; return p && p.uid === uid ? p.layer : null; });
}

/** 7단계 차례 0 걸음 2-5 (G6 조건 ⑥ — the Bar windows had no quick menu at all): a right press in the window's body that was
 *  not a drag opens the frame's menu of the bar it draws — its other windows by analysis · 넘기기 ▸ · the frame's window lines
 *  ('새 탭으로' · 옵션). On the button's release, not the browser's contextmenu: that comes with the press on some systems,
 *  before a right drag (the 3D's pan) can be told from a press. ② (review S7-10 §1): on a layer — the group's pointer is on a
 *  layer of this bar when pressed — the menu of that place: 이 층을 고름 · (고른 층 놓기) · the layer's windows; the window
 *  does those two (its handlers — `baro.layer.pick` · `baro.layer.clear`). `name`: the layer as a person reads it (U-133). */
/** A place of a window's own (the waterfall's factor · the index table's row): what the press was on, by the element pressed. */
export type BarPlaceAt = { place: 'factor' | 'cell'; key: string; head: string; value?: string };
export function useBarMenu(menu: BodyProps['menu'], ref: TargetRef | null | undefined, o: { win?: string; view?: BodyProps['view']; uid?: string | null; name?: (layer: number) => string;
  /** The body's places (② — review S7-10 §1): the element pressed → its place, or null. */ placeOf?: (el: Element) => BarPlaceAt | null;
  /** 이 요인을 강조 (the waterfall's factor — the group's focus). */ focus?: (key: string) => void;
  /** A body's own window commands (2-5 — rc8's own menu lines as the frame's: one window, one set of handlers) and whether
   *  each can be done now. */ more?: Record<string, () => boolean | void>; canMore?: (id: string) => boolean } = {}) {
  const atPlace = useRef<BarPlaceAt | null>(null); // (the place of the last place menu — what its lines act on)
  const down = useRef<{ x: number; y: number; moved: boolean; layer: number | null; el: Element | null } | null>(null);
  const at = useRef<number | null>(null); // (the layer of the last place menu — what 이 층을 고름 picks)
  const r = useRef(ref); r.current = ref;
  const m = useRef(menu); m.current = menu;
  const oR = useRef(o); oR.current = o;
  const layerNow = () => { const { view, uid } = oR.current; const p = (view?.get('ptr') as Pointer | undefined) ?? null; return p && uid && p.uid === uid ? p.layer : null; };
  // (the bar windows' own lines — the same in every Bar window) · the body's own (`more`)
  const base: Record<string, () => boolean | void> = {
    'baro.layer.pick': () => { const { view, uid, win } = oR.current; if (!view || !uid || at.current == null) return false;
      const was = (view.get('sel') as Selection | undefined) ?? null;
      view.set('sel', { ...(was ?? {}), uid, layer: at.current, span: null, from: win ?? '', at: Date.now(), n: ((was as { n?: number } | null)?.n ?? 0) + 1 } as Selection); },
    'baro.factor.focus': () => { const a = atPlace.current; if (!a || a.place !== 'factor' || !oR.current.focus) return false; oR.current.focus(a.key); },
    'baro.cell.copy': () => { const a = atPlace.current; if (!a || a.place !== 'cell' || a.value == null) return false; void copyText(`${a.head}\t${a.value}`); },
    'baro.layer.clear': () => { const { view, uid, win } = oR.current; const was = (view?.get('sel') as Selection | undefined) ?? null;
      if (!view || !was || was.uid !== uid || was.layer == null) return false;
      view.set('sel', { ...was, layer: null, span: null, from: win ?? '', at: Date.now(), n: ((was as { n?: number }).n ?? 0) + 1 } as Selection); },
  };
  const baseR = useRef(base); baseR.current = base;
  useWindowHandlers(o.win ?? '', useMemo(() => ({ get current() { return { ...oR.current.more, ...baseR.current }; } }), []), (id) => (id === 'baro.layer.clear' ? (() => { const { view, uid } = oR.current; const s = (view?.get('sel') as Selection | undefined) ?? null; return !!s && s.uid === uid && s.layer != null; })() : oR.current.canMore?.(id) ?? true));
  return useMemo(() => ({
    onPointerDownCapture: (e: { button: number; clientX: number; clientY: number; target: EventTarget }) => { if (e.button === 2) down.current = { x: e.clientX, y: e.clientY, moved: false, layer: layerNow(), el: e.target instanceof Element ? e.target : null }; },
    onPointerMoveCapture: (e: { clientX: number; clientY: number }) => { const d = down.current; if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > BAR_MENU_DRAG_PX) d.moved = true; },
    onPointerUpCapture: (e: { button: number; clientX: number; clientY: number }) => { const d = down.current; if (e.button !== 2 || !d) return; down.current = null;
      if (d.moved || !r.current) return;
      const pl = d.el && oR.current.placeOf ? oR.current.placeOf(d.el) : null;
      if (pl && oR.current.win) { atPlace.current = pl; m.current({ place: pl.place, ref: r.current, head: pl.head }, e.clientX, e.clientY); return; }
      if (d.layer != null && oR.current.win) { at.current = d.layer; m.current({ place: 'layer', ref: r.current, head: oR.current.name?.(d.layer) ?? `${d.layer}층` }, e.clientX, e.clientY); }
      else m.current(r.current, e.clientX, e.clientY); },
    onContextMenu: (e: { preventDefault(): void }) => { e.preventDefault(); },
  }), []);
}
/** A right press that moved more than this is a drag (the 3D's pan), not a menu. */
export const BAR_MENU_DRAG_PX = 4;
