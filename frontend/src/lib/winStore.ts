// v0.7 2판 5단계 차례 0-가 (review G4 §2 ① — PROPOSAL_1125 plan 1): a 2판 window's own store for the old parts that read the
// app's one store — by selectors (`useUI((s) => s.x)`), whole (`useUI()`), `getState` or `subscribe`. The same shape as the
// app store. The fields the window owns are listed in one table (`links` — each read from the window's options or its sync
// group's view, and written back there); every other field passes through to the app store (read, followed and written
// there). The old frame has no host: the app store itself — the same reads and writes as before.
// Rule (SP-5 · review S4-31): a window's body never subscribes to the marks' values — it gives the store; the parts read
// what they draw.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { create } from 'zustand';
import { useUI } from '../store';

type UI = ReturnType<typeof useUI.getState>;
export type UIStore = typeof useUI;
/** One field the window owns: its value now, and where a write goes (none: kept in the window's store only). */
export type FieldLink = { get: () => unknown; set?: (v: unknown) => void };
export type WinLinks = Partial<Record<keyof UI, FieldLink>>;

export const WinStoreContext = createContext<UIStore | null>(null);
/** The store a part reads: the window's in a 2판 window, else the app's. */
export const useWinStore = (): UIStore => useContext(WinStoreContext) ?? useUI;

/** The pointer of a 2판 window's group: the layer this window points at goes out (`set`), the other windows' comes in
 *  (`sub` — never this window's own). The old frame: none (its hover stays its own). */
export type WinPointer = { set: (layer: number | null) => void; sub: (f: (layer: number | null) => void) => () => void };
/** What a 2판 window gives its parts besides the store: the data set to ask in, the group's pointer. */
export type WinHost = {
  /** 7단계 차례 4 걸음 1b: what the window keeps of a part's own choices (with the window — closed and opened again, a saved
   *  layout); the old frame: none (the part's state only). */
  keep?: { get: (key: string) => unknown; set: (key: string, value: unknown) => void };
  /** A part not yet accepted shows only in a work build (the frame's `unfinished` — e.g. a new tab before its review). */
  unfinished?: boolean;
  /** 7단계 차례 7 걸음 3 (증거 → 그 자리): these rolls (of the window's equipment × model) become the pick, the FP run chart
   *  opens on them, and the frame's line says `words`. The old frame: none. */
  toRolls?: (rolls: string[], words: string, fp?: { cam: string; axis: 'x' | 'y'; turn?: number }) => void;
  toAnim?: (rolls: string[], cam: string, turn: number) => void;
  /** rc7 M1 §2-3: the turn card → 만약 보기 with M1 on that camera · turn · the span's rolls (picked) — computed when [계산] is pressed there. */
  toWhatif?: (rolls: string[], cam: string, turn: number) => void; // (U-200: the turn card → the animation, '돌려 보기' on that camera · turn) // (U-183 B: fp — the FP chart shows that camera · axis with its guides)
  /** 걸음 0 S7 자리 잡기 §4 (동기화 나): this roll (of the window's equipment) becomes the frame's '지금 묶음' — the explorer's pick
   *  stays. The old frame: none. */
  toLead?: (roll: string) => void;
  dataset?: string | null; pointer?: WinPointer;
  /** What the chart does for the window's commands that need its drawing (by command id — 차례 1 걸음 9); the old frame:
   *  none (its own buttons). */
  handle?: (map: Record<string, () => boolean | void>) => void;
  /** 차례 1 걸음 8 — what is under the pointer is said by the frame's tooltip; a double click: the detail pane looks at the
   *  bar (U-43); a right click: the frame's quick menu for the bar. The old frame: none (its own tip · the layer). */
  tip?: (lines: string[] | null, x: number, y: number) => void;
  look?: () => void;
  /** 차례 4 걸음 9 — a part that shows many bars (마진's points): a double click on one — the detail pane looks at it. */
  lookAt?: (uid: string) => void;
  menu?: (x: number, y: number) => void;
  /** 차례 1 걸음 13 — a word on screen from the term `key` (with its slots); the old frame: the old word. */
  w?: (key: string, slots: Record<string, string | number>) => string;
  /** U-133 (review S5-5 §3): a layer number shown is the machine's — internal + the bar's dummy layers (`lib/layerName`);
   *  the old frame: none (the internal number — S5-5 Q7). */
  layers?: boolean;
  /** 7단계 차례 8 걸음 1: the 원인 분석 report (text · Markdown) for the window's [보고서 복사] · [Markdown 으로]; null: none yet.
   *  The old frame: none (its own button). */
  report?: (r: { text: string; md: string; eq: string } | null) => void;
};
export const useWinHost = (): WinHost | null => useContext(WinHostContext);
/** A word as a node: the term's string in a 2판 window, `old` (rc8's JSX — its text nodes as they were, so the old frame's
 *  picture does not move a pixel) in the old frame (5단계 차례 2 걸음 13). */
export function useWinWordsNode(): (key: string, slots: Record<string, string | number>, old: ReactNode) => ReactNode {
  const w = useContext(WinHostContext)?.w;
  return useCallback((key, slots, old) => (w ? w(key, slots) : old), [w]);
}
/** A word: the term's in a 2판 window, `old` in the old frame (its words exactly as they were). */
export function useWinWords(): (key: string, slots: Record<string, string | number>, old: string) => string {
  const w = useContext(WinHostContext)?.w;
  return useCallback((key, slots, old) => (w ? w(key, slots) : old), [w]);
}
export const useWinHandle = (): WinHost['handle'] => useContext(WinHostContext)?.handle;
export const WinHostContext = createContext<WinHost | null>(null);
export const useWinDataset = (): string | null | undefined => useContext(WinHostContext)?.dataset;
export const useWinPointer = (): WinPointer | undefined => useContext(WinHostContext)?.pointer;

/** A window's store from its links. `refresh` reads the owned fields again (after the window's options or view change);
 *  `dispose` stops following the app store. */
export function makeWinStore(links: () => WinLinks, app: UIStore = useUI): { store: UIStore; refresh: () => void; dispose: () => void } {
  const owned = (): Partial<UI> => {
    const l = links(), o: Record<string, unknown> = {};
    for (const k of Object.keys(l)) o[k] = (l as Record<string, FieldLink>)[k].get();
    return o as Partial<UI>;
  };
  const s = create<UI>(() => ({ ...app.getState(), ...owned() }));
  const set = (patch: Partial<UI>) => {
    const l = links() as Record<string, FieldLink>, mine: Record<string, unknown> = {}, theirs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(patch)) (k in l ? mine : theirs)[k] = v;
    if (Object.keys(mine).length) {
      s.setState(mine as Partial<UI>); // (at once here — the window's own fields)
      for (const [k, v] of Object.entries(mine)) l[k].set?.(v);
    }
    if (Object.keys(theirs).length) app.getState().set(theirs as Partial<UI>);
  };
  s.setState({ set } as unknown as Partial<UI>);
  const off = app.subscribe((a) => {
    const l = links(), pass: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(a)) if (!(k in l) && k !== 'set') pass[k] = v;
    s.setState(pass as Partial<UI>);
  });
  return { store: s as unknown as UIStore, refresh: () => s.setState(owned()), dispose: off };
}

/** A body's window store: made once, its owned fields read again when `deps` change, let go when the window goes. */
export function useWinStoreOf(links: () => WinLinks, deps: unknown[]): UIStore {
  const l = useRef(links); l.current = links;
  const w = useMemo(() => makeWinStore(() => l.current()), []);
  useEffect(() => () => w.dispose(), [w]);
  useEffect(() => { w.refresh(); }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return w.store;
}
