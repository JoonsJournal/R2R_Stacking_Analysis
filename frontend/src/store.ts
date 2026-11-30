import type { PickItem } from './lib/pick';
import { create } from 'zustand';

import { clearCache, type DbFilter, type JobSnapshot, type PreviewJob, type RefKind, type WhatIf } from './api';
import type { OffMode } from './lib/camoff';
import type { GfxMode } from './lib/gpu';
import { initialSetting, type Parity, type RangeMode } from './lib/analysisSettings';
import { stored } from './lib/browserStore';
import type { CamMode } from './lib/cameraLines';
import { type Az, PRESET_AZ } from './lib/viewAngle';

/** RC6 4-3 the roll-trend analysis condition: outlier bars in (as they are) · out (left out of the analysis) · only (the
 *  screens show the outlier bars alone — the analysis keeps them); `only` = the bars of "이 구간만 분석" (null = all),
 *  `drop` = the bars of "이 구간 빼고 분석". Shared by every window (the view layer). */
export interface RtCond { out: 'in' | 'out' | 'only'; only: string[] | null; drop: string[] }
export type { RefKind };
/** A chosen trend segment and the layer display it replaced (restored when it is let go). */
export interface SelSeg { metric: string; k0: number; k1: number; prev: { sectionMode: SectionMode; layerRange: [number, number] } }
export type LayerColor = 't' | 's' | 'theta' | 'residual' | 'grade' | 'margin' | 'segment';
export type ViewPreset = 'front' | 'side' | 'top' | 'iso';
export type ViewMode = Parity;
export interface FpWin { cam: string; pin: { uid: string; label: string } | null; z: number }
export type SectionMode = 'section' | 'full' | 'range';
/** ④ coordinate display (D2 2.3): Datum-relative d | the FP values as they are | both — indices never change */
export type CoordMode = 'rel' | 'abs' | 'both';

export type AxesMode = 'auto' | 'always' | 'off';

