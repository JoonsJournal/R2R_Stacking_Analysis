// rc5 #1 창과 탭 (S9a §2 · 검토 S7-63): this frame's windows — the tab row, the arranged ones — and the acts on them
// (open · the same analysis again · close with [되돌리기] · arrange). Replaces the 작업판 (core/ws/board — gone).
import { cellsOf, forgetScroll } from '../frame';
import { newId } from '../platform';
import { t } from '../terms';
import { allOf, ARR_MAX, arrange, arrangedOf, arrOf, closeOthers, closeWindows, floatsOf, front, frontOf, minimize, minsOf, openWindow, pickTab, raise, reorder, restore, setCuts, setRect, shownTab, tabsOf, toFloat, toTab, unarrange, type Arr, type Rect } from '../ws/place';
import { K, type Change } from '../ws/model';
import { view, type Workspace } from '../ws/view';
import { GROUP } from './selection';
import type { World } from './world';

/** How many windows the main area holds arranged `how` (S9a §2-11): the most n whose cells are not under the kinds' smallest
 *  bodies — the windows in the frame's order (`mins` theirs). (The head and the tool row are not counted: a body a little
 *  under its smallest scrolls — what 2 × 2 did in rc4.) */
export const STACK_MAX = 3; // (S7-71 §2 b: four rows of ≈ 210 px — the bodies were cut; 상하 holds three)
export function roomFor(how: Arr['how'], size: { w: number; h: number }, mins: ({ w: number; h: number } | undefined)[]): number {
  let n = 0;
  for (let k = 1; k <= Math.min(how === 'stack' ? STACK_MAX : ARR_MAX, mins.length); k++) {
    const c = cellsOf(how, k), cw = size.w / c.cols - 8, ch = size.h / c.rows - 8;
    let nw = 240, nh = 160;
    for (const x of mins.slice(0, k)) { nw = Math.max(nw, x?.w ?? 0); nh = Math.max(nh, x?.h ?? 0); }
    if (cw >= nw && ch >= nh) n = k; else break;
  }
  return Math.max(1, n);
}

