// v0.7 2판 4단계 차례 4 걸음 4 (UI_05 2.1 · 2.2 — the 49): what a chart body read from the app's one store (`useUI`) —
// the parity view and its two lanes, the bar width, the zoom, the animation's state, the per-layer marks and joining —
// through one hook (the chart's body and the shared parts it draws with: ChartTools · MarkChoice · useRollAxis). In the
// old frame there is no host: the same store, the same fields (each read by its own selector — the whole store is no
// longer subscribed, UI_05 2.3). In the 2판 frame the window host gives them: the parity · two
// lanes · bar width are its sync group's options, the zoom its group's view, the marks the app's options; the
// animation's state is "stopped" until the animation window comes (step ④ — a signal of the group, not an option).
import { createContext, useContext, useMemo } from 'react';
import { useUI } from '../store';
import { store as keep } from './browserStore';
import type { Parity } from './visibleValues';

export type AnimState = 'stopped' | 'playing' | 'paused';
export type WinView = {
  parity: Parity;
  paritySplit: boolean;
  axisMode: 'layers' | 'equal';
  fpMark: 'dot' | 'line' | 'both' | 'hide';
  fpJoinAll: boolean;
  zoom: [number, number] | null;
  playing: AnimState;
  setParity: (p: Parity) => void;
  setParitySplit: (on: boolean) => void;
  setZoom: (z: [number, number] | null) => void;
  setFpMark: (m: WinView['fpMark']) => void;
  setFpJoinAll: (on: boolean) => void;
  /** The values at this moment (in a handler or an effect — what `useUI.getState()` gave). */
  now: () => { zoom: [number, number] | null; playing: AnimState };
  /** The data set the body's own requests name (null = the old frame's one data set — the request adds it). */
  dataset: string | null;
  /** The 2판 frame: the old frame's other screens (the bar chain to ④, the diagnosis rows) are not here yet. */
  hosted: boolean;
  /** U-202 (검토 S7-163f §1-1) · U-212 (검토 S8-19a §2-1): the group's '돌려 보기' — each camera's own angle on this equipment
   *  (`{}` = none turned) · and its setter (the whole value · none: the old frame — not offered). */
  turn?: { degs: { [cam: string]: 90 | 180 | 270 | undefined } } | null;
  setTurn?: (degs: { [cam: string]: 90 | 180 | 270 | undefined }) => void;
  /** rc7 M1 §2-3: the 만약 보기 window opened with M1 on that camera · angle · the window's rolls (none: not offered). */
  turnWhatif?: ((cam: string, deg: 0 | 90 | 180 | 270) => void) | null;
};
export const WinViewContext = createContext<WinView | null>(null);

export function useWinView(): WinView {
  const host = useContext(WinViewContext);
  // (review S4-17 §4: with a host the old store is not listened to — each read gives a constant then, so a change of the
  // old store never draws a 2판 window again; the hooks stay the same in number)
  const own = !host;
  const parity = useUI((s) => (own ? s.parity : 'all'));
  const paritySplit = useUI((s) => (own ? s.paritySplit : false));
  const axisMode = useUI((s) => (own ? s.rollAxisMode : 'layers'));
  const fpMark = useUI((s) => (own ? s.fpMark : 'dot'));
  const fpJoinAll = useUI((s) => (own ? s.fpJoinAll : false));
  const zoom = useUI((s) => (own ? s.rollZoom : null));
  const playing = useUI((s) => (own ? s.animState : 'stopped'));
  const old = useMemo<WinView>(() => ({
    parity, paritySplit, axisMode, fpMark, fpJoinAll, zoom, playing,
    setParity: (p) => useUI.getState().set({ parity: p }),
    setParitySplit: (on) => useUI.getState().set({ paritySplit: on }),
    setZoom: (z) => useUI.getState().set({ rollZoom: z }),
    setFpMark: (m) => { keep('ui.fpMark', m === 'dot' ? null : m); useUI.getState().set({ fpMark: m }); }, // (kept in this browser — as MarkChoice did)
    setFpJoinAll: (on) => { keep('ui.fpJoinAll', on ? '1' : null); useUI.getState().set({ fpJoinAll: on }); },
    now: () => { const s = useUI.getState(); return { zoom: s.rollZoom, playing: s.animState }; },
    dataset: null,
    hosted: false,
  }), [parity, paritySplit, axisMode, fpMark, fpJoinAll, zoom, playing]);
  return host ?? old;
}