interface UIState {
  ref: RefKind; // per viewer: URL ?ref= → this browser → dataset default (lib/viewSettings)
  ma: number; // moving-average window (odd, 5–201): ④ profile chart MA and 3D colour s̄ / θ
  viewReady: boolean; // ref / n / ma decided for this dataset (screens wait for it: no double fetch)
  exaggeration: number; // ④ deviation magnification ×1…×500 (편차 확대)
  xyAuto: boolean; // ④ magnification = auto fit per bar (lib/ruler, the default; URL xy=n turns it off)
  causeOpen: boolean; // ④ 원인 패널 open ([MARGIN·GRADE] card)
  storyIndex: string | null; // ④ B9: the index card whose conclusion is shown
  fpOpen: FpWin[]; // ④ W: the open FP chart windows (camera channel, pinned bar, stacking order)
  fpArrange: number; // ④ W2 [정렬]: a bump re-places every window
  whatIf: WhatIf | null; // A8: the margin without the checked factors (the profile's margin column draws it dashed)
  profFold: boolean; // E1: the profiles folded, the 3D full width (this browser)
  barFp: boolean; // RC7 5-3: ④'s own FP charts (the [FP 전체] tab, a 3D corner opening a floating FP window) — off: a 3D corner opens ③'s FP run chart
  showAnalysis: boolean; // B2 [분석 표시]: the event points on the rail and the segment lines on the profiles (off by default)
  focusCol: string | null; // ④ profile column focused from the cause waterfall: t | s | theta | margin
  selSeg: SelSeg | null; // ④ T3: the trend segment chosen on the rail or in the table (its layers = the range mode)
  railWide: boolean; // ④ T3 넓게 보기: the trend rail with a name per lane (this browser)
  railWeak: boolean; // ④ T2 option: the weak trends (2 < |t| ≤ 3) drawn faint
  railSpike: boolean; // ④ T3 option: the spikes (튐) on the rail and the [ ] stops
  railHide: string[]; // ④ T3 option: lanes switched off (metrics)
  fpMark: 'dot' | 'line' | 'both' | 'hide'; // RC6 8.1 층별 값 [점 | 선 | 점 + 선 | 숨김]: ③ FP 연속 차트 · ④ FP 창 · FP 전체 · 층 성분, the separate windows (this browser; first 점 as rc4 ④)
  fpJoinAll: boolean; // RC6 8.1 "전체 보기에서 모든 층을 차례로 잇기" (off: odd and even each their own line)
  fpXScale: 'auto' | 'xy' | 'all'; // ④ W7 FP windows' value axis: own · X and Y the same · every open window the same (this browser)
  fpSpans: Record<string, number>; // ④ W7 each open window's value span (for "열린 창 공통")
  fpOverlays: { others: boolean; comp: boolean; segs: boolean }; // ④ W6 [표시 ▾] of the FP windows (this browser)
  fpPlace: 'float' | 'dock' | 'detach'; // ④ rc4 10: the FP windows floating · in a band under the profiles · in their own browser window (this browser)
  fpDockSide: boolean; // ④ rc4 10 the band: several cameras side by side (else tabs)
  fpDockTab: string | null; // the band's tab (a camera)
  fpDockH: number; // the band's chart height (px, dragged at its top edge; this browser)
  fpDockFold: boolean; // the band folded to its head row (this browser)
  fpBar: string | null; // the bar ④ shows (the detached FP window follows it)
  fpChipMode: 'icon' | 'cycle'; // ④ W1 the camera chips: 📈 apart | a click cycles off → line → line + window
  comp3d: string[]; // ④ X2 3D 성분 보기: the layer components drawn (empty = 전체, the bar as measured)
  comp3dPart: string; // X2 [추세 | 흔들림 | 둘 다] of those components (lib/components Part)
  explain: { of: 'event' | 'grade'; layer: number } | null; // ④ X1: an event / grade change point chosen on the rail
  focusCam: string | null; // ④ camera (TL … BR) focused from the cause panel: its 3D pillar line drawn bold
  axesMode: AxesMode; // ④ floor direction marks: auto (⊙/⊗ when end-on) | always arrows | off — this browser
  xyFitBar: string | null; // ④ label of the bar [XY 맞춤] was computed for (null = manual / default)
  perspective: boolean; // ④ iso view only: perspective camera (front / side / top always orthographic)
  zScale: number; // ④ layer pitch exaggeration ×0.1…×20 (×1 = true thickness when known, else display default)
  // analysis settings (lib/analysisSettings: URL → this browser → default, one way for all)
  parity: Parity; // ③ ④ parity view: that parity's indices and only its layers shown (D2 2.8)
  ghost: boolean; // ④ 3D and profiles: the other parity faint ([나머지 층 흐리게 겹치기])
  az: Az; // ④ 3D azimuth step about the layer axis (D2 2.9): 0 앞면 · 90 오른쪽면 · 180 뒷면 · 270 왼쪽면
  rotate: { step: 1 | -1; nonce: number; win?: string } | null; // ⟲ ⟳ / Q E request for the 3D (animated there) — `win`: a 2판 window's alone
  fpMode: CamMode; // camera lines [앞쪽만 | 모두 | 없음]
  fpOff: string; // camera line chips switched off: positions "TL,BR"
  hiddenDash: boolean; // camera line parts hidden behind the layers drawn dashed
  rangeMode: RangeMode; // ② ③ ④ colour range: auto | fixed (display table) | all (③ matrix)
  coord: CoordMode; // ④ coordinate display
  offMode: OffMode; // ④ camera OFF for the bar drawn: 추정 | 0,0 | 측정값 (lib/camoff)
  gfx: GfxMode; // ④ 3D quality: auto (light on a software renderer) | 고화질 | 경량 — this browser (lib/gpu)
  layerColor: LayerColor;
  layerRange: [number, number]; // inclusive layer indices into the bar arrays (0-based), range mode
  sectionMode: SectionMode; // ④ 3D: section at k (layers 1…k) | full bar with k highlighted | layer range (analysis setting)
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
  loadCut: number | null; // S7-31a ④: since when the load window has heard nothing (stream and question both failed) — null: it hears
  previewSnap: PreviewJob | null; // a running ① preview job (status bar)
  formFill: DbFilter | null; // E5b 범위 나누기: conditions for the ① DB form (taken once)
  dbSite: string | null; // the DB site chosen in ① (status bar follows it)
  rollPick: { dataset: string | null; items: PickItem[] } | null; // the rolls picked in ② (lib/pick.ts)
  equipOrder: { dataset: string | null; list: string[] } | null; // ②'s equipment order (search · sort) for ③ ◀ ▶
  rollAxisMode: 'layers' | 'equal'; // RC5 4 ③ analysis tabs: a bar's width ∝ its layers | the same (this browser)
  rollZoom: [number, number] | null; // RC5 4 the bars shown (axis units, bar i = [i, i+1)), shared by the tabs
  paritySplit: boolean; // RC6 7-0 (수신함 #25): ③ 전체 보기 — [한 칸 | 두 칸] (위 홀수층 · 아래 짝수층, 칸마다 값 축)
  rtFocus: { bars: string[]; label: string } | null; // RC6 4-6 the diagnosis item stressed (every window — lib/link 보기)
  diagOpen: boolean; // RC6 4-6 the diagnosis panel open (this window)
  animState: 'stopped' | 'playing' | 'paused'; // RC6 5-4 the animation (every window — the charts hold their value axes while not stopped)
  rtCond: RtCond; // RC6 4-3 the roll-trend analyzer's condition (outlier bars · a part of the roll) — every window (lib/link 보기)
  fprunPlace: 'dock' | 'float' | 'detach'; // RC5 2.6 ③ FP 연속 차트: the analysis tab · a floating window · its own browser window (this browser)
  chartPlace: Partial<Record<'layers' | 'chain' | 'datum' | 'trend', 'dock' | 'float' | 'detach'>>; // RC6 MULTIWINDOW 1: the other ③ charts likewise (lib/chartWindow, this browser)
  fprunCtx: { eq: string; product: string | null; rolls: string[]; sel: string | null; dataset: string | null } | null; // what ③ shows (the windows follow)
  fprunPick: { uid: string; nonce: number } | null; // a bar chosen in the separate window (③ takes it)
  barChain: string[] | null; // RC6 3 · 7 "Bar 보기에서 차례로 보기": ④'s 이전 · 다음 go within these bars
  followWindows: boolean; // RC6 7 창 따라가기: ④ follows a separate window's selection (and they follow ④)
  chainCmax: number | null; // RC7 3-3: 품질 사슬's consumption band set by hand (Shift + wheel); null = fitted to the bars shown
  axisTool: 'select' | 'pan' | 'zoom'; // RC7 3-5: the tool of ③'s bar-axis tabs (롤 경향 · Datum · 층 히트맵 · 품질 사슬) — [선택 | 이동 | 확대·축소]
  set: (p: Partial<UIState>) => void;
  setPreset: (name: ViewPreset) => void;
  bumpDataset: () => void;
  notify: (text: string) => void;
}

