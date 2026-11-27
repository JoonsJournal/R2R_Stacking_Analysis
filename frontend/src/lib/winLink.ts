// v0.7 2판 4단계 차례 4 걸음 6 (ARCH_05 6.9 ④ · ARCH_02 6.7 · review S4-37): the ways a chart body talks to the rest —
// the one selection and the pointer (`lib/link`), the animation (`lib/animLink`), the main window (`lib/mainLink`), its
// place (`lib/fprunWindow`), its menu (`lib/contextMenu`), the screens (`useAppNav`) — through one adapter. In the old
// frame there is no host: each is exactly the old module's function (the same channel, the same storage). In the 2판
// frame the window host gives them: the choice goes to the frame (`targets.pickAt` — the window does not decide what a
// click does) and the group's view, the pointer is a signal of the group, the menu is the frame's quick menu, the old
// screens are reached through the bridge (or kept off with their reason, U-46) — and nothing of it reaches an old-frame
// tab (the old link's channel is never used by a 2판 window).
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { type AnimSpan, announceHello, announcePoint, announceSpan, announceValue, onChartChoice, openAnimation } from './animLink';
import { openMenu } from './contextMenu';
import { type FprunPlace, setFprunPlace } from './fprunWindow';
import { choose, clearSelection, getPointer, getSelection, type Pointer, type Selection, setPointer, subscribePointer, subscribeSelection, WIN_ID } from './link';
import { followInMain, openInMain } from './mainLink';
import { useAppNav } from './nav';

type Choice = Parameters<typeof choose>[0];
type MenuSpec = Parameters<typeof openMenu>[0];
type AnimCtx = Parameters<typeof openAnimation>[0];

export type WinLink = {
  /** This window's id (its own choices are known by it). */
  id: string;
  getSelection(): Selection;
  subscribeSelection(f: () => void): () => void;
  choose(c: Choice): void;
  clearSelection(): void;
  getPointer(): Pointer;
  subscribePointer(f: (p: Pointer) => void): () => void;
  setPointer(uid: string | null, layer?: number | null): void;
  /** 5단계 차례 7 · 애니메이션 걸음 5: a 2판 window's play head and play state for its group (the FP run chart's play line);
   *  none: the old frame (setPlayhead · the store's animState). */
  setPlay?(play: { uid: string; layer: number } | null, state: 'stopped' | 'playing' | 'paused'): void;
  /** The animation window — null: not here (its buttons are off with `animOff`). */
  anim: null | {
    open(ctx: AnimCtx, span?: AnimSpan | null): unknown; value(v: string): void; span(s: AnimSpan | null): void; point(uid: string, layer: number): void;
    hello(): void; onChoice(f: Parameters<typeof onChartChoice>[0]): () => void;
  };
  /** Why the animation is off (shown on its buttons). */
  animOff: string | null;
  /** The main window (④ follows · opens there) — null: not here. */
  main: null | { follow: typeof followInMain; open: typeof openInMain };
  /** The place of the chart (dock · floating · separate) — null: the frame's (the 2판 frame — UI_05 1.5 #33). */
  place: null | ((p: FprunPlace) => void);
  /** The context menu: the old one, or the frame's quick menu for the bar under the pointer (true when shown). */
  menu(spec: MenuSpec & { uid?: string | null }): void;
  /** Go to another screen (an address of the old app): the router, or the bridge to the old frame. */
  nav(to: string): void;
  /** A double click on a bar (U-43 — step 8): the frame's detail pane looks at it; null: the old frame (it opens ④). */
  look: null | ((uid: string) => void);
  /** The frame's tooltip for what is under the pointer (step 8); the old frame draws its own. */
  tip(lines: string[] | null, x: number, y: number): void;
  /** What the chart does for the window's commands that need its drawing (step 9 — by command id); the old frame: none. */
  handle(map: Record<string, () => boolean | void>): void;
  /** The long xlsx through the frame's job list (12-나); null: the old frame (its own [xlsx] button). */
  exportXlsx: null | ((url: string, file: string) => void);
  /** A word on screen (step 13): a 2판 window says it from the term `key` (with its slots); the old frame says `old`. */
  w(key: string, slots: Record<string, string | number>, old: string): string;
  /** Put text on the clipboard: the old frame's way (rc8 — the clipboard only, refused over plain http) or the frame's
   *  (step 14 · G-f: over plain http the old way inside the click — U-96). Resolves to whether it went. */
  copy(text: string): Promise<boolean>;
  /** A 2판 window (for what only the old frame shows). */
  hosted: boolean;
};

export const WinLinkContext = createContext<WinLink | null>(null);

export function useWinLink(): WinLink {
  const host = useContext(WinLinkContext);
  const nav = useAppNav();
  const old = useMemo<WinLink>(() => ({
    id: WIN_ID, getSelection, subscribeSelection, choose, clearSelection, getPointer, subscribePointer, setPointer: (u, l) => setPointer(u, l ?? null),
    anim: { open: openAnimation, value: announceValue, span: announceSpan, point: announcePoint, hello: announceHello, onChoice: onChartChoice },
    animOff: null,
    main: { follow: followInMain, open: openInMain },
    place: setFprunPlace,
    menu: (spec) => { const { uid: _uid, ...rest } = spec; void _uid; openMenu(rest); },
    nav: (to) => nav(to),
    look: null,
    tip: () => {},
    handle: () => {},
    exportXlsx: null,
    w: (_k, _s, old) => old,
    copy: async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }, // (rc8 as it was — no clipboard over plain http: not copied)
    hosted: false,
  }), [nav]);
  return host ?? old;
}

/** 5단계 차례 5: `useSpanFollow` (lib/link) through the adapter — the one selection's span shown here and let go everywhere;
 *  the old frame: the old modules (the same reads and writes as `useSpanFollow`). */
export function useLinkSpanFollow(L: WinLink, span: [string, string] | null, setSpan: (s: [string, string] | null) => void): () => void {
  useEffect(() => { const bars = L.getSelection().span?.bars; if (bars && !span) setSpan(bars); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => L.subscribeSelection(() => {
    const bars = L.getSelection().span?.bars ?? null;
    if (!bars) { if (span) setSpan(null); return; }
    if (!span || span[0] !== bars[0] || span[1] !== bars[1]) setSpan(bars);
  }), [L, span?.[0], span?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return () => { setSpan(null); if (L.getSelection().span) L.choose({ span: null }); };
}

/** `usePointer` through the adapter: a piece of the pointer, read again only when it changes. */
export function useLinkPointer<T>(L: WinLink, pick: (p: Pointer) => T): T {
  return useSyncExternalStore((f) => L.subscribePointer(() => f()), () => pick(L.getPointer()));
}