export function usePlaces(W: World, kindMin?: (kind: string) => { w: number; h: number } | undefined) {
  const tabs = tabsOf(W.w, W.host), shown = shownTab(W.w, W.host), arranged = arrangedOf(W.w, W.host), arr = arrOf(W.w, W.host), mins = minsOf(W.w, W.host), floats = floatsOf(W.w, W.host);
  /** The window in use is always a drawn one (S9a §2 — the detail pane's kind tab is the body's portal): after an act that
   *  hid it, the one now shown takes it. */
  const keepFocus = () => {
    const w = view(W.ws.model), f = W.focused, at = f ? w.windows[f]?.place : null;
    const seen = at && (at.at === 'float' || (at.at === 'tab' && shownTab(w, W.host) === f && !arrangedOf(w, W.host).length));
    if (seen) return;
    const to = arrangedOf(w, W.host)[0] ?? shownTab(w, W.host) ?? floatsOf(w, W.host).slice(-1)[0] ?? null;
    if (to && to !== f) W.sync.focus(to);
  };
  const on = (c: Change[]) => { if (c.length) { W.act(c); keepFocus(); } };
  /** An act that can be taken back once (S9a §2 — the four that lose something): the keys' values before it are written
   *  again by [되돌리기] on the said line (this frame's memory only — gone with the line). */
  const undoable = (changes: Change[], text: string, act?: { term: string; run: () => void; tip?: string }) => {
    if (!changes.length) return;
    const before = changes.map((c) => { const e = W.ws.model.get(c.key); return e && !e.gone ? { key: c.key, value: e.value } : { key: c.key, gone: true as const }; });
    W.act(changes);
    W.setSay({ text, undo: () => { W.act(before); W.setSay(undefined); }, ...(act ? { act } : {}) });
  };
  const arrangeRef: { current: ((how: 'tile') => void) | null } = { current: null };
  return {
    tabs, shown, arranged, arr, mins, floats,
    /** A floating window's first place (no rect kept yet): staggered — the frame keeps it inside the main area. */
    defaultRect: (k: number): Rect => ({ x: 48 + 28 * (k % 8), y: 32 + 28 * (k % 8), w: 960, h: 600 }),
    float: (win: string, at?: { x: number; y: number }) => {
      const w = view(W.ws.model), was = w.windows[win]?.place?.rect;
      const rect = at ? { x: Math.round(at.x), y: Math.round(at.y), w: was?.w ?? 960, h: was?.h ?? 600 } : was ?? { x: 48 + 28 * (floatsOf(w, W.host).length % 8), y: 32 + 28 * (floatsOf(w, W.host).length % 8), w: 960, h: 600 };
      on(toFloat(w, { host: W.host, win, rect })); W.sync.focus(win);
    },
    toTab: (win: string) => { on(toTab(view(W.ws.model), { host: W.host, win })); W.sync.focus(win); },
    minimize: (win: string) => on(minimize(view(W.ws.model), { host: W.host, win })),
    restore: (win: string) => { on(restore(view(W.ws.model), { host: W.host, win })); W.sync.focus(win); },
    raise: (win: string) => { const c = raise(view(W.ws.model), { host: W.host, win }); if (c.length) W.act(c); },
    setRect: (win: string, rect: Rect) => on(setRect(view(W.ws.model), { host: W.host, win, rect })),
    move: (win: string, before: string | null) => on(reorder(view(W.ws.model), { host: W.host, win, before })),
    cuts: (c: { cols?: number[]; rows?: number[] }) => on(setCuts(view(W.ws.model), { host: W.host, ...c })),
    /** Open a window of a kind; `seed` — its first options (carried from the window it is opened from); `at` — the group's
     *  view values it opens on (S7-57b #6); `fresh` — a new window even when one of the kind is open (새 창으로 열기). */
    open: (kind: string, seed?: (w: Workspace, win: string) => Change[], at?: Record<string, unknown>, fresh?: boolean) => {
      const w = view(W.ws.model);
      const atC = Object.entries(at ?? {}).map(([key, value]) => ({ key: K.groupView(GROUP, key), value }));
      const was = fresh ? null : frontOf(w, { host: W.host, kind, focused: W.focused }); // (U-172 ②: the same analysis again — the open window comes forward)
      if (was) { W.act([...front(w, { host: W.host, win: was }), ...atC]); W.sync.focus(was); return; }
      const r = openWindow(w, { host: W.host, kind, group: GROUP, win: newId() });
      W.act([...r.changes, ...(seed?.(w, r.win) ?? []), ...atC]);
      W.sync.focus(r.win);
    },
    /** S7-71 §2 c: a window forward whatever its place — a tab shown (or into the arrangement) · minimized: back · floating: front. */
    bring: (win: string) => {
      const w = view(W.ws.model), at = w.windows[win]?.place?.at;
      if (at === 'tab') { const main = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('main.core-main') : null, a = arrOf(w, W.host);
        const room = a && main && kindMin ? roomFor(a.how, { w: main.clientWidth, h: main.clientHeight }, [...arrangedOf(w, W.host), win].map((id) => kindMin(w.windows[id].kind))) : undefined;
        W.act(pickTab(w, { host: W.host, win, room })); }
      else { const c = front(w, { host: W.host, win }); if (c.length) W.act(c); }
      W.sync.focus(win);
    },
    /** S9a §3-2 (Alt + PageDown · PageUp): the next · previous window in the frame's order (the minimized skipped) — shown. */
    step: (d: 1 | -1) => {
      const w = view(W.ws.model), order = allOf(w, W.host).filter((id) => { const a = w.windows[id].place?.at; return a === 'tab' || a === 'float'; });
      if (order.length < 2) return;
      const i = W.focused ? order.indexOf(W.focused) : -1, to = order[((i < 0 ? 0 : i + d) + order.length) % order.length];
      const c = front(w, { host: W.host, win: to }); if (c.length) W.act(c);
      W.sync.focus(to);
    },
    pick: (win: string) => {
      const w = view(W.ws.model), main = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('main.core-main') : null, a = arrOf(w, W.host);
      const room = a && main && kindMin ? roomFor(a.how, { w: main.clientWidth, h: main.clientHeight }, [...arrangedOf(w, W.host), win].map((id) => kindMin(w.windows[id].kind))) : undefined;
      W.act(pickTab(w, { host: W.host, win, room })); if (W.focused !== win) W.sync.focus(win);
    },
    close: (win: string) => {
      const w = view(W.ws.model), next = shownTab(w, W.host) === win ? null : W.focused;
      undoable(closeWindows(w, { host: W.host, wins: [win], keep: [GROUP] }), t('core.say.closed'));
      forgetScroll(win);
      const now = view(W.ws.model), s = shownTab(now, W.host);
      if (W.focused === win || !next) { const to = s ?? arrangedOf(now, W.host)[0] ?? null; if (to) W.sync.focus(to); } // (the window in use is always a drawn one — S9a §2)
    },
    closeOthers: (win: string) => {
      const w = view(W.ws.model), c = closeOthers(w, { host: W.host, win, keep: [GROUP] });
      undoable(c, t('core.say.closedN', { n: c.filter((x) => x.key.endsWith('.place') && x.gone).length }));
      if (W.focused !== win) W.sync.focus(win);
    },
    /** 보기 › 창 배열 — `none`: 모두 탭으로. `max`: the cells the main area has room for. */
    arrange: function arrangeFn(how: Arr['how'] | 'none', max?: number) {
      arrangeRef.current = (h) => arrangeFn(h);
      const w = view(W.ws.model);
      if (how === 'none') { const n = arrangedOf(w, W.host).length; undoable(unarrange(w, { host: W.host }), t('core.say.unarranged', { n })); return; }
      const main = typeof document !== 'undefined' ? document.querySelector<HTMLElement>('main.core-main') : null;
      const cand = allOf(w, W.host).filter((id) => { const a = w.windows[id].place?.at; return a === 'tab' || a === 'float'; });
      const room = max ?? (main && kindMin ? roomFor(how, { w: main.clientWidth, h: main.clientHeight }, cand.map((id) => kindMin(w.windows[id].kind))) : undefined);
      const r = arrange(w, { host: W.host, how, max: room, first: W.focused });
      const all = allOf(w, W.host).filter((id) => { const a = w.windows[id].place?.at; return a === 'tab' || a === 'float'; }).length;
      if (arrOf(w, W.host)?.how === how && arrangedOf(w, W.host).length === all) return; // (the same arrangement of them all — nothing to do)
      if (!all) { W.act(r.changes); return; } // (no window yet: the windows opened next take the cells — nothing to say)
      // (검토 S7-152c ③: not all placed side by side or stacked — [바둑판으로] on the line · tile leaving some too: the words alone)
      undoable(r.changes, r.left ? t('core.say.arrangeLeft', { n: all, a: all - r.left, b: r.left }) : t('core.say.arranged', { how: t(`core.cmd.arrange.${how}`), n: all }),
        r.left && how !== 'tile' ? { term: 'core.say.toTile', tip: 'core.say.toTileTip', run: () => arrangeRef.current?.('tile') } : undefined);
    },
  };
}
export type Places = ReturnType<typeof usePlaces>;
