import type { PickItem } from './lib/pick';
import { create } from 'zustand';

import { clearCache, type JobSnapshot, type PreviewJob, type RefKind } from './api';
import type { OffMode } from './lib/camoff';
import type { GfxMode } from './lib/gpu';
import { stored } from './lib/nav';

export type { RefKind };
export type LayerColor = 't' | 's' | 'theta' | 'residual' | 'grade' | 'margin';
export type ViewPreset = 'front' | 'side' | 'top' | 'iso';
export type ViewMode = 'all' | 'odd' | 'even';
export type SectionMode = 'section' | 'full' | 'range';
/** ④ coordinate display (D2 2.3): Datum-relative d | the FP values as they are | both — indices never change */
export type CoordMode = 'rel' | 'abs' | 'both';

interface UIState {
  ref: RefKind; // per viewer: URL ?ref= → this browser → dataset default (lib/viewSettings)
  refN: number | null; // Datum N: layers 1…N, even 4…100 (null = 20)
  ma: number; // moving-average window (odd, 5–201): ④ profile chart MA and 3D colour s̄ / θ
  viewReady: boolean; // ref / n / ma decided for this dataset (screens wait for it: no double fetch)
  exaggeration: number; // ④ XY deviation exaggeration ×1…×500
  xyFitBar: string | null; // ④ label of the bar [XY 맞춤] was computed for (null = manual / default)
  perspective: boolean; // ④ iso view only: perspective camera (front / side / top always orthographic)
  zScale: number; // ④ layer pitch exaggeration ×0.1…×20 (×1 = true thickness when known, else display default)
  viewMode: ViewMode; // ④ index subset: all layers / odd only / even only
  coord: CoordMode; // ④ coordinate display: URL ?coord= → this browser → Datum-relative
  offMode: OffMode; // ④ camera OFF for the bar drawn: 추정 | 0,0 | 실제값 — URL ?off= → this browser (lib/camoff)
  gfx: GfxMode; // ④ 3D quality: auto (light on a software renderer) | 고화질 | 경량 — this browser (lib/gpu)
  layerColor: LayerColor;
  layerRange: [number, number]; // inclusive layer indices into the bar arrays (0-based), range mode
  sectionMode: SectionMode; // ④ 3D: section at k (layers 1…k) | full bar with k highlighted | layer range
  hoverLayer: number | null; // 0-based index into arrays
  selectedLayer: number | null; // ④ layer k (0-based index): section, detail, profile line, URL ?layer=
  playing: boolean;
  playLayer: number | null; // animation head (0-based), null = full bar shown
  playSpeed: number; // layers per second
  preset: { name: ViewPreset; nonce: number };
  dataset: string | null; // the dataset this viewer looks at (URL ?dataset= → this browser → server default)
  dsVersion: number; // bumped when the dataset list changes (load, rename, delete) → lists refetch
  notices: { id: number; text: string }[]; // toasts (components/Notice)
  loadJob: { id: string; minimized: boolean } | null; // running / last load job (modal lives outside the routes)
  jobSnap: JobSnapshot | null; // the load job's latest snapshot (status bar)
  previewSnap: PreviewJob | null; // a running ① preview job (status bar)
  dbSite: string | null; // the DB site chosen in ① (status bar follows it)
  rollPick: { dataset: string | null; items: PickItem[] } | null; // the rolls picked in ② (lib/pick.ts)
  equipOrder: { dataset: string | null; list: string[] } | null; // ②'s equipment order (search · sort) for ③ ◀ ▶
  set: (p: Partial<UIState>) => void;
  setPreset: (name: ViewPreset) => void;
  bumpDataset: () => void;
  notify: (text: string) => void;
}

export const useUI = create<UIState>((set) => ({
  ref: 'datum',
  refN: null,
  ma: 31,
  viewReady: false,
  exaggeration: 200,
  zScale: 1,
  xyFitBar: null,
  perspective: false,
  viewMode: 'all',
  offMode: (['est', 'zero', 'raw'].includes(stored('ui.off') ?? '') ? stored('ui.off') : 'est') as OffMode,
  gfx: (['auto', 'hq', 'lite'].includes(stored('ui.gfx') ?? '') ? stored('ui.gfx') : 'auto') as GfxMode,
  coord: (['rel', 'abs', 'both'].includes(stored('ui.coord') ?? '') ? stored('ui.coord') : 'rel') as CoordMode,
  layerColor: 's',
  layerRange: [0, 100000],
  // this browser's choice, else 전체 표시+강조 (only when nothing is stored)
  sectionMode: (['section', 'full', 'range'].includes(stored('ui.section') ?? '') ? stored('ui.section') : 'full') as SectionMode,
  hoverLayer: null,
  selectedLayer: null,
  playing: false,
  playLayer: null,
  playSpeed: 120,
  preset: { name: 'iso', nonce: 0 },
  dataset: null,
  dsVersion: 0,
  notices: [],
  loadJob: null,
  jobSnap: null,
  previewSnap: null,
  dbSite: null,
  rollPick: null,
  equipOrder: null,
  set: (p) => set(p),
  bumpDataset: () => { clearCache(); set((s) => ({ dsVersion: s.dsVersion + 1 })); },
  notify: (text) => set((s) => ({ notices: [...s.notices.slice(-3), { id: Date.now() + Math.random(), text }] })),
  setPreset: (name) => set((s) => ({ preset: { name, nonce: s.preset.nonce + 1 } })),
}));
