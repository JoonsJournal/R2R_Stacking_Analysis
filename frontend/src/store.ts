import { create } from 'zustand';

export type RefKind = 'median' | 'early';
export type LayerColor = 't' | 's' | 'theta' | 'residual';
export type ViewPreset = 'front' | 'side' | 'top' | 'iso';

interface UIState {
  ref: RefKind;
  refN: number;
  exaggeration: number;
  layerColor: LayerColor;
  layerRange: [number, number]; // inclusive layer indices into the bar arrays (0-based)
  hoverLayer: number | null; // 0-based index into arrays
  selectedLayer: number | null;
  playing: boolean;
  playLayer: number | null; // animation head (0-based), null = full bar shown
  playSpeed: number; // layers per second
  preset: { name: ViewPreset; nonce: number };
  rollMetric: string;
  rollSelection: number[];
  set: (p: Partial<UIState>) => void;
  setPreset: (name: ViewPreset) => void;
  toggleRollSelection: (bar: number) => void;
}

export const useUI = create<UIState>((set) => ({
  ref: 'median',
  refN: 20,
  exaggeration: 200,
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
  set: (p) => set(p),
  setPreset: (name) => set((s) => ({ preset: { name, nonce: s.preset.nonce + 1 } })),
  toggleRollSelection: (bar) =>
    set((s) => {
      const has = s.rollSelection.includes(bar);
      const next = has ? s.rollSelection.filter((b) => b !== bar) : [...s.rollSelection, bar].slice(-3);
      return { rollSelection: next };
    }),
}));
