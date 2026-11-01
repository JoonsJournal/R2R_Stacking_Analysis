import { create } from 'zustand';
import type { RangeMode } from './lib/matrixColor';

export type RefKind = 'median' | 'early';
export type LayerColor = 't' | 's' | 'theta' | 'residual';
export type ViewPreset = 'front' | 'side' | 'top' | 'iso';
export type ViewMode = 'all' | 'odd' | 'even';
export type SectionMode = 'section' | 'full' | 'range';

interface UIState {
  ref: RefKind;
  refN: number;
  exaggeration: number; // ③ XY deviation exaggeration ×1…×500
  xyFitBar: string | null; // ③ label of the bar [XY 맞춤] was computed for (null = manual / default)
  perspective: boolean; // ③ iso view only: perspective camera (front / side / top always orthographic)
  zScale: number; // ③ layer pitch exaggeration ×0.1…×20 (×1 = true thickness when known, else display default)
  viewMode: ViewMode; // ③ index subset: all layers / odd only / even only
  stagger: boolean; // ③ 3D: draw the design odd/even offset at true scale (deviations stay exaggerated)
  layerColor: LayerColor;
  layerRange: [number, number]; // inclusive layer indices into the bar arrays (0-based), range mode
  sectionMode: SectionMode; // ③ 3D: section at k (layers 1…k) | full bar with k highlighted | layer range
  hoverLayer: number | null; // 0-based index into arrays
  selectedLayer: number | null; // ③ layer k (0-based index): section, detail, profile line, URL ?layer=
  playing: boolean;
  playLayer: number | null; // animation head (0-based), null = full bar shown
  playSpeed: number; // layers per second
  preset: { name: ViewPreset; nonce: number };
  matrixRange: RangeMode; // ② colour range: auto p2–p98 (shown) | fixed limits | whole equipment × product
  matrixDim: boolean; // ② wash out weak / non-significant cells
  matrixRolls: string[]; // ② selected roll ids for the profile comparison (≤ 5)
  dsVersion: number; // bumped when the active dataset changes → views remount and refetch
  loadJob: { id: string; minimized: boolean } | null; // running / last load job (modal lives outside the routes)
  set: (p: Partial<UIState>) => void;
  setPreset: (name: ViewPreset) => void;
  bumpDataset: () => void;
}

export const useUI = create<UIState>((set) => ({
  ref: 'median',
  refN: 20,
  exaggeration: 200,
  zScale: 1,
  xyFitBar: null,
  perspective: false,
  viewMode: 'all',
  stagger: false,
  layerColor: 's',
  layerRange: [0, 100000],
  sectionMode: 'section',
  hoverLayer: null,
  selectedLayer: null,
  playing: false,
  playLayer: null,
  playSpeed: 120,
  preset: { name: 'iso', nonce: 0 },
  matrixRange: 'auto',
  matrixDim: true,
  matrixRolls: [],
  dsVersion: 0,
  loadJob: null,
  set: (p) => set(p),
  bumpDataset: () => set((s) => ({ dsVersion: s.dsVersion + 1, matrixRolls: [] })),
  setPreset: (name) => set((s) => ({ preset: { name, nonce: s.preset.nonce + 1 } })),
}));
