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
};
export const WinViewContext = createContext<WinView | null>(null);

export function useWinView(): WinView {
  const host = useContext(WinViewContext);
  const parity = useUI((s) => s.parity);
  const paritySplit = useUI((s) => s.paritySplit);
  const axisMode = useUI((s) => s.rollAxisMode);
  const fpMark = useUI((s) => s.fpMark);
  const fpJoinAll = useUI((s) => s.fpJoinAll);
  const zoom = useUI((s) => s.rollZoom);
  const playing = useUI((s) => s.animState);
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