export const DOCK_H_MIN = 180, DOCK_H_MAX = 720; // ④ the FP band's chart height (px)

export const useUI = create<UIState>((set) => ({
  ref: 'datum',
  ma: 31,
  viewReady: false,
  exaggeration: 200,
  xyAuto: true,
  causeOpen: false,
  storyIndex: null,
  fpOpen: [],
  fpArrange: 0,
  whatIf: null,
  profFold: stored('ui.profFold') === '1',
  barFp: stored('ui.barFp') === '1',
  showAnalysis: false,
  focusCol: null,
  selSeg: null,
  railWide: stored('ui.railWide') === '1',
  railWeak: false,
  railSpike: true,
  railHide: [],
  fpMark: (['line', 'both', 'hide'] as const).find((m) => m === stored('ui.fpMark')) ?? 'dot',
  fpJoinAll: stored('ui.fpJoinAll') === '1',
  fpXScale: (['auto', 'xy', 'all'].includes(stored('ui.fpXScale') ?? '') ? stored('ui.fpXScale') : 'auto') as 'auto' | 'xy' | 'all',
  fpSpans: {},
  fpOverlays: (() => { try { return { others: false, comp: false, segs: false, ...JSON.parse(stored('ui.fpOverlays') ?? '{}') }; } catch { return { others: false, comp: false, segs: false }; } })(),
  fpPlace: (['dock', 'detach'].includes(stored('ui.fpPlace') ?? '') ? stored('ui.fpPlace') : 'float') as 'float' | 'dock' | 'detach',
  fpDockSide: stored('ui.fpDockSide') === '1',
  fpDockTab: null,
  fpDockH: Math.min(DOCK_H_MAX, Math.max(DOCK_H_MIN, Number(stored('ui.fpDockH')) || 340)),
  fpDockFold: stored('ui.fpDockFold') === '1',
  fpBar: null,
  fpChipMode: stored('ui.fpChipMode') === 'cycle' ? 'cycle' : 'icon',
  comp3d: [],
  comp3dPart: 'both',
  explain: null,
  focusCam: null,
  axesMode: (['auto', 'always', 'off'].includes(stored('ui.axes') ?? '') ? stored('ui.axes') : 'auto') as AxesMode,
  zScale: 1,
  xyFitBar: null,
  perspective: false,
  parity: initialSetting('parity') as Parity,
  ghost: initialSetting('ghost') === '1',
  az: Number(initialSetting('az')) as Az,
  rotate: null,
  fpMode: initialSetting('fpmode') as CamMode,
  fpOff: initialSetting('fpoff'),
  hiddenDash: initialSetting('hidden') === '1',
  rangeMode: initialSetting('range') as RangeMode,
  offMode: initialSetting('off') as OffMode,
  gfx: (['auto', 'hq', 'lite'].includes(stored('ui.gfx') ?? '') ? stored('ui.gfx') : 'auto') as GfxMode,
  coord: initialSetting('coord') as CoordMode,
  layerColor: 's',
  layerRange: [0, 100000],
  sectionMode: initialSetting('section') as SectionMode, // default 전체 표시+강조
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
  loadCut: null,
  previewSnap: null,
  formFill: null,
  dbSite: null,
  rollPick: null,
  equipOrder: null,
  rollAxisMode: stored('ui.rollAxisMode') === 'equal' ? 'equal' : 'layers',
  rtCond: { out: 'in', only: null, drop: [] },
  rtFocus: null,
  paritySplit: false,
  diagOpen: false,
  animState: 'stopped',
  rollZoom: null,
  fprunPlace: (['float', 'detach'].includes(stored('ui.fprunPlace') ?? '') ? stored('ui.fprunPlace') : 'dock') as 'dock' | 'float' | 'detach',
  chartPlace: (() => { try { return JSON.parse(stored('ui.chartPlace') ?? '{}'); } catch { return {}; } })(),
  fprunCtx: null,
  fprunPick: null,
  barChain: null,
  followWindows: true,
  axisTool: 'select',
  chainCmax: null,
  set: (p) => set(p),
  bumpDataset: () => { clearCache(); set((s) => ({ dsVersion: s.dsVersion + 1 })); },
  notify: (text) => set((s) => ({ notices: [...s.notices.slice(-3), { id: Date.now() + Math.random(), text }] })),
  // a preset sets the elevation and its azimuth (정면 0 · 측면 90 · 상면 0 · 등각 0)
  setPreset: (name) => set((s) => ({ preset: { name, nonce: s.preset.nonce + 1 }, az: PRESET_AZ[name] })),
}));
