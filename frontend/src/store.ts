import { create } from 'zustand';

export type RefKind = 'median' | 'early';
export type LayerColor = 't' | 's' | 'theta' | 'residual';
export type ViewPreset = 'front' | 'side' | 'top' | 'iso';
export type ViewMode = 'all' | 'odd' | 'even';

interface UIState {
  ref: RefKind;
  refN: number;
  exaggeration: number;
  viewMode: ViewMode; // ③ index subset: all layers / odd only / even only
  stagger: boolean; // ③ 3D: draw the design odd/even offset at true scale (deviations stay exaggerated)
  layerColor: LayerColor;
  layerRange: [number, number]; // inclusive layer indices into the bar arrays (0-based)
  hoverLayer: number | null; // 0-based index into arrays
  selectedLayer: number | null;
  playing: boolean;
  playLayer: number | null; // animation head (0-based), null = full bar shown
  playSpeed: number; // layers per second
  preset: { name: ViewPreset; nonce: number };
  rollMetric: string;
  rollSelection: string[]; // segment uids
  dsVersion: number; // bumped when the active dataset changes → views remount and refetch
  loadJob: { id: string; minimized: boolean } | null; // running / last load job (modal lives outside the routes)
  set: (p: Partial<UIState>) => void;
  setPreset: (name: ViewPreset) => void;
  toggleRollSelection: (uid: string) => void;
  bumpDataset: () => void;
}

export const useUI = create<UIState>((set) => ({
  ref: 'median',
  refN: 20,
  exaggeration: 200,
  viewMode: 'all',
  stagger: false,
  layerColor: 's',
  layerRange: [0, 100000],
  hoverLayer: null,
  selectedLayer: null,
  playing: false,
  playLayer: null,
  playSpeed: 120,
  preset: { name: 'iso', nonce: 0 },
  rollMetric: 'Tilt',
  rollSelection: [],
  dsVersion: 0,
  loadJob: null,
  set: (p) => set(p),
  bumpDataset: () => set((s) => ({ dsVersion: s.dsVersion + 1, rollSelection: [] })),
  setPreset: (name) => set((s) => ({ preset: { name, nonce: s.preset.nonce + 1 } })),
  toggleRollSelection: (uid) =>
    set((s) => {
      const has = s.rollSelection.includes(uid);
      const next = has ? s.rollSelection.filter((b) => b !== uid) : [...s.rollSelection, uid].slice(-3);
      return { rollSelection: next };
    }),
}));
