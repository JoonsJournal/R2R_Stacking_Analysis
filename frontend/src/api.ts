// Typed client for backend/app (JSON). GET responses are memoised per URL until the dataset changes.
import { useSyncExternalStore } from 'react';
import { alignCams } from './lib/fpLayersAlign';
import type { AppSettings } from './lib/appSettings';

export type Features = Record<string, number | string | boolean | null>;

export interface RollInfo {
  roll_id: string; bar_from: number; bar_to: number; index_from: number; index_to: number;
  estimated: boolean; n_bars: number; n_ng: number; n_layer_mismatch: number; ref_layers: number | null;
}
export interface EpochInfo {
  epoch_id: string; bar_after: number; index: number; source: string; confirmed_by_detection: boolean; jump_um: number[];
  detected_in: string[]; boundary_time: string | null; propagated: boolean;
  evidence: 'detected' | 'self' | 'propagated' | 'maintenance'; interval: string[] | null; n_uncertain: number;
}
export interface ProductSummary {
  product: string; n_bars: number; n_ng: number; n_layer_mismatch: number; period: string[] | null;
  nominal: string; nominal_default: boolean;
}
export interface EquipmentSummary {
  equip_id: string; n_bars: number; bar_from: number; bar_to: number;
  rolls: RollInfo[]; epochs: EpochInfo[]; label_counts: Record<string, number>; products: ProductSummary[];
}
export interface BarSummary {
  uid: string; label: string; status: 'valid' | 'ng'; product: string;
  equip_id: string; bar_id: number; roll_id: string; epoch_id: string; start_time: string | null;
  n_layers: number; ref_layers: number | null; layer_mismatch: boolean; restarts: number; usable: boolean;
  epoch_uncertain: boolean; shape_label: string; shape_kinds: string[]; weak_kinds: string[]; bsi: number | null; measurement_suspect: boolean;
  features: Features; feature_notes: Record<string, string>;
}
export interface LayerSeries {
  layer_idx: number[]; d: Record<string, number[]>;
  // µm, size-free (D2 2.10): rot = rotation displacement, shear, dx / dy = camera spacing changes
  tx: number[]; ty: number[]; rot: number[]; shear: number[]; dx: number[]; dy: number[];
  residual: number[]; outlier_corner: number[]; grade: string[] | null;
  odd?: boolean[] | null; // the normalised odd column (LAYER_NAME first, else the layer number — D4)
}
export interface CornerMap { corner: 'TL' | 'TR' | 'BR' | 'BL'; channel: string; xy_um: [number, number] }
export interface Nominal {
  name: string; is_default: boolean; a_um: number; b_um: number; layer_pitch_mm: number;
  layer_thickness_um: number | null;
  /** engine corner order l1..l4 (TL, TR, BR, BL) with the FP channel of the dataset's pattern_nominal */
  corners: CornerMap[];
  parity_offset_um: { even: number[]; odd: number[] };
  cameras?: Cameras | null; // DB bar: camera layout, off cameras, AB stacking
}
export type ViewMode = 'all' | 'odd' | 'even';
/** calculation reference (D2 §2.1) */
export type RefKind = 'datum'; // the standard Datum only (rc3 values are read as it, lib/viewSettings)
export interface BarDetail {
  uid: string; label: string; status: string; product: string;
  equip_id: string; bar_id: number; roll_id: string; epoch_id: string; mode: ViewMode;
  dummy?: number; // U-133: the first n layers the source marked as dummies — a 2판 window shows layer k as k + n (lib/layerName)
  reference: { kind: RefKind; n_layers: number | null; label: string };
  // company Datum only: layers behind it, "기준 불안정", deviation from the design stagger (µm, None = no design value)
  datum?: { n: number; odd: number; even: number; unstable: boolean; deviation_um: number[][] | null; deviation_mean_um: [number, number] | null } | null;
  nominal: Nominal;
  shape_label: string; shape_kinds: string[]; weak_kinds: string[]; bsi: number | null; features: Features;
  diff: Features; feature_notes: Record<string, string>;
  quality: Record<string, unknown>; measurement_suspect: boolean; layers: LayerSeries;
  margin?: MarginSeries | null; // DB bars: point margin rates, MARGIN, GRADE — ours and the DB's
  cams?: CamSeries | null; // every used camera: actual FP, Datum, d per layer (④ coordinate modes, D2 2.3)
  size_mm?: number | null; // configured design side (config/equipment_sizes.yaml), null = µm only (lib/sizeRef)
}
/** One camera, per shown layer (null = no value): actual = the FP value as in the DB / file, d = actual −
 *  the Datum of the layer's parity; l_pct / w_pct = our margin rates from d (DB bars with L / W). */
export interface CamPoint {
  channel: string; corner: 'TL' | 'TR' | 'BR' | 'BL' | 'mid'; design_xy: [number, number]; off?: boolean; // OFF for the whole bar: actual only
  x: (number | null)[]; y: (number | null)[]; dx: (number | null)[]; dy: (number | null)[];
  datum_odd: [number | null, number | null]; datum_even: [number | null, number | null];
  l_pct: (number | null)[] | null; w_pct: (number | null)[] | null;
}
export interface CamSeries { n: number; variant: 'X' | 'Y' | null; fp_raw: boolean; points: CamPoint[] }
/** Per shown layer (rows) and point (columns); null = no value. GRADE 1–5 = A–E. */
export interface MarginSeries {
  points: string[]; variant: 'X' | 'Y' | null; auto: boolean;
  l_db: (number | null)[][]; w_db: (number | null)[][]; l_calc: (number | null)[][]; w_calc: (number | null)[][];
  margin_db: (number | null)[]; margin_calc: (number | null)[]; grade_calc: (number | null)[];
  no_datum?: boolean; // fix 21: no layers 1…20 here — the DB MARGIN · GRADE only, no cause split
  L_um: (number | null)[]; W_um: (number | null)[]; A: (number | null)[]; B: (number | null)[]; C: (number | null)[];
  outside?: (boolean | null)[]; // a rate below 0 % (the arrow leaves its box) — apart from GRADE
}
/** ④ playback: indices of the first k layers (same estimator as the cards; the last k = all layers). */
export interface BarPrefix { k: number[]; tilt_um_per_layer: (number | null)[]; bow_um: (number | null)[]; scale_profile_um: (number | null)[]; overlap_loss_um: (number | null)[] }
export interface BarStep { uid: string; label: string; status: string; bar_id: number; roll_id: string; crosses_roll: boolean }
export interface BarNeighbors { uid: string; roll_id: string; index: number; n: number; prev: BarStep | null; next: BarStep | null }
export interface RibbonBar {
  uid: string; label: string; status: 'valid' | 'ng'; index: number;
  bar_id: number; roll_id: string; epoch_id: string; value: number | null; shape_label: string; measurement_suspect: boolean;
  significance: 'confirmed' | 'weak' | 'none' | null;
  n_layers: number; ref_layers: number | null; layer_mismatch: boolean; restarts: number; bar_reset: boolean; usable: boolean;
  epoch_uncertain: boolean; start_time: string | null;
}
export interface RollSummary {
  roll_id: string; n_bars: number; n_ng: number; n_layer_mismatch: number;
  mean: number | null; median: number | null; p90: number | null; slope_per_bar: number | null; label_counts: Record<string, number>;
}
export interface Ribbon {
  equip_id: string; product: string; metric: string; column: string; unit: string; bars: RibbonBar[]; trend: (number | null)[];
  rolls: RollInfo[]; roll_summary: RollSummary[]; epochs: EpochInfo[];
}
export interface PooledWindow {
  bar_from: number; bar_to: number; index_from: number; index_to: number; n_bars: number; center: number;
  epoch_id: string; roll_id: string;
  value: number; se: number; t: number | null; ci95_lo: number; ci95_hi: number; tier: 'confirmed' | 'weak' | 'none';
}
export interface Pooled { equip_id: string; product: string; metric: string; unit: string; k: number; note: string; windows: PooledWindow[] }
export interface DatasetInfo {
  id: string; name: string; format: string; n_bars: number; period: string[] | null;
  created: string | null; updated: string | null; n_files: number;
  default: boolean; // first-visit default (the dataset loaded last) — the choice itself is per viewer
  source: 'file' | 'db'; site: string | null; tz: string | null; country?: string | null; schema_version: number; // (country: 8단계 §4 — a DB data set's)
  needs_reload?: boolean; // DB dataset loaded before rc5: load it again
  health?: { todo: 'rebuild' | 'recompute' | 'reload' | 'none'; why: string[]; prepared: boolean } | null; // (U-204: the last check — null: not checked)
  dummy_reload?: boolean; // U-133: a DB load reaching 2026-11-25 made before the dummy split — load those bars again
  storage?: number | null; // 3 = layer tables per equipment (rc4 P2)
  size_bytes?: number | null; n_rows?: number | null; engine_current?: boolean | null; // PLAN O2 · O3
  notice?: string | null; // opened the old way: the storage conversion was skipped (disk space) or failed
  uploads: { at: string; n_files: number; n_new: number }[];
}
// ---- DB source (sites)
/** U-198 ② · 8단계 §3-1: a site as the screen may know it — no address · port · database · table · driver (the server keeps them). */
export interface Site { id: string; name: string; country: string; tz: string; usable: boolean; warn_rows: number; query_timeout_s: number }
export interface SiteStatus { ok: boolean; latency_ms: number | null; connect_ms?: number; error: string | null; checked_at: string; last_ok?: string; cached: boolean;
  /** the error's class (the server's safe text — dbsource/errors: 연결 끊김 · 권한 · 조회 시간 초과 …) */ error_info?: { category?: string; kind?: string; code?: number | null } }
export interface Catalog {
  since: string | null; until: string | null; n_cached: number; models: string[];
  equipments: { equip: string; models: string[]; rows: number; last: string | null; recent: boolean; sources: string[] }[];
}
export interface DbFilter { from: string; to: string; equips: string[]; models: string[]; boundary: 'roll_complete' | 'time' }
export interface DbPreview {
  rows: number; t_min: string | null; t_max: string | null; n_equips: number; n_rolls: number; est_bytes: number;
  rows_time?: number; n_rolls_exact?: boolean; timings?: Record<string, number>; over_warn?: boolean; warn_rows?: number;
  memory?: { est_bytes: number; total_bytes: number | null; avail_bytes: number | null; warn: boolean; parts: number; new_rows?: number; add_rows?: number; add_warn?: boolean }; // O7 · F9 (가): add_rows — the data set added to
  estimate?: { expected_s: number; rows_per_s: number; rows_per_s_source: string; parts_s: { login: number; aggregate: number; download: number; cache?: number; process?: number } };
  cache?: CacheUse | null; // the site's DB row cache (time cut): slices kept, rows still to read from the DB
  plan_id?: string; // E6: the 조회 계획 a load can name (kept 30 min on the server)
  reuse?: { held_rows: number; cache_rows: number; db_rows: number; expected_s: number; expected_full_s: number };
}
/** E5b 상황 점검 (GET /sites/{id}/quick-check). */
export interface QuickCheck {
  steps: { key: string; title: string; ms: number | null; ok: boolean; note: string | null }[]; elapsed_s: number; timed_out: boolean;
  limit_s: number; usual: { ping_ms: number | null; first_row_s: number | null; rows_per_s: number | null; login_ms?: number | null };
}
/** Periodic collection into the cache (sites.yaml auto_collect, off by default). */
export interface CollectState {
  enabled: boolean; every_minutes: number; last_round?: string; last_ok?: string; ago_min?: number; last_result?: string;
  rows?: number; slices?: number; error?: (ErrorInfo & { detail: string }) | null;
}
/** A preview / load through the server's DB row cache (10-min slices). */
export interface CacheUse { pct: number; slices: number; cached_slices: number; cache_rows: number; db_rows: number; db_read?: number; slices_written?: number; ignored: string | null }
export interface CacheStatus { site: string; enabled: boolean; days: number; ignored: string | null; slices: number; rows: number; disk_bytes: number; first: string | null; last: string | null }
export interface PreviewJob {
  job_id: string; status: 'running' | 'cancelling' | 'done' | 'failed' | 'cancelled'; stage: string; progress: number; elapsed_s: number;
  stages: { key: string; title: string; state: 'done' | 'running' | 'pending'; elapsed_s: number | null }[];
  result: DbPreview | null; error_info: (ErrorInfo & { detail: string; request_id: string | null }) | null; long: boolean; note: string | null;
  cancel?: CancelState | null; // E4
}
export interface MergeCount { new: number; updated: number; skipped: number }
export interface MergeCheck { ok: boolean; reasons: string[]; new_models: string[]; target: { id: string; name: string; period: string[] | null; n_bars: number; site: string | null } | null }
export interface Transfer { rows: number; rows_total: number; bytes: number; bytes_total: number; rate_bps: number; eta_s: number | null; rows_per_s?: number; method?: string; pages?: number }
/** Final-grade distribution of bars (app/quality.distribution): NG bars left out, n = bars with a grade. */
export interface GradeDist {
  n: number; n_none: number; n_ng: number; counts: Record<'A' | 'B' | 'C' | 'D' | 'E', number>;
  shares: Record<'A' | 'B' | 'C' | 'D' | 'E', number | null>; p_le_c: number | null; p_d: number | null; p_a: number | null; score: number | null;
  p_le_b?: number | null; // H14
}
export interface TimelineRoll {
  roll_id: string; product: string; start: string | null; end: string | null; n_bars: number; n_ng: number; bar_from: number; bar_to: number;
  layers: number | null; mean: number | null; n_values: number; shape_counts: Record<string, number>; layouts: number[]; cam_off: number;
  head_cut: boolean; in_progress: boolean;
  partial?: boolean; // PLAN P3: the marks of its bars (bars · grades · bands) have not come yet
  /** bars in seconds from the roll start: [start, end] or [start, end, [restart, …]] */
  bars: ([number, number] | [number, number, number[]])[];
  /** pauses over 15 min between bars, seconds from the roll start */
  gaps: [number, number][];
  grades?: ('A' | 'B' | 'C' | 'D' | 'E' | null)[]; // final grade per bar, aligned with bars (② stripes)
  grade_ng?: boolean[]; // NG (미완) bar: its grade so far, faded and out of the distribution
  grade_dist?: GradeDist;
  main_group?: string | null; // C1: the roll's main factor group (most frequent among its B-or-worse bars)
  /** H13: per bar, where its layer grade changes — [[fraction 0…1 of the bar, letter], …] (null = no grade) */
  bands?: ([number, 'A' | 'B' | 'C' | 'D' | 'E'][] | null)[];
}
export interface TimelineEquipment {
  equip_id: string; rolls: TimelineRoll[]; model?: string | null; models?: string[]; n_rolls?: number; worst?: number | null;
  grade_dist?: GradeDist; le_c?: number | null; le_b?: number | null; // C- / B-or-worse share of its bars (sort, H14)
}
export interface Timeline { metric: string; unit: string; equipments: TimelineEquipment[]; period: [string, string] | null; site: string | null; detail?: 'bar' | 'roll' }
export interface CameraPoint { channel: string; pos: string; xy_um: [number, number]; off: boolean }
export interface Cameras { layout: number; stacking: 'X' | 'Y' | 'none'; ab_stack: [number, number]; off_layers: Record<string, number[]>; points: CameraPoint[] }
export interface ServerInfo { version: string; root: string; datasets_dir: string; meta_dir: string; logs_dir: string; settings_dir: string; home?: string | null }
/** PLAN O2 · O3 */
export interface RecomputeAll { status: 'idle' | 'running' | 'done' | 'cancelled'; total?: number; done?: number; current?: string | null; skipped?: number;
  results?: { id: string; name: string; ok: boolean; recomputed?: boolean; converted?: boolean; error?: string; seconds: number }[]; cancel?: boolean }
/** A line of the plan / the run (U-204). */
export interface AlignRow { id: string; name?: string; todo?: string; why?: string[]; rows?: number; bars?: number; eta_s?: number | null; basis?: string; room?: boolean; ready?: boolean; mem_need_gb?: number; mem_ok?: boolean; valid?: number; ng?: number; roll_fixes?: number;
  state?: 'waiting' | 'running' | 'done' | 'failed' | 'stopped' | 'held' | 'partial'; step?: string | null; eta0?: number | null; prep_rolls?: number; no_equipment_rows?: number; n?: number; total?: number; note?: string; elapsed_s?: number; corrected?: boolean; error?: string;
  before?: { bars?: { valid: number; ng: number; ng_rolls?: number }; dup?: Record<string, number> | null }; after?: { bars?: { valid: number; ng: number; ng_rolls?: number }; dup?: Record<string, number> | null }; dup?: Record<string, number> | null }
/** A computation job's public shape (app/compjobs `public`). */
export interface QJob { id: string; kind: string; status: string; stage: string | null; n: number; total: number; etaS: number | null; elapsedS: number; fraction: number; error: string | null; stages: { label: string; state: string; n: number | null; total: number | null }[] }
export interface DiskInfo { free_bytes: number; total_bytes: number; datasets_bytes: number; cache_bytes: number; warn: boolean; warning: string | null }

// ---- ③ roll matrix
export type ColMode = 'bar' | 'norm' | 'cum' | 'time'; // (time: 경과 시간 — S5-21b · 5단계 차례 7 걸음 3)
export type MatrixKind = 'categorical' | 'sequential' | 'diverging' | 'grade';
export interface MatrixRow {
  roll_id: string; start: string | null; end: string | null; epoch_id: string; epoch_ids: string[];
  n_valid: number; n_ng: number; x_max: number; manual: string[]; n_cells: number; n: number;
  no_time?: number; // (경과 시간: bars without a start time — not placed · S5-27 §3)
  mean: number | null; ci_lo: number | null; ci_hi: number | null; label_counts: Record<string, number>;
  grade_dist?: GradeDist; // PLAN H7: the roll's final-grade distribution
}
export interface MatrixCells {
  row: number[]; x0: number[]; x1: number[]; uid: string[]; label: string[]; time: (string | null)[];
  value: (number | null)[]; lo: (number | null)[]; hi: (number | null)[]; sig: number[]; shape: string[];
  flags: number[]; n_layers: number[]; ref_layers: (number | null)[]; aborted: number[]; use: boolean[]; epoch_id: string[];
  /** U-133: each bar's dummy layers — only when some bar has them; in [누적 층수] they take the axis in front of its cell */
  dummy?: number[];
  /** 경과 시간 (col_mode time): where a dummy bar's dummy band starts — minutes from the roll's start (none: loaded before U-133) */
  d0?: (number | null)[];
  final_grade?: ('A' | 'B' | 'C' | 'D' | 'E' | null)[]; // PLAN H5: the bar's final grade
  grade_ratio?: (number[] | null)[]; // PLAN H6: layer-grade shares [A, B, C, D, E]
  main_group?: (string | null)[]; main_factor?: (string | null)[]; // H8: the bar's main factor (group) at its cause layer
}
export interface AbortedSegment { label: string; n_layers: number; end_time: string | null }
export interface ProfileBin { x0: number; x1: number; mean: number | null; lo: number | null; hi: number | null; n: number }
export interface RollOverride {
  kind: 'split' | 'merge'; uid: string; label: string | null; equip_id: string | null; product: string | null;
  start_time: string | null; applied: boolean; reason: string;
}
export interface RollMatrix {
  equip_id: string; product: string; metric: string; label: string; unit: string; kind: MatrixKind;
  lower_is_worse: boolean; col_mode: ColMode;
  axis: { unit: 'bar' | 'frac' | 'layers' | 'm' | 'min'; max: number; pitch_mm: number | null; bin: number | null; ng_consumed: boolean; profile_off?: string };
  roll_source: 'estimated' | 'roll_map' | 'db' | 'none'; roll_rule: 'bar1'; gap_enabled: boolean; gap_minutes: number; gap_default: number; gap_overridden: boolean; gap_db?: number;
  overrides: RollOverride[]; n_overrides: number; rolls_version: string | null; rolls_by: string | null;
  rows: MatrixRow[]; cells: MatrixCells; aborted: AbortedSegment[][]; profile: ProfileBin[];
  ranges: { auto: [number, number] | null; all: [number, number] | null }; floor: number | null;
  epochs: EpochInfo[]; hist: { start: string | null; bin_minutes: number; counts: number[] };
  period: string[] | null; n_rolls: number; n_bars: number; n_rolls_total: number;
}
export type LayerParam = 'tx' | 'ty' | 't' | 's' | 'rot' | 'residual' | 'grade' | 'margin_min';
export interface RollLayerBar {
  uid: string; label: string; pos: number; time: string | null; n_layers: number; ref_layers: number | null;
  layer_mismatch: boolean; restarts: boolean; aborted: AbortedSegment[]; usable: boolean;
  limits?: [number | null, number | null, number | null] | null; // grade / margin_min: the bar's A / B / C
  odd?: (boolean | null)[]; // parity of layer number j+1 (the odd column), null where the bar has no layer
  t_min?: (number | null)[] | null; // C5: minutes since the bar's first layer, per layer number j+1
  drops?: { layer: number; from: string; to: string }[]; // C4: where the bar's grade dropped (bar table)
}
export interface RollLayers {
  equip_id: string; product: string; roll_id: string; start: string | null; param: LayerParam; unit: string; mode: ViewMode;
  n_cols: number; max_layer: number; bars: RollLayerBar[]; values: (number | null)[][]; reference: string;
}
/** per-viewer view settings (URL → this browser → dataset default → built-in) */
export interface ViewSettings { ref: RefKind; n: number | null; ma: number }
export interface RollsUpdate { gap_enabled?: boolean; gap_minutes?: number; split_before?: string; merge_before?: string; undo?: string; reset?: boolean; base_version?: string | null }
export interface RollsResult {
  rolls_override: Record<string, unknown>; n_rolls: number; status: RollOverride[]; elapsed_s: number; timings: Record<string, number>;
  version: string; overwrote: { version: string | null; by: string | null } | null;
}

// ---- load jobs
export type StageState = 'pending' | 'running' | 'done' | 'warn';
export interface JobLog { t: number; level: 'info' | 'warn' | 'error' | 'dup' | 'ng'; msg: string; file: string | null }
export interface FileRow {
  source: string; status: string; reason: string; format: string; equip: string; product: string; bar: string | number;
  segments: string | number; ng: string | number; layers: string; encoding: string; active_fp: string;
}
export interface ConflictOption { source: string; content_hash: string; n_rows: number; in_dataset: boolean }
export interface Conflict { identity: string; options: ConflictOption[]; chosen: string; default: string; dataset_id: string }
export interface EquipProductRow {
  dataset: string; equip_id: string; product: string; n_bars: number; n_ng: number; n_layer_mismatch: number;
  period: string[] | null; active_fp: string[]; active_fp_varies: boolean; ref_layers: number[]; nominal: string[];
  nominal_default: boolean; n_rolls: number; rolls_estimated: boolean; n_epochs: number;
}
export interface LoadSummary {
  elapsed_s: number; files: Record<string, number>; n_valid_bars: number; n_ng_segments: number; n_layer_mismatch: number;
  n_quarantined: number; n_duplicates: number; n_already_loaded: number; n_conflicts: number;
  also_in_other: FileRow[]; datasets: { id: string; name: string; format: string; n_bars: number; period: string[] | null }[];
  equip_products: EquipProductRow[]; conflicts: Conflict[]; quarantined: FileRow[]; duplicates: FileRow[]; ignored: FileRow[];
  cancelled?: boolean; uploaded_at?: string; dataset_id?: string | null; merge?: MergeCount | null; split?: TimeSplit | null;
  margin_check?: { n_points: number; median_pp: number; p95_pp: number; margin_median_pp: number | null; grade_match: number | null; n_grade: number; auto_bars: number } | null;
  cache?: CacheUse | null;
  waits?: WaitSummary | null; // E5a
}
/** E5a: how often and how long a DB load waited with a cause, and the main cause. */
export interface WaitSummary { n: number; total_s: number; main: string | null }
/** E5a: the current DB wait of a load (app/jobs/waitmon.py). */
export interface WaitState {
  phase: 'connect' | 'first_row' | 'receive' | 'paused'; what: string | null; waited_s: number; rate: number | null;
  ping: { ok: boolean; rtt_ms: number | null } | null; usual: { ping_ms: number | null; first_row_s: number | null; rows_per_s: number | null };
  lights: { network: Lamp; db: Lamp; transfer: Lamp } | null; cause: { code: string; title: string; text: string } | null;
}
export type Lamp = 'ok' | 'slow' | 'bad' | 'idle';
/** DB load: where the time went — 다운로드 (DB 연결 · 미리보기 · 조회) vs 분석 (정규화 onwards). */
export interface TimeSplit { download_s: number; analysis_s: number }
/** One finished load (backend app.jobs.load_record). */
export interface LoadRecord {
  job_id: string; uploaded_at: string; finished_at: string; dataset_id: string | null; dataset_name: string | null;
  source: 'file' | 'db' | 'dispfix'; site: string | null; filter: { from: string; to: string; equips: string[]; models: string[]; boundary: string } | null;
  merge: MergeCount | null; elapsed_s: number | null; split: TimeSplit | null; n_valid_bars: number | null; n_ng_segments: number | null;
  n_layer_mismatch: number | null; n_duplicates: number | null; n_already_loaded: number | null; n_equipments: number;
  margin_check: LoadSummary['margin_check']; cache?: CacheUse | null; waits?: WaitSummary | null; n_warnings: number; warnings: string[];
}
export interface JobSnapshot {
  job_id: string; status: 'queued' | 'running' | 'cancelling' | 'done' | 'failed' | 'cancelled'; stage: string;
  stages: { key: string; title: string; state: StageState; n: number | null; total: number | null }[];
  progress: number; stage_progress: number | null; current: string; n: number; total: number;
  elapsed_s: number; eta_s: number | null; logs: JobLog[]; log_count: number; error: string | null;
  summary: LoadSummary | null; uploaded_at: string; queue_position: number | null;
  source?: 'file' | 'db'; site?: string | null; transfer?: Transfer | null; merge?: MergeCount | null; expected_s?: number | null;
  split?: TimeSplit | null;
  cancel?: CancelState | null; // E4: a cancel was asked
  not_cancellable?: 'saving' | null; // FEEDBACK_1127 F10 (가): a cancel asked while the data set is written — refused
  wait?: WaitState | null; eta_stopped?: boolean; // E5a
  pause?: { paused_s: number; holding: boolean; pages: number; rows: number } | null; // E5b
  filter?: DbFilter | null; // a DB load's conditions (E5b 범위 나누기)
}
/** ④ 원인 패널 (PLAN A3–A6, A9, A10, F1, F3): GET /bars/u/{uid}/margin-cause (barshape.cause). */
export interface CauseFactor { key: string; name: string; group: string; um: number; contrib_um: number; share: number; pct_p: number | null; column: string }
/** A11: the three groups (형상·추세 / 층별 흔들림 / 초기) — the sums of their factors. */
export interface CauseGroup { key: string; name: string; um: number; contrib_um: number; share: number; pct_p: number | null; factors: string[] }
export interface MarginCause {
  status: 'ok' | 'no_margin' | 'no_db_margin'; elapsed_ms: number; drops: { layer: number; from: string; to: string }[];
  kind: 'drop' | 'min_margin' | 'asked'; layer: number; margin: number; rate: number; grade: string | null; db_grade: string | null;
  limits: Record<'A' | 'B' | 'C', number | null>; next_limit: number | null; e_grade: boolean;
  decisive: { point: string; index: number; lw: 'L' | 'W'; axis: 'x' | 'y'; design_um: number; d_um: number };
  rates?: { point: string; lw: 'L' | 'W'; pct: number }[]; // 7-나 걸음 5 (§4-1): the eight margin rates at the decisive layer, smallest first
  layer_parts: Record<string, number>; factors: CauseFactor[]; groups: CauseGroup[];
  main_factor: string | null; main_group: string | null; conclusion: string;
  datum_bias: { bias_um: number; se_um: number; ci95: [number, number]; pct_p?: number } | null;
  // rc3 (barshape.whatif): A7 the decisive point's group / factor vectors at the layer and on every layer
  arrows?: { x: number; y: number; groups: { key: string; x: number; y: number; factors: { key: string; x: number; y: number }[] }[] };
  arrow_path?: { layer_idx: number[]; point: string; groups: Record<string, ([number, number] | null)[]> };
  // F2 the first 20 layers of the decisive point and axis
  datum_quality?: { status: 'ok' | 'few'; n: number; sd_odd_um?: number | null; sd_even_um?: number | null; slope_um_per_100?: number;
    parity_diff_um?: number | null; scale_span_um?: number | null; datum_se_um?: number | null; datum_se_pp?: number | null };
  // F4 the grades with another reference (diagnostic; the judgement is the standard Datum)
  rebase?: Record<'company' | 'mid' | 'trend', { status?: string; note?: string; final_grade?: string | null; final_margin?: number | null }>;
  // F5 the decisive camera's first 20 layers, its two Datums and the stable position
  cloud?: { points: { layer: number; odd: boolean; x: number; y: number }[]; datum: { odd: [number, number] | null; even: [number, number] | null };
    stable: [number, number] | null };
}
/** ③ 마진·Grade 탭 (GET /equipments/{eq}/margin-grade, PLAN C3 · H11). */
export interface MarginGrade {
  equip_id: string; product: string; metric: string; metric_label: string; unit: string; rolls: string[]; n_bars: number; n_worse: number;
  elapsed_ms?: number;
  ranking: { key: string; name: string; n: number; mean_pp: number | null; factors: { key: string; name: string; n: number; mean_pp: number | null }[] }[];
  points: { uid: string; label: string; final_grade: string | null; final_margin: number | null; value: number | null }[];
  line: { slope: number; intercept: number; limits: { A: number | null; B: number | null }; r: number | null; n: number;
    method?: string; leverage?: number; leverage_note?: string | null;
    cuts: Record<string, { value: number | null; text: string; already?: boolean; weak?: boolean } | null> } | null;
  by_grade: Record<string, { n: number; min?: number; q1?: number; median?: number; q3?: number; max?: number }>;
  test: { H: number; p: number; eps2: number | null; n: number; k: number } | null;
}
/** ③ 품질 사슬 (GET /equipments/{eq}/quality-chain, PLAN H9). */
export interface QualityChain {
  equip_id: string; product: string; roll_id: string; metric: string; metric_label: string; unit: string; main_factor: string | null;
  rho: number | null; first_b: number | null; first_c: number | null; conclusion: string; conclusion_fragments?: ConclusionFragment[];
  bars: { pos: number; uid: string; label: string; final_grade: string | null; final_margin: number | null; groups: Record<string, number | null>;
    factors: Record<string, number | null>; main_factor: string | null; main_group: string | null; limit_a: number | null; limit_b: number | null; limit_c: number | null; value: number | null }[];
}
/** ④ 추세 구간·사건 (GET /bars/u/{uid}/segments, PLAN T1 · B1 · X4 · X5; stored at load). */
export interface TrendSegment {
  metric: string; k_start: number; k_end: number; slope_um_per_100: number; delta_um: number; direction: number; t_hac: number;
  /** ci_* null: no slope test (a windowed signal's short segment, rc4) */
  ci_low: number | null; ci_high: number | null; class: string; fit_start: number; fit_end: number; margin_pp: number | null; index_share: number | null;
  cam_vectors: { cam: string; dx_um: number | null; dy_um: number | null }[]; pattern: string; pattern_cam: string | null; pattern_top2?: string[] | null;
}
export interface TrendEvent {
  layer: number; kind: 'step' | 'kink' | 'spike'; signal: string; size: number; t: number; comp_change: Record<string, number | null>;
  cam_change: { cam: string; dx_um: number | null; dy_um: number | null }[]; pattern: string; pattern_cam: string | null; pattern_top2?: string[] | null;
}
/** A camera's own trend segment (or boundary event) of d_x / d_y (W6 fit line). */
export interface CamSegment { cam: string; axis: 'dx' | 'dy'; k_start?: number; k_end?: number; slope_um_per_100?: number; delta_um?: number; class?: string;
  fit_start?: number; fit_end?: number; event?: string; layer?: number; size?: number }
export interface BarSegments { segments: TrendSegment[]; events: TrendEvent[]; cam_segments?: unknown[]; elapsed_ms?: number }
/** PLAN K1: a bar's result bundle (GET /bars/u/{uid}/results) — what the engine stored about it, in one answer. */
export interface BarResults extends BarSegments {
  uid: string; label: string; status: string;
  layers: { layer_idx: number[]; odd: boolean[] | null; tx?: (number | null)[]; ty?: (number | null)[]; margin: (number | null)[] | null; grade_calc: (number | null)[] | null; grade: (string | null)[] | null };
  datum: { reference: number | null; layers: number[] };
  grade: { final: string | null; shares: Record<string, number | null> | null; first_drop: number | null; final_margin: number | null;
    changes: { layer: number; from: string | null; to: string | null }[]; decisive_point: string | null };
  cause: { status: string | null; layer: number | null; groups: Record<string, number> | null; factors: Record<string, number> | null;
    main_factor: string | null; main_group: string | null; drops: unknown };
  decisive: DecisiveLayer[];
  indices: { features: Record<string, unknown>; shape_label: string; shape_kinds: string; bsi: number | null };
  flags: unknown[];
  context_keys: { equip_id: string; product: string; roll_id: string; position: number; n_in_roll: number; relative: number;
    pause_before_min: number | null; restarted: boolean; seg_no: number };
}
/** PLAN G1 · G2 · G4 · D2 (5.8): ② 설비 비교. */
export interface CompareEffect { equip: string; n_bars: number; n_rolls: number; raw: number | null; effect: number | null; ci_lo: number | null; ci_hi: number | null;
  p: number | null; q: number | null; cls: '문제' | '보통' | '우수' | '표본 적음' | '자료 부족'; bad_ratio: number | null; bad_observed: number | null; mean: number | null;
  trend?: '악화' | '개선' | '안정' | '자료 부족' | null; trend_tau?: number | null;
  sum?: import('./lib/box').BoxSum | null } // (상자 걸음 3 · §5: the final margins' five numbers)
export interface EquipTrend { days: string[]; mean: number[]; ewma: number[]; n?: number[]; tau: number | null; p: number | null; call: string }
export type CompareResult = { available: false; note: string; n_ng: number } | {
  available: true; cut: string; n_bars: number; n_ng: number; n_equipments: number; mean: number | null; tau2: number | null; summary: string;
  effects: CompareEffect[]; variance: Record<string, number>;
  levels?: { judge_min_bars: number; judge_min_rolls: number; show_min_bars: number; show_min_rolls: number; counts: Record<string, number> }; factors: { factor: string; name: string; mean_pp: number }[];
  funnel: { rate: number; n: number[]; limits: Record<'95' | '99.8', { lo: number[]; hi: number[] }>; points: { equip: string; n: number; ratio: number | null }[] };
  grid: { models: string[]; cells: { model: string; equip: string; mean: number | null; n: number }[] };
};
export type CompareEquip = { equip: string; available: false; note: string } | {
  equip: string; available: true; effect: CompareEffect | null; n_bars: number; conclusion: string; fragments?: ConclusionFragment[];
  early?: EarlyPower; variance: Record<string, number | null>;
  profile: { factor: string; name: string; diff_pp: number; ci_lo: number; ci_hi: number; mean_pp: number; all_pp: number; n: number }[];
  cameras: { cam: string; n: number }[];
  trend?: EquipTrend; tests?: { part: string; share: number; p: number | null; k: number }[];
  position?: { curve: { from: number; to: number; mean: number | null; ci: number | null; n: number }[]; pause: { diff: number; p: number; n_after: number } | null };
  direction?: { counts: number[]; bin_deg: number; mean_deg: number; R: number; z: number; p: number; n: number } | null;
};
/** PLAN K3 · K4 (common 2.4 · 2.5): what the roll and equipment know about a bar, and its reliability flags. */
export interface BaselineEntry { name: string; unit: string; value: number; median: number; q1: number; q3: number; ratio: number | null; percentile: number; n: number; few?: boolean }
export interface BarContext {
  uid: string; baseline: Record<string, BaselineEntry> | null;
  stop: { position: number | null; n_in_roll: number; pause_before_min: number | null; restarted: boolean; ng: boolean } | null;
  recurring: { layer: number; signal: string; kind: string; n_bars: number; n_roll: number; share: number }[] | null;
  change: { position: number; hits: { index: string; name: string; at: number; this: boolean }[] } | null;
  datum: { index: number; magnitude: number | null; rank: number | null; n: number; translation_md: (number | null)[]; translation_cd: (number | null)[] } | null;
  equipment: { index: string; name: string; ratio: number }[] | null;
  flags: { key: string; text: string; why: string; affects: string; tone: string }[];
}
/** K7: bars' share (B / C-or-worse) now and without each factor group / each of the top 5 factors. */
export interface WhatIfShare { n: number; now?: number; groups?: WhatIfItem[]; factors?: WhatIfItem[] }
export interface WhatIfItem { key: string; name: string; share: number; gain_pp: number }
/** PLAN O8 (GET /settings/display). */
export interface DisplayInfo {
  base: Record<string, unknown>; overrides: Record<string, unknown>; display: Record<string, unknown>;
  history: { at: string; changes: { path: string; old: unknown; new: unknown }[]; note: string | null }[];
}
/** F7 초기 20층 예측력 (② 진단 · ③ 마진·Grade). */
export interface EarlyPower { available: boolean; n?: number; note?: string; r2_loo?: number | null; auc?: number | null; n_bad?: number }
/** PLAN O6 자동 누적 (GET /accumulate). */
export interface AccumulateInfo {
  config: { enabled: boolean; site: string | null; at: string; dataset: string | null; equips: string[]; boundary: string; max_days: number };
  state: { last_round?: string; last_ok?: string; last_to?: string; last_result?: string; error?: string | null; job?: string; job_status?: string };
  next: string | null;
}
/** PLAN K5: the one-line conclusion as fragments with their links. */
export interface ConclusionFragment {
  rule: string; text: string; tone: 'weak' | 'caution' | 'info' | null; why?: string;
  link: { layer?: number; segment?: string; panel?: string; view?: string; metric?: string; bar?: string; tab?: string; bar_pos?: number } | null;
}
/** PLAN roll 3 (D-1 ~ D-3): ③ Datum 추세 (GET /equipments/{eq}/datum-trend). */
export interface DatumTrend {
  equip_id: string; product: string; rolls: string[]; cams: string[];
  bars: { uid: string; label: string; roll_id: string; ng: boolean; epoch: string; start: string; restart: boolean; pause_before_min: number | null; cam_off: boolean;
    excluded?: string | null }[]; // fix 17: left out of the change points and the conclusion (NG · 재시작 · 벗어남)
  outliers?: Record<string, number[]>;
  datum: { odd: (number | null)[][][]; even: (number | null)[][][] };
  components: Record<string, (number | null)[]>;
  change_points: Record<string, { starts: number[]; means: number[]; sigma: number | null; events: (string | null)[] }>;
  quality: Record<string, (number | null)[]>; indices: Record<string, (number | null)[]>;
  relation: { component: string; index: string; rho: number | null; rho_lag1: number | null; n: number }[];
  conclusion: { text: string; fragments?: ConclusionFragment[]; move: { text: string; bar: number | null; component: string | null }; stability: { text: string; bars: number[] };
    effect: { text: string; rho: number | null } };
}
export interface DatumMap { cams: { cam: string; dx_um: number | null; dy_um: number | null }[]; pattern: string; pattern_cam: string | null }
/** PLAN X1 (bar 2.1): the five-step explanation of a grade change, event, trend segment or index card. */
export interface ChainCam { cam: string; dx_um: number | null; dy_um: number | null; components: Record<string, [number | null, number | null]>; xi?: [number | null, number | null] }
export interface ExplainChain {
  uid: string; of: 'grade' | 'event' | 'segment' | 'index'; focus: [number, number];
  window: { before: [number, number] | null; after: [number, number] | null }; conclusion: string;
  steps: [
    { key: 'fp'; title: string; cams: ChainCam[]; pattern: string; pattern_cam: string | null; shares: Record<string, number>; main_cam: string | null; line: string },
    { key: 'layer'; title: string; values: Record<string, number | null> },
    { key: 'shape'; title: string; segment?: TrendSegment; component?: string | null; event?: TrendEvent | null; starts?: TrendSegment[];
      factors?: { key: string; name: string; contrib_um: number; pct_p: number | null; column: string }[]; decisive?: { point: string; axis: string; lw: string };
      index?: string; segments?: TrendSegment[]; values?: Record<string, number> },
    { key: 'margin'; title: string; available: boolean; note?: string; before?: number | null; after?: number | null; used_pp?: number | null; segment_pp?: number },
    { key: 'grade'; title: string; available: boolean; note?: string; final?: string | null; changes?: { layer: number; from?: string; to: string }[] },
  ];
}
/** PLAN W (bar 3.10): a bar's FP values per camera for the FP chart window (GET /bars/u/{uid}/fp-series). */
export interface FpCam {
  cam: string; pos: string; off: boolean; flag: number[]; // 0 ok · 1 cleaned (measurement) · 2 missing (OFF)
  datum: { odd: (number | null)[]; even: (number | null)[] }; limits: { x: Record<string, number> | null; y: Record<string, number> | null } | null;
  dx?: (number | null)[]; dy?: (number | null)[]; ax?: (number | null)[]; ay?: (number | null)[]; raw_dx?: (number | null)[]; raw_dy?: (number | null)[];
}
export interface FpSeries { value: string; layers: number[]; parity: number[]; time: (string | null)[] | null; grade: (string | null)[] | null; variant: string; datum_layers: [number, number]; cams: FpCam[] }
/** PLAN R (roll 2장): the roll FP run chart (GET /equipments/{eq}/fp-run). Values per column of the joined axis; when
 *  thinned (step > 1) lo / hi per column instead of v. */
export interface FpRunBar {
  uid: string; label: string; roll_id: string; i0: number; i1: number; ng: boolean; restart: boolean; n_layers: number; gap_before_min: number | null;
  dummy?: number; // U-133 (as BarDetail's)
  d0?: number; dn?: number; dest?: boolean; // U-136: asked (fp-run?dummy=), its dummy layers' columns [d0, i0) · estimated (U-135)
  t0?: string | null; t1?: string | null; l0?: number; l1?: number; // R14 the bar's times, its first / last layer shown
  n_corrected?: number; // RC5 3: its shown layers whose 보정값 differs from the 측정값
  limits?: { x: Record<string, number> | null; y: Record<string, number> | null } | null; // R14 limits=1: allowed displacement per grade
}
/** R14 a layer component on the run's columns (이동 MD · CD, 간격, 회전; µm). */
export interface FpRunComponent { key: string; name: string; unit: string; v?: (number | null)[]; lo?: (number | null)[]; hi?: (number | null)[]; ma: (number | null)[];
  lo_odd?: (number | null)[]; hi_odd?: (number | null)[]; ma_odd?: (number | null)[]; lo_even?: (number | null)[]; hi_even?: (number | null)[]; ma_even?: (number | null)[];
  lo_at?: (number | null)[]; hi_at?: (number | null)[]; lo_at_odd?: (number | null)[]; hi_at_odd?: (number | null)[]; lo_at_even?: (number | null)[]; hi_at_even?: (number | null)[]; } // (RC7 B18: bar × 100000 + layer of a thinned column's min / max)
/** RC6 MULTIWINDOW 2.3 (GET /equipments/{eq}/bar-results): uid → [label, roll, grade, margin %, shape, BSI, events, moving segments]. */
/** RC6 [롤 경향 조정 요약]: shares · medians only (no name, no measured value). */
export type RtLine = { slope: number | null; p: number | null; line: { from: number; to: number; y0: number; y1: number } | null;
  cp: { at: number; before: number; after: number } | null };
export type RtRow = { g: (number | null)[]; se: (number | null)[]; d: (number | null)[]; g_line: RtLine; d_line: RtLine };
export type RtCell = { kind: 'none' } | { kind: 'grow'; mode: string; E: number; pct?: number | null; level?: EffectLevel | null } | { kind: 'bar'; what: string[] };
/** RC8 U-15: the design margin the growth inside a bar uses — 없음 < 2 %p ≤ 작음 < 5 ≤ 큼 < 10 ≤ 등급 한 칸 (null: no design margin, the µm floor). */
export type EffectLevel = 'none' | 'small' | 'big' | 'grade';
export type RtFinding = { id: string; level: string; show: boolean; bars?: string[]; label?: string; camera?: string; signal?: string; [k: string]: unknown };
export type RtOutlier = { uid: string; label: string; kinds: string[]; events: number; kinked: boolean; stop: boolean };
export type RollTrendRoll = {
  roll: string; bars: { uid: string; label: string; skip: string | null }[]; channels: string[]; enough: boolean; why?: string; n_bars: number; n_used?: number;
  findings: RtFinding[]; outlier_bars?: RtOutlier[]; wording?: { kind: string; words: string[]; share: number; shares?: Record<string, number> };
  reset?: Record<string, { rho: number | null }>; trend_bars?: number; none?: boolean; not_judged?: string[]; detect_um?: number; // (검토 R3-3)
  series?: { uids: string[]; labels: string[]; used: boolean[]; rows: Record<string, RtRow>; cams: Record<string, RtRow>; main: string;
    rho: (number | null)[]; jitter: (number | null)[]; parity: (number | null)[]; cell: RtCell[]; bounds?: number[] };
};
export type RollTrend = { equip_id: string; product: string; rolls: RollTrendRoll[]; settings: string };
/** RC6 원인 분석 (GET /equipments/{eq}/cause — docs/RC6_CAUSE_ANALYSIS.md). */
export type CauseCand = { id: string; side: 'roll' | 'equip' | 'camera'; score: number; bundles: Record<string, number>; support: string[]; oppose: string[]; unknown: string[]; check?: string | null;
  /** 1b (F-14): the 근거 풀이's steps from the server (the configured priors) — [bundle, points, weight after]. */
  stair?: { prior: number; n: number; w0: number; steps: [string, number, number][] };
  /** 차례 5 걸음 2: the range as numbers (the Sankey's whiskers). */
  range_p?: [number, number];
  p: number; pct: string; range: [string, string]; strength: string; lean?: string | null };
export type CauseFlow = { eq: string; model: string; nodes: { id: string; col: number; n?: number }[]; links: { from: string; to: string; value: number }[]; words: Record<string, string>;
  n_rolls: number; n_read: number; enough: boolean };
export type CauseFamily = { key: string; title: string; mode?: string; per_roll: (number | null)[]; share: { common?: number | null; spread?: number | null; share: number | null; n?: number };
  facts: Record<string, boolean>; tests: Record<string, unknown>; candidates: CauseCand[]; verdict: string; sides: Record<string, { p: number; pct: string; range: [string, string] }>;
  other: string; undecided: string | null; p_other?: number; p_undecided?: number; /* (차례 5 걸음 2 — the shares as numbers) */ curves?: number[][]; ridges?: (number | null)[][]; relation?: number[][]; ratio?: number[]; series?: number[]; period_layers?: number | null; needs?: string[]; note?: string;
  arrows?: { corner: string; camera?: string; actual: (number | null)[]; expected: (number | null)[] }[]; say?: string[] }; // (RC7 6-4: cam_flip only)
/** 걸음 0 견줌줄 §0: one group of the compare row (sway: amp · period · radius: dx · dy · way) · other = its kind differs (orange). */
export type CardCmpGroup = { eq: string; product: string; same?: 'model' | 'eq'; n_hit: number; n_seen: number; amp?: number | null; period?: number | null;
  dx?: number | null; dy?: number | null; way?: 'usual' | 'reverse' | 'none' | null; other?: boolean };
export type CardCmp = { ph: 'sway' | 'radius'; me: CardCmpGroup | null; others: CardCmpGroup[]; none: boolean; stamp?: string | null };
export type CauseRoll = { roll: string; model: string | null; n_bars: number; enough: boolean; E?: Record<string, number>; E_pct?: Record<string, number | null>; D0?: Record<string, number>; jitter?: number; t0?: string | null };
/** U-183 C (backend eqview/camsigma): per equipment × camera × axis — σ µm · its other three · the whole · the place. */
export type FactorLevel = { key: string; name?: string; bar: number; roll: number | null; eqm: number | null; q25: number | null; q75: number | null; chip: 'eq' | 'roll' | 'bar' | null; n_eqm: number; n_roll: number };
export type FactorLevels = { uid: string; scope: 'eqm' | 'eq'; thresh: number; roll_told: boolean; factors: FactorLevel[] };
export type CamSigmaCam = { camera: string; c: number; axis: 'X' | 'Y'; sigma: number | null; others: number | null; all: number | null; rank: number | null; of: number; pct: number | null;
  rolls?: { roll: string; t0: string | null; sigma: number | null }[] };
export type CamSigma = { off?: boolean; eqs: Record<string, { cams: CamSigmaCam[]; n_rolls: number; n_bars: number; all4: boolean; four: number | null; stale?: { roll: string; t0: string | null }[] }>; all_median?: (number | null)[]; n?: number; missing?: number; stale?: number }; // (stale: U-194 — older-version roll files)
export type CauseCamera = { channels: string[]; relation: (number | null)[][] | null; noise: (number | null)[] | null; start_offset: (number | null)[][];
  unreadable?: { roll: string; camera: string; axis: string; why: string }[]; per_roll_flip?: { roll: string; flipped: string[] }[]; // (RC7 6-1 · 6-2)
  bands?: { roll: string; t0: string | null; rel: (number | null)[][] | null; ok: boolean[][] | null; noise: (number | null)[] | null }[] }; // (U-183 A: per roll, in time order)
export type RollHistory = { made?: string; stored_days?: number; print_lot?: string; wound?: '' | 'outer_first' | 'outer_last'; core_mm?: number; outer_mm?: number; memo?: string };
export type EquipRecord = { id: string; eq: string; at: string; kind: 'stop' | 'maintenance' | 'camera' | 'consumable' | 'other'; memo: string };
export type Cause = { equip_id: string; level: number; n_ok?: number; trend?: boolean; prior?: Record<'roll' | 'equip' | 'camera' | 'other', number>; tabs?: Record<string, boolean>; rolls: CauseRoll[]; families: CauseFamily[]; camera?: CauseCamera; found: string[]; none: boolean; unexplained: boolean; verdict: string; bounds?: number[];
  /** 사행 §8 굳힘 2 · 4: 'small' (there, under 1 µm) · 'parity' (the odd / even difference) — not a family */ sway_note?: { note: 'small' | 'parity'; amp?: number | null; period?: number | null; small_rolls?: number; parity_rolls?: number };
  records?: EquipRecord[]; roll_dims?: { core_mm: number; outer_mm: number; n: number } | null; contrib?: CauseContrib | null };
/** 차례 5 걸음 3 (D2 §8.8 · backend causeanalysis/contrib): the variation's split — Sankey A (where) · A′ (which phenomenon). */
export type CauseContrib = { enough: boolean; why: string | null; n_rolls: number; n_bars: number; rms_um?: number; chance_roll?: number | null; covered_pct?: number | null;
  where?: { roll: number; bar: number; layer: number; ci?: Record<'roll' | 'bar' | 'layer', [number, number] | null> };
  modes?: { mode: string; share: number; roll: number; bar: number; layer: number; ci?: [number, number] | null }[];
  families?: { key: string; mode: string | null; sized: boolean; x?: number; q?: number | null; ci_q?: [number, number] | null; chance_q?: number | null; chance_x?: number | null; shape?: string | null; n_fit?: number }[];
  rest?: number; fold?: { A: 'none' | 'merge' | 'all'; families: Record<string, boolean> }; n_boot: number; cam_step?: boolean; ci_rb?: [number, number] | null };
export type CauseCase = { id: string; eq: string; family: string; candidate: string; answer: '맞음' | '아님' | '모름'; memo: string; rolls: string[]; at: string };
/** RC6 5-1 · D31 every layer at once (GET /equipments/{eq}/fp-layers): values [layer][camera][x, y] µm, three kinds. */
export type FpLayersBar = { channels?: string[]; uid: string; label: string; roll: string; ng: boolean; t0: string | null; t1: string | null; layer: number[]; odd: boolean[];
  raw: (number | null)[][][]; actual: (number | null)[][][]; rel: (number | null)[][][]; datum_odd: (number | null)[][]; datum_even: (number | null)[][] };
export type FpLayers = { equip_id: string; product: string; rolls: string[]; cams: { name: string; corner: string | null; xy: [number, number] }[]; bars: FpLayersBar[] };
/** RC6 4-5 진단 (design 8.1 — GET /equipments/{eq}/roll-diagnosis). */
export type DiagEvidence = { id: string; text: string; kind: 'info' | 'support' | 'oppose' | 'unknown'; link?: { tab?: string; bar?: string; row?: string } | null; need?: string };
export type DiagCand = { id: string; side: 'roll' | 'equip' | 'camera'; cases: string[]; score: number; p: number; pct: string; range: [string, string]; range_p?: [number, number]; strength: string;
  support: { fact: string; text: string; bundle: string }[]; oppose: { fact: string; text: string; bundle: string }[]; check: string; lean?: string | null };
export type Diagnosis = {
  equip_id: string; product: string; rolls: string[]; level: number; head: { inside: string; rho: string | null; rho_v?: number | null; along: string }; impact: string;
  margin_line?: string | null; // (RC8 U-16: the growth as the design margin it uses)
  margin_parts?: { none: number; small: number; big: number; grade: number; no_margin: number; all_no_margin: boolean; bounds: number[]; margin_um: number | null } | null; // (rc10 #31: the line's numbers)
  evidence: DiagEvidence[]; found: string[]; candidates: DiagCand[]; sides: Record<string, { p: number; pct: string; range: [string, string] }>;
  other: string | null; undecided: string | null; verdict: string; families?: { key: string; title: string; verdict: string }[]; // (RC7 N1 ~ N4: ⑤'s findings — the conclusion is the first one's)
  
  factors: { id: string; quantity: string | null; match: string[]; against: string[]; unknown: string[]; strength: string; excluded: boolean }[];
  requests: { id: string; what: string; ease: number; where: string; link: string | null; ready: boolean; received?: boolean; why: string; pairs: string[][] }[]; // (ready: the place exists now — 검토 R4-2)
  trust: { rolls: number; bars: number; used: number; limits: string[] };
};

export interface RolltrendSummary {
  rolls: { all: number; made: number; analysed: number; bars: number; too_few: number; failed: number; failed_kinds: Record<string, number>; rows_missing?: number };
  growth_um: { p50: number | null; p90: number | null; p99: number | null }; jitter_um: number | null; trend_bar_share: number | null;
  effect_levels?: Record<EffectLevel, number> | null; reset_why?: Partial<Record<'no_main' | 'few_pairs' | 'other', number>>; margin_used_um_p50?: number | null; no_margin_bar_share?: number | null; // (RC8 U-18)
  reset: Record<string, number>; wording: Record<string, number>; cases_top: [string, number][]; outlier_bar_share: Record<string, number>; outlier_any?: number;
  near_threshold: number | null; periodic: { share: number | null; median_layers: number | null }; camera_suspect_equipments: number;
  recommend: { key: string; now: number | null; suggest: number | null; why: string }[]; settings: Record<string, number>;
}
export interface BarResults { cols: string[]; bars: Record<string, [string, string, string | null, number | null, string | null, number | null, number, number]> }
/** rc4: a bar's cameras' own moving segments and events (GET /equipments/{eq}/fp-run-cams). */
export interface FpRunCams { bars: Record<string, { segments: { cam: string; axis: 'dx' | 'dy'; k_start: number; k_end: number; class: string; slope_um_per_100: number | null }[];
  events: { cam: string; axis: 'dx' | 'dy'; layer: number; kind: string; size_um?: number | null }[] }> }
/** rc4: ② 진단 "먼저 움직이는 카메라" (GET /equipments/{eq}/cam-lead). */
export interface CamLead {
  equip_id: string; n_bars: number; n_moved: number; n_led: number; n_events: number; few: boolean; min_bars: number; lead_layers: number;
  cams: { cam: string; lead: number; lead_share: number | null; events: number; event_share: number | null }[]; top: string | null;
}
export interface FpRunSeries {
  /** axis 'm': a mode row (RC6 4-2 — cam = Tx · Ty · Sx · Sy · rot · shear · Kx · Ky) */
  cam: string; axis: 'x' | 'y' | 'm'; v?: (number | null)[]; lo?: (number | null)[]; hi?: (number | null)[]; ma: (number | null)[];
  /** RC6 4.8: a thinned answer's columns per parity (min · max · moving average of the odd / the even layers only) */
  lo_odd?: (number | null)[]; hi_odd?: (number | null)[]; ma_odd?: (number | null)[]; lo_even?: (number | null)[]; hi_even?: (number | null)[]; ma_even?: (number | null)[];
  lo_at?: (number | null)[]; hi_at?: (number | null)[]; lo_at_odd?: (number | null)[]; hi_at_odd?: (number | null)[]; lo_at_even?: (number | null)[]; hi_at_even?: (number | null)[]; // (RC7 B18: bar × 100000 + layer of a thinned column's min / max)
  datum: { bar: number; odd: number | null; even: number | null; sd: number | null }[];
  /** U-136: the dummy layers' values in their own columns (dv — full detail · dlo / dhi — thinned); drawn apart only */
  dv?: (number | null)[]; dlo?: (number | null)[]; dhi?: (number | null)[];
  slope: { bar: number; slope_um_per_100: number | null; sd: number | null }[];
}
export interface FpRun {
  equip_id: string; product: string; rolls: string[]; value: string; ng: boolean; layers: string | null; ma: number;
  x: number; window: [number, number]; step: number; bars: FpRunBar[]; hidden_ng: number; /** 검토 S8-13b §2-2: bars with no computed layer table (too short …) */ no_cams?: number; missing_range: number;
  dummy?: string; dummy_have?: { rec: number; est: number }; dummy_cols?: boolean[]; // U-136 (asked only)
  series: FpRunSeries[]; components?: FpRunComponent[]; layer_of: { bar: number[]; layer: number[]; odd: boolean[]; grade?: (number | null)[]; corrected?: boolean[] }; // RC5 3
}
/** PLAN B5: a decisive layer (GET /bars/u/{uid}/decisive). */
export interface DecisiveLayer { layer: number; kind: 'overlap' | 'margin' | 'tilt' | 'bow'; side?: string; drop_pp?: number; final?: boolean; influence?: number }
/** PLAN B9: an index card's conclusion (GET /bars/u/{uid}/story). */
export interface IndexStory { index: string; sentence: string; segments: TrendSegment[]; events: TrendEvent[]; decisive: DecisiveLayer[] }
/** A8 만약 분석 (GET /bars/u/{uid}/whatif). */
export interface WhatIf {
  status: string; elapsed_ms: number; drop: string[]; layer_idx: number[]; margin: (number | null)[]; margin_orig: (number | null)[];
  final_grade: string | null; final_grade_orig: string | null; final_margin: number | null;
  drops: { layer: number; from: string; to: string }[]; drops_orig: { layer: number; from: string; to: string }[];
}
/** E4: request → now (or → cancelled), what it waits for, the time it took, whether the socket had to be shut. */
/** U-130 (GET /equipments/{eq}/stacktime). */
export interface StackTime { has_times: boolean; bars: { uid: string; label: string; roll_id: string; cycle_s: number | null; pauses: number; late: number; longest_pause_s: number | null; late_at?: [number, number, number, boolean][] }[];
  per_roll: Record<string, { cycle_s: number | null; pauses: number }> }
export interface CancelState { elapsed_s: number; waiting_for: string | null; cancel_s: number | null; forced: boolean }

// always same-origin: the dev proxy (vite), app.web (single) or app.proxy (split) forward /api — no CORS
export const BASE = '/api';
/** Control requests (sites, loads, …) still fail after this; screen data (get) waits as long as the server
 *  computes (PLAN P5) — the screen shows "계산 중 (n초)" and, after a minute, [계속 기다리기 | 취소]. */
export const TIMEOUT_MS = 10_000;
/** One GET per URL, shared by every screen part that asks for it; aborted when its last cancelling user
 *  leaves (a superseded selection, PLAN P6) unless a user that cannot cancel shares it (pinned). */
interface Flight { p: Promise<unknown>; ctl: AbortController; users: number; pinned: boolean; settled: boolean }
const cache = new Map<string, Flight>();

/** A failed request, with what the screen shows: status, request path and the server's request ID. */
/** A classified DB error body (backend barshape/dbsource/errors.py). */
export interface ErrorInfo { kind: 'timeout' | 'permission' | 'input' | 'connection' | 'memory' | 'internal'; category: string; stage: string; elapsed_s: number; field?: string | null; code?: number | null }

// prerelease RF3: no English on a screen — the status in words, the server's common English details in Korean
const STATUS_KO: Record<number, string> = { 400: '요청이 맞지 않음', 404: '찾을 수 없음', 409: '할 수 없는 상태', 413: '너무 큼', 422: '요청이 맞지 않음', 500: '서버 오류', 502: '서버 오류', 503: '서버가 바쁨' };
const DETAIL_KO: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^unknown equipment (.+)$/i, (m) => `설비 ${m[1]} 이(가) 이 데이터셋에 없음`],
  [/^unknown bar (.+)$/i, (m) => `bar ${m[1]} 이(가) 이 데이터셋에 없음`],
  [/^unknown dataset (.+)$/i, (m) => `데이터셋 ${m[1]} 이(가) 없음`],
  [/^unknown job (.+)$/i, (m) => `작업 ${m[1]} 이(가) 없음 (서버를 다시 켰을 수 있음)`],
  [/^unknown roll (.+)$/i, (m) => `롤 ${m[1]} 이(가) 없음`],
  [/^unknown product (.+) for (.+)$/i, (m) => `제품 모델 ${m[1]} 이(가) 설비 ${m[2]} 에 없음`],
  [/^unknown segment (.+)$/i, (m) => `조각 ${m[1]} 이(가) 없음`],
  [/^bar (.+) has no camera rows$/i, (m) => `bar ${m[1]} 에 카메라 값이 없음`],
  [/^rolls= is required/i, () => '롤을 고르지 않음'],
  [/^not found$/i, () => '없음'],
];
function koDetail(d: string): string { for (const [re, f] of DETAIL_KO) { const m = d.match(re); if (m) return f(m); } return d; }

export class ApiError extends Error {
  info: ErrorInfo | null = null;
  constructor(public status: number | 'timeout' | 'network' | 'cancelled' | 'unreadable', public path: string, public detail: string, public requestId: string | null) {
    super(`${status === 'timeout' ? `${TIMEOUT_MS / 1000}초 안에 응답 없음` : status === 'network' ? '서버에 연결할 수 없음 (서버가 꺼졌거나 네트워크가 끊김)' : status === 'cancelled' ? '취소됨' : status === 'unreadable' ? '서버의 답을 읽을 수 없음' : `${status}${STATUS_KO[status] ? ` ${STATUS_KO[status]}` : ''}`} ${path}${detail ? ` — ${koDetail(detail)}` : ''}${requestId ? ` (요청 ID ${requestId})` : ''}`);
  }
}

// the viewer's dataset: every content query names it (the server has no "active" dataset)
let dataset: string | null = null;
export const currentDataset = () => dataset;
export function setApiDataset(id: string | null) { dataset = id; }
/** The viewer's dataset for components under the dataset gate (they remount when it changes, so a
 *  plain read is current — unlike the store, which the gate updates after its children mounted). */
export const useDatasetId = (): string | null => dataset;
const DATASET_PATHS = ['/equipments', '/bar', '/bars/', '/timeline', '/compare', '/reports', '/settings/floors', '/ops/rolltrend', '/jobs', '/explorer', '/eqview']; // (7단계 차례 5: the group Sankey's /eqview/flow · RC8 묶음 C: the server jobs work on the viewer's dataset)

function withDataset(path: string): string {
  if (!dataset || !DATASET_PATHS.some((p) => path.startsWith(p)) || /[?&]dataset=/.test(path)) return path;
  return `${path}${path.includes('?') ? '&' : '?'}dataset=${encodeURIComponent(dataset)}`;
}

async function request(method: string, path: string, init: RequestInit = {}, timeout: number | null = TIMEOUT_MS): Promise<Response> {
  const ctl = new AbortController();
  let timedOut = false;
  const timer = timeout != null ? setTimeout(() => { timedOut = true; ctl.abort(); }, timeout) : null;
  const outer = init.signal;
  const follow = () => ctl.abort();
  outer?.addEventListener('abort', follow, { once: true });
  let r: Response;
  try {
    r = await fetch(BASE + path, { ...init, method, signal: ctl.signal });
  } catch {
    const status = timedOut ? 'timeout' : ctl.signal.aborted ? 'cancelled' : 'network';
    throw new ApiError(status, BASE + path, '', null); // (the browser's own words — "TypeError: Failed to fetch" — say nothing more: RF3)
  } finally {
    if (timer) clearTimeout(timer);
    outer?.removeEventListener('abort', follow);
  }
  if (!r.ok) {
    const text = await r.text().catch(() => '');
    let detail = text.slice(0, 300);
    let rid = r.headers.get('x-request-id');
    let info: ErrorInfo | null = null;
    try {
      const j = JSON.parse(text) as { detail?: unknown; request_id?: string } & Partial<ErrorInfo>;
      detail = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail ?? j).slice(0, 300);
      rid = j.request_id ?? rid;
      if (j.kind && j.category) info = { kind: j.kind, category: j.category, stage: j.stage ?? '', elapsed_s: j.elapsed_s ?? 0, field: j.field, code: j.code };
    } catch { /* plain text */ }
    const err = new ApiError(r.status, BASE + path.split('?')[0], detail, rid);
    err.info = info;
    throw err;
  }
  return r;
}

// the cancel signal of the screen part that is asking (useAsync sets it around its request function)
let ambient: AbortSignal | null = null;
export function withSignal<T>(signal: AbortSignal | null, fn: () => T): T {
  const prev = ambient;
  ambient = signal;
  try { return fn(); } finally { ambient = prev; }
}

/** 검토 R5-1: an answer the browser cannot read (a server writing NaN — "Unexpected token 'N' … is not valid JSON") is
 *  said in words, with the request ID; its text is not shown */
async function readJson<T>(r: Response, path: string): Promise<T> {
  const text = await r.text();
  try { return JSON.parse(text) as T; } catch { throw new ApiError('unreadable', path.split('?')[0], '', r.headers.get('X-Request-ID')); }
}

const retriable = (e: unknown) => e instanceof ApiError
  && (e.status === 'network' || (typeof e.status === 'number' && e.status >= 500));

/** Screen data: no fixed time limit (the server may compute for a while — PLAN P5), one automatic retry after a
 *  network error or a 5xx, shared per URL, cancelled when every asking screen part has moved on (P6). */
const windows: string[] = [];
/** The zoomed FP run windows kept: the last few (moving back and forth asks nothing), older settled ones let go. */
function keepFew(url: string, n = 8) {
  windows.push(url);
  while (windows.length > n) { const old = windows.shift()!; const f = cache.get(old); if (f?.settled) cache.delete(old); }
}

export function get<T>(path: string): Promise<T> {
  const url = withDataset(path);
  let f = cache.get(url);
  if (!f) {
    const ctl = new AbortController();
    const once = () => request('GET', url, { signal: ctl.signal }, null).then((r) => readJson<unknown>(r, url));
    const p = once().catch((e: unknown) => {
      if (ctl.signal.aborted || !retriable(e)) throw e;
      return new Promise((res) => setTimeout(res, 1000)).then(once);
    });
    const nf: Flight = { p, ctl, users: 0, pinned: false, settled: false };
    p.then(() => { nf.settled = true; }, () => { nf.settled = true; if (cache.get(url) === nf) cache.delete(url); });
    cache.set(url, nf);
    if (/\/fp-run\?.*[?&]x0=/.test(url)) keepFew(url); // (RC8 묶음 D: a zoomed run's windows — a few MB each, fetched ahead)
    f = nf;
  }
  const sig = ambient;
  if (!sig) {
    f.pinned = true;
    return f.p as Promise<T>;
  }
  const ff = f;
  ff.users += 1;
  return new Promise<T>((resolve, reject) => {
    const leave = () => {
      ff.users -= 1;
      if (ff.users <= 0 && !ff.pinned && !ff.settled) {
        ff.ctl.abort();
        if (cache.get(url) === ff) cache.delete(url);
      }
    };
    const onAbort = () => { leave(); reject(new ApiError('cancelled', BASE + url.split('?')[0], '', null)); };
    if (sig.aborted) { onAbort(); return; }
    sig.addEventListener('abort', onAbort, { once: true });
    ff.p.then(
      (v) => { sig.removeEventListener('abort', onAbort); ff.users -= 1; resolve(v as T); },
      (e: unknown) => { sig.removeEventListener('abort', onAbort); ff.users -= 1; reject(e); },
    );
  });
}

/** [취소] of a long wait: abort every screen request still running (each shows "취소됨" and [다시 시도]) and stop the
 *  server jobs this window watches (RC8 묶음 C: on the server too — E4). */
export function cancelAll() {
  for (const [url, f] of cache) {
    if (!f.settled) { f.ctl.abort(); cache.delete(url); }
  }
  for (const s of jobs.values()) if (s?.job_id && s.status === 'running') void send('POST', withDataset(`/jobs/${s.job_id}/cancel`)).catch(() => {});
}

// ---- RC8 묶음 C (RC8_REVIEW 1.5 · E1 ~ E4): the long calculations as server jobs -----------------------------------------
export interface JobStage { key: string; label: string; state: 'done' | 'running' | 'waiting'; n: number | null; total: number | null; s: number }
export interface JobSnap {
  job_id: string | null; kind: string; status: 'running' | 'done' | 'failed' | 'cancelled'; stage?: string; stages?: JobStage[];
  n?: number; total?: number; note?: string; fraction?: number; elapsed_s?: number; eta_s?: number | null; error?: string | null;
  has_file?: boolean; ready?: boolean; result?: { made: number; failed: number } | null;
}
const jobs = new Map<string, JobSnap | null>();
const jobSubs = new Set<() => void>();
let jobsList: JobSnap[] = [];
const setJob = (key: string, s: JobSnap | null) => { jobs.set(key, s); jobsList = [...jobs.values()].filter((x): x is JobSnap => !!x); jobSubs.forEach((f) => f()); };
/** v0.7.0 G5: every job this window watches now (the status line shows them at once, before its next look at /jobs). */
export function useWatchedJobs(): JobSnap[] {
  return useSyncExternalStore((f) => { jobSubs.add(f); return () => { jobSubs.delete(f); }; }, () => jobsList);
}
/** React: the job watched under `key` (null when none runs) — LoadState shows its stages. */
export function useJob(key: string | null): JobSnap | null {
  return useSyncExternalStore((f) => { jobSubs.add(f); return () => { jobSubs.delete(f); }; }, () => (key ? jobs.get(key) ?? null : null));
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Watch a started job until it ends (the screen may have gone: the job runs on, a screen come back to watches it again). */
export async function watchJob(key: string, first: JobSnap): Promise<JobSnap> {
  let s = first, wait = 150;
  setJob(key, s.status === 'running' ? s : null);
  while (s.status === 'running' && s.job_id) {
    await pause(wait); wait = Math.min(600, wait * 2);
    s = await get0<JobSnap>(withDataset(`/jobs/${s.job_id}`));
    setJob(key, s.status === 'running' ? s : null);
  }
  if (s.status === 'cancelled') throw new ApiError('cancelled', `/jobs/${s.job_id}`, '', null);
  if (s.status === 'failed') throw new ApiError(500, `/jobs/${s.job_id}`, s.error ?? '', null);
  return s;
}
async function get0<T>(path: string): Promise<T> { const r = await request('GET', path, {}, null); return readJson<T>(r, path); }
/** The heavy step of the rolls as a server job (what: the answer's kind), then the answer itself (read). */
function viaJob<T>(what: 'rolltrend' | 'diagnosis' | 'cause', eq: string, p: { product?: string | null; rolls: string[]; exclude?: string[]; dataset?: string | null }, read: () => Promise<T>): Promise<T> {
  const key = what; // (one of each kind is watched in a window — the panel that waits for it shows it)
  return send<JobSnap>('POST', withDataset(`/jobs/prepare${q({ what, eq, product: p.product, rolls: p.rolls.join(','), exclude: (p.exclude ?? []).join(','), dataset: p.dataset })}`)) // (G5 ③: a 2판 window's data set — the old store has none there)
    .then((s) => (s.ready ? s : watchJob(key, s))).then(read);
}

let datasetsFlight: Promise<DatasetInfo[]> | null = null;

/** Drop the kept answers whose address holds `part` (after an edit the next read asks the server again). */
export function forgetCached(part: string) { for (const k of [...cache.keys()]) if (k.includes(part)) cache.delete(k); }

export function clearCache() {
  cache.clear();
  datasetsFlight = null;
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await request(method, path, {
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }, null);
  return readJson<T>(r, path);
}

const q = (params: Record<string, string | number | null | undefined>) => {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v != null && v !== '') s.set(k, String(v)); });
  const t = s.toString();
  return t ? `?${t}` : '';
};

/** v0.7.0 G3: the explorer's tree (equipment → product model → roll) and one roll's bars. */
export interface ExplorerRoll { roll: string; n_bars: number; n_all: number; worst: string | null; start: string | null; end: string | null }
export interface ExplorerTree { equipments: { equip: string; n_bars: number; products: { product: string; n_bars: number; rolls: ExplorerRoll[] }[] }[]; n_rolls: number; n_bars: number }
export interface ExplorerBar { uid: string; bar_id: number; label: string; status: string; n_layers: number; grade: string | null; start: string | null }

export const api = {
  explorer: () => get<ExplorerTree>('/explorer'),
  explorerBars: (eq: string, product: string, roll: string) => get<ExplorerBar[]>(`/explorer/bars${q({ eq, product, roll })}`),
  settings: () => get<AppSettings>('/settings'),
  equipments: () => get<EquipmentSummary[]>('/equipments'),
  bars: (eq: string, product?: string | null, dataset?: string | null) => get<{ equip_id: string; product: string; bars: BarSummary[] }>(`/equipments/${encodeURIComponent(eq)}/bars${q({ product, dataset })}`), // (v0.7: a 2판 window names its data set)
  bar: (eq: string, bar: number, ref: RefKind, n: number | null, product?: string | null, mode: ViewMode = 'all') =>
    get<BarDetail>(`/bars/${encodeURIComponent(eq)}/${bar}${q({ ref, n, product, mode })}`),
  barNeighbors: (uid: string) => get<BarNeighbors>(`/bar/neighbors${q({ uid })}`),
  barPrefix: (uid: string, n: number | null) => get<BarPrefix>(`/bar/prefix${q({ uid, n })}`),
  marginGrade: (eq: string, product: string | null, metric: string, rolls: string[]) =>
    get<MarginGrade>(`/equipments/${encodeURIComponent(eq)}/margin-grade${q({ product, metric, rolls: rolls.join(',') || null })}`),
  qualityChain: (eq: string, roll: string, product: string | null, metric: string | null) =>
    get<QualityChain>(`/equipments/${encodeURIComponent(eq)}/quality-chain${q({ roll, product, metric })}`),
  segments: (uid: string) => get<BarSegments>(`/bars/u/${encodeURIComponent(uid)}/segments`),
  camSegments: (uid: string, dataset?: string | null) => get<Omit<BarSegments, 'cam_segments'> & { cam_segments: CamSegment[] }>(`/bars/u/${encodeURIComponent(uid)}/segments?cams=true${dataset ? `&dataset=${encodeURIComponent(dataset)}` : ''}`),
  overlap: (uid: string, dataset: string | null = null) => get<{ design: number[][]; polygon: number[][]; area_kept: number; edges: { layer: number; from: number; to: number; length_um: number }[] } | null>(
    `/bars/u/${encodeURIComponent(uid)}/overlap${q({ dataset })}`),
  decisive: (uid: string) => get<{ layers: DecisiveLayer[] }>(`/bars/u/${encodeURIComponent(uid)}/decisive`),
  results: (uid: string) => get<BarResults>(`/bars/u/${encodeURIComponent(uid)}/results`),
  // (v0.7 step 4: `dataset` — a 2판 window names its own; none = the viewer's, added by withDataset as before)
  fpRun: (eq: string, p: { dataset?: string | null; product?: string | null; rolls: string[]; value: string; ng: boolean; layers: string | null; ma: number; ma_by?: 'layers' | 'parity'; max_points: number; x0?: number | null; x1?: number | null; limits?: boolean;
    rows?: 'cams' | 'modes'; part?: 'all' | 'repeat' | 'flow'; dummy?: string | null }) =>  // (RC6 4-2: the mode rows · the repeat / flow part)
    get<FpRun>(`/equipments/${encodeURIComponent(eq)}/fp-run${q({ product: p.product, rolls: p.rolls.join(','), value: p.value, ng: p.ng ? 1 : 0, layers: p.layers, ma: p.ma, ma_by: p.ma_by && p.ma_by !== 'layers' ? p.ma_by : null, max_points: p.max_points, x0: p.x0, x1: p.x1, limits: p.limits ? 1 : null,
      rows: p.rows && p.rows !== 'cams' ? p.rows : null, part: p.part && p.part !== 'all' ? p.part : null, dummy: p.dummy || null, dataset: p.dataset })}`),
  /** RC6 MULTIWINDOW 2.3: the chosen rolls' bars' results in one small table (the 위치 정보 줄). */
  barResults: (eq: string, p: { product?: string | null; rolls: string[]; dataset?: string | null }) =>
    get<BarResults>(`/equipments/${encodeURIComponent(eq)}/bar-results${q({ product: p.product, rolls: p.rolls.join(','), dataset: p.dataset })}`),
  fpRunCams: (eq: string, p: { dataset?: string | null; product?: string | null; rolls: string[]; ng: boolean }) =>
    get<FpRunCams>(`/equipments/${encodeURIComponent(eq)}/fp-run-cams${q({ product: p.product, rolls: p.rolls.join(','), ng: p.ng ? 1 : 0, dataset: p.dataset })}`),
  camLead: (eq: string) => get<CamLead>(`/equipments/${encodeURIComponent(eq)}/cam-lead`),
  qualityReportUrl: (eqs?: string[]) => `${BASE}${withDataset(`/reports/quality.xlsx${q({ eqs: eqs?.length ? eqs.join(',') : null })}`)}`,
  fpRunXlsxUrl: (eq: string, p: { dataset?: string | null; product?: string | null; rolls: string[]; value: string; ng: boolean; layers: string | null; ma: number; parity?: string; x0?: number; x1?: number; turn?: string }) =>
    `${BASE}${withDataset(`/equipments/${encodeURIComponent(eq)}/fp-run.xlsx${q({ product: p.product, rolls: p.rolls.join(','), value: p.value, ng: p.ng ? 1 : 0, layers: p.layers, ma: p.ma, parity: p.parity && p.parity !== 'all' ? p.parity : null, x0: p.x0, x1: p.x1, dataset: p.dataset, turn: p.turn })}`)}`,
  fpSeries: (uid: string, value: 'rel' | 'actual' | 'both' | 'raw', dataset?: string | null) => get<FpSeries>(`/bars/u/${encodeURIComponent(uid)}/fp-series${q({ value, ...(dataset ? { dataset } : {}) })}`),
  fpXlsxUrl: (uid: string, dataset?: string | null) => `${BASE}${withDataset(`/bars/u/${encodeURIComponent(uid)}/fp-series.xlsx${dataset ? `?dataset=${encodeURIComponent(dataset)}` : ''}`)}`,
  compare: (cut: string) => get<CompareResult>(`/compare${q({ cut })}`),
  compareEquip: (eq: string, cut: string) => get<CompareEquip>(`/compare/equip/${encodeURIComponent(eq)}${q({ cut })}`),
  context: (uid: string) => get<BarContext>(`/bars/u/${encodeURIComponent(uid)}/context`),
  conclusion: (uid: string) => get<{ fragments: ConclusionFragment[]; text: string }>(`/bars/u/${encodeURIComponent(uid)}/conclusion`),
  rollConclusion: (eq: string, p: { product?: string | null; rolls: string[] }) =>
    get<{ fragments: ConclusionFragment[]; text: string }>(`/equipments/${encodeURIComponent(eq)}/roll-conclusion${q({ product: p.product, rolls: p.rolls.join(',') })}`),
  equipWhatIf: (eq: string, cut: string) =>
    get<{ cut: string; equip: string; cap: number } & WhatIfShare>(`/equipments/${encodeURIComponent(eq)}/whatif-equip${q({ cut })}`),
  rollWhatIf: (eq: string, p: { product?: string | null; rolls: string[]; cut: string }) =>
    get<{ cut: string; rolls: ({ roll_id: string } & WhatIfShare)[] }>(
      `/equipments/${encodeURIComponent(eq)}/whatif-rolls${q({ product: p.product, rolls: p.rolls.join(','), cut: p.cut })}`),
  recurring: (eq: string, p: { product?: string | null; rolls: string[]; dataset?: string | null }) =>
    get<{ roll_id: string; layer: number; from: number; to: number; signal: string; kind: string; n_bars: number; n_roll: number }[]>(
      `/equipments/${encodeURIComponent(eq)}/recurring${q({ product: p.product, rolls: p.rolls.join(','), dataset: p.dataset })}`),
  datumTrend: (eq: string, p: { product?: string | null; rolls: string[] }) =>
    get<DatumTrend>(`/equipments/${encodeURIComponent(eq)}/datum-trend${q({ product: p.product, rolls: p.rolls.join(',') })}`),
  /** 걸음 0 견줌줄 §0 ~ §2 (rc9 · step 2): the card's compare row — this group beside ≤ 6 others, from the phenomenon map only. */
  cardCmp: (ph: 'sway' | 'radius', eq: string, product: string) => get<CardCmp>(`/eqview/cardcmp${q({ ph, eq, product })}`),
  /** 7단계 차례 5 걸음 1: the group Sankey of one equipment × model (backend eqview/flow — counts only). */
  eqviewFlow: (eq: string, model: string, rolls: string[], exclude: string[] = []) =>
    get<CauseFlow>(`/eqview/flow${q({ eq, model, rolls: rolls.join(','), exclude: exclude.join(',') })}`),
  cause: (eq: string, p: { rolls: string[]; exclude?: string[] }) =>
    viaJob('cause', eq, p, () => get<Cause>(`/equipments/${encodeURIComponent(eq)}/cause${q({ rolls: p.rolls.join(','), exclude: (p.exclude ?? []).join(',') })}`)),
  /** U-180 (검토 S7-93a): the cause window's rolls — every phenomenon's L1 state per roll (read by name). */
  rollStates: (eq: string, rolls: string[]) => get<{ eq: string; phenomena: string[]; rolls: Record<string, Record<string, 'hit' | 'none' | 'unseen' | 'pending'>>; missing: string[] }>(`/eqview/rollstates${q({ eq, rolls: rolls.join(',') })}`),
  /** U-183 C: how much each camera shakes — one equipment's rolls' σ with the places of the whole (the kept files' sigma). */
  camSigma: (eq: string) => get<CamSigma>(`/eqview/camsigma${q({ eq })}`),
  /** U-194 (검토 S7-135 ②): the 설비 분석 job started by the user — the labels left · then the older-version roll files made again. */
  eqviewStart: () => send<unknown>('POST', withDataset('/eqview/phenom/start?waiter=camsigma')),
  rollHistory: (eq: string, rolls: string[]) => get<{ equip_id: string; history: Record<string, RollHistory> }>(`/equipments/${encodeURIComponent(eq)}/roll-history${q({ rolls: rolls.join(',') })}`),
  rollHistorySet: (eq: string, roll: string, row: RollHistory) => send<{ roll: string; row: RollHistory }>('PUT', withDataset(`/equipments/${encodeURIComponent(eq)}/roll-history/${encodeURIComponent(roll)}`), row),
  equipRecords: (eq: string) => get<{ equip_id: string; records: EquipRecord[] }>(`/equipments/${encodeURIComponent(eq)}/equip-records${q({})}`),
  equipRecordAdd: (eq: string, r: { at: string; kind: EquipRecord['kind']; memo: string }) => send<EquipRecord>('POST', withDataset(`/equipments/${encodeURIComponent(eq)}/equip-records`), r),
  equipRecordDelete: (eq: string, id: string) => send<{ deleted: string }>('DELETE', withDataset(`/equipments/${encodeURIComponent(eq)}/equip-records/${encodeURIComponent(id)}`)),
  causeCases: (eq: string) => get<{ equip_id: string; cases: CauseCase[]; others?: CauseCase[] }>(`/equipments/${encodeURIComponent(eq)}/cause/cases${q({})}`),
  causeCaseAdd: (eq: string, c: Omit<CauseCase, 'id' | 'eq' | 'at'> & { again?: boolean }) => {
    const path = withDataset(`/equipments/${encodeURIComponent(eq)}/cause/cases`);
    return send<CauseCase>('POST', path, c).then((r) => { cache.delete(withDataset(`/equipments/${encodeURIComponent(eq)}/cause/cases${q({})}`)); return r; }); // (the list read again)
  },
  /** RC7 N10: take a checked candidate back. */
  causeCaseDelete: (eq: string, id: string) =>
    send<{ deleted: string }>('DELETE', withDataset(`/equipments/${encodeURIComponent(eq)}/cause/cases/${encodeURIComponent(id)}`))
      .then((r) => { cache.delete(withDataset(`/equipments/${encodeURIComponent(eq)}/cause/cases${q({})}`)); return r; }),
  fpLayers: (eq: string, p: { product?: string | null; rolls: string[]; dataset?: string | null }) =>
    get<FpLayers>(`/equipments/${encodeURIComponent(eq)}/fp-layers${q({ product: p.product, rolls: p.rolls.join(','), dataset: p.dataset })}`).then(alignCams), // (S7-85b: each bar's cameras by name)
  rollDiagnosis: (eq: string, p: { product?: string | null; rolls: string[]; exclude?: string[] }) => viaJob('diagnosis', eq, p, () =>
    get<Diagnosis>(`/equipments/${encodeURIComponent(eq)}/roll-diagnosis${q({ product: p.product, rolls: p.rolls.join(','), exclude: (p.exclude ?? []).join(',') })}`)),
  /** RC6 롤 경향 분석기 (D16): per roll the analysis and the tab's series; exclude = bar uids left out, part = "from-to" */
  rollTrend: (eq: string, p: { product?: string | null; rolls: string[]; exclude?: string[]; part?: [number, number] | null; dataset?: string | null }) => viaJob('rolltrend', eq, p, () =>
    get<RollTrend>(`/equipments/${encodeURIComponent(eq)}/roll-trend${q({ product: p.product, rolls: p.rolls.join(','), exclude: (p.exclude ?? []).join(','), part: p.part ? `${p.part[0]}-${p.part[1]}` : null, dataset: p.dataset })}`)),
  datumMap: (eq: string, p: { product?: string | null; rolls: string[]; a: number; b: number }) =>
    get<DatumMap>(`/equipments/${encodeURIComponent(eq)}/datum-map${q({ product: p.product, rolls: p.rolls.join(','), a: p.a, b: p.b })}`),
  chain: (uid: string, p: { of: string; layer?: number | null; metric?: string | null; k0?: number | null; k1?: number | null; index?: string | null }, dataset: string | null = null) =>
    get<ExplainChain>(`/bars/u/${encodeURIComponent(uid)}/chain${q({ of: p.of, layer: p.layer, metric: p.metric, k0: p.k0, k1: p.k1, index: p.index, dataset })}`),
  story: (uid: string, index: string, dataset?: string | null) => get<IndexStory>(`/bars/u/${encodeURIComponent(uid)}/story${q({ index, ...(dataset ? { dataset } : {}) })}`), // (S7-56b §1-3: a 2판 window's data set)
  whatIfCause: (uid: string, drop: string[], dataset: string | null = null) => get<MarginCause & { drop?: string[] }>(`/bars/u/${encodeURIComponent(uid)}/whatif-cause${q({ drop: drop.join(',') || null, dataset })}`), // 7-나 걸음 5 (§4-2)
  whatIf: (uid: string, drop: string[], dataset: string | null = null) => get<WhatIf>(`/bars/u/${encodeURIComponent(uid)}/whatif${q({ drop: drop.join(',') || null, dataset })}`),
  /** 7-나 걸음 3 (R2): the bar's margin factors at their level (equipment × model · roll · bar). */
  factorLevels: (uid: string, dataset: string | null = null) => get<FactorLevels>(`/bars/u/${encodeURIComponent(uid)}/factor-levels${q({ dataset })}`),
  marginCause: (uid: string, layer: number | null, dataset: string | null = null) => get<MarginCause>(`/bars/u/${encodeURIComponent(uid)}/margin-cause${q({ layer, dataset })}`),
  barByUid: (uid: string, ref: RefKind, n: number | null, mode: ViewMode = 'all', dataset?: string | null) => // (차례 5: a 2판 window asks in its data set)
    get<BarDetail>(`/bar${q({ uid, ref, n, mode, ...(dataset ? { dataset } : {}) })}`),
  ribbon: (eq: string, metric: string, product?: string | null) => get<Ribbon>(`/equipments/${encodeURIComponent(eq)}/ribbon${q({ metric, product })}`),
  pooled: (eq: string, metric: string, k: number, product?: string | null) =>
    get<Pooled>(`/equipments/${encodeURIComponent(eq)}/pooled${q({ metric, k, product })}`),
  matrix: (eq: string, p: { product?: string | null; metric: string; col_mode: ColMode; from?: string | null; to?: string | null; only?: string | null }) =>
    get<RollMatrix>(`/equipments/${encodeURIComponent(eq)}/matrix${q({ product: p.product, metric: p.metric, col_mode: p.col_mode, from: p.from, to: p.to, only: p.only })}`),
  rollLayers: (eq: string, roll: string, product: string | null, param: LayerParam, mode: ViewMode, ref: RefKind = 'datum', n: number | null = null, dataset: string | null = null) =>
    get<RollLayers>(`/equipments/${encodeURIComponent(eq)}/roll_layers${q({ roll, product, param, mode, ref, n, dataset })}`),
  sites: () => request('GET', '/sites').then((r) => r.json() as Promise<{ default: string | null; sites: Site[] }>),
  siteStatus: (id: string, refresh = false) => request('GET', `/sites/${encodeURIComponent(id)}/status${refresh ? '?refresh=true' : ''}`, {}, null)
    .then((r) => r.json() as Promise<SiteStatus>),
  cacheStatus: (id: string) => request('GET', `/sites/${encodeURIComponent(id)}/cache`).then((r) => r.json() as Promise<CacheStatus>),
  cacheClear: (id: string) => send<CacheStatus>('DELETE', `/sites/${encodeURIComponent(id)}/cache`),
  catalog: (id: string) => request('GET', `/sites/${encodeURIComponent(id)}/catalog`).then((r) => r.json() as Promise<Catalog>),
  catalogWide: (id: string, days = 1) => send<{ job_id: string }>('POST', `/sites/${encodeURIComponent(id)}/catalog_jobs?days=${days}`),
  catalogJob: (job: string) => request('GET', `/catalog_jobs/${job}`).then((r) => r.json() as Promise<{ status: string; elapsed_s: number; result: Catalog | null; error_info: { detail: string } | null }>),
  preview: (id: string, f: DbFilter) => send<DbPreview>('POST', `/sites/${encodeURIComponent(id)}/preview`, f),
  ping: (id: string) => request('GET', `/sites/${encodeURIComponent(id)}/ping`, {}, 20_000).then((r) => r.json() as Promise<{
    ok: boolean; rtt_ms: number | null; at: string; error: string | null; reachable?: boolean; logins: number;
    last_sql: { ms: number; at: string; what: string } | null; login_ms: number | null; collect?: CollectState;
    accumulate?: { last_ok: string | null; last_result: string | null; error: string | null; at: string } | null }>),
  previewStart: (id: string, f: DbFilter & { dataset?: string | null }) => send<{ job_id: string }>('POST', `/sites/${encodeURIComponent(id)}/preview_jobs`, f),
  previewStatus: (job: string) => request('GET', `/preview_jobs/${job}`).then((r) => r.json() as Promise<PreviewJob>),
  previewCancel: (job: string) => send<PreviewJob>('POST', `/preview_jobs/${job}/cancel`),
  mergeCheck: (id: string, f: DbFilter & { dataset: string }) => send<MergeCheck>('POST', `/sites/${encodeURIComponent(id)}/merge_check`, f),
  loadPause: (job: string) => send<{ paused: boolean }>('POST', `/load/${job}/pause`),
  loadResume: (job: string) => send<{ paused: boolean }>('POST', `/load/${job}/resume`),
  quickCheck: (id: string) => request('GET', `/sites/${encodeURIComponent(id)}/quick-check`).then((r) => r.json() as Promise<QuickCheck>), // never cached
  loadDb: (id: string, f: DbFilter & { dataset?: string | null; new_dataset?: boolean; new_dataset_name?: string; plan?: string }) =>
    send<{ job_id: string }>('POST', `/sites/${encodeURIComponent(id)}/load`, f),
  diagnosticUrl: () => `${BASE}/ops/diagnostic.zip`,
  changelog: () => send<{ version: string; key: string | null; markdown: string }>('GET', '/changelog'),
  displaySettings: () => send<DisplayInfo>('GET', '/settings/display'),
  setDisplaySettings: (overrides: Record<string, unknown>, note?: string) => send<DisplayInfo>('PUT', '/settings/display', { overrides, note }),
  revertDisplaySettings: (at: string | null) => send<DisplayInfo>('POST', '/settings/display/revert', { at }),
  floorsTool: () => get<{ floors: { key: string; name: string; floor: number; n: number; p50: number | null; p90: number | null; p95: number | null; over: number | null }[]; t_min: number; t_weak: number; note: string }>('/settings/floors'),
  equipmentSizes: () => send<{ text: string; config: { equipments?: Record<string, number>; rules?: { match: string; size_mm: number }[] } }>('GET', '/settings/equipment-sizes'),
  setEquipmentSizes: (text: string, dryRun: boolean) =>
    send<{ config: { equipments: Record<string, number>; rules: { match: string; size_mm: number }[] }; saved: boolean }>('PUT', '/settings/equipment-sizes', { text, dry_run: dryRun }),
  accumulate: () => send<AccumulateInfo>('GET', '/accumulate'),
  setAccumulate: (c: AccumulateInfo['config']) => send<AccumulateInfo>('PUT', '/accumulate', c),
  runAccumulate: () => send<AccumulateInfo>('POST', '/accumulate/run'),
  recomputeAll: () => send<RecomputeAll>('POST', '/datasets/recompute-all'),
  /** RC6 [롤 경향 조정 요약] (design 12.1): aggregates over the rolls analysed; more rolls on request. */
  rolltrendSummary: () => get<RolltrendSummary>(`/ops/rolltrend-summary${q({})}`),
  /** RC7 1-4: one call makes up to n rolls; the dataset is named (a POST went without it: 422) and a roll that
   *  takes more than two minutes counts as a time-out. */
  /** RC8 묶음 C: [더 계산] as one server job; the jobs running now; a job's state; its cancel. */
  jobMore: (n: number) => send<JobSnap>('POST', withDataset(`/jobs/more${q({ n })}`)),
  jobRows: () => send<JobSnap>('POST', withDataset('/jobs/rows')), // (RC8 R6-1: the tuning summary's missing rows)
  jobRowsCompare: (pcts = '1,2,3') => send<JobSnap>('POST', withDataset(`/jobs/rows-compare?pcts=${encodeURIComponent(pcts)}`)), // (RC8 U-35)
  jobsRunning: (kind: string) => get0<JobSnap[]>(withDataset(`/jobs${q({ kind })}`)),
  jobStatus: (id: string) => get0<JobSnap>(withDataset(`/jobs/${id}`)),
  jobCancel: (id: string) => send<JobSnap>('POST', withDataset(`/jobs/${id}/cancel`)),
  rolltrendMore: (n: number, signal?: AbortSignal) =>
    request('POST', withDataset(`/ops/rolltrend-summary/more?max_new=${n}`), { signal }, 120_000)
      .then((r) => r.json() as Promise<{ made: number; failed: number; left: number }>),
  recomputeAllStatus: () => send<RecomputeAll>('GET', '/datasets/recompute-all'),
  recomputeAllCancel: () => send<RecomputeAll>('DELETE', '/datasets/recompute-all'),
  disk: () => send<DiskInfo>('GET', '/datasets/disk'),
  clearCache: () => send<{ cleared_bytes: number }>('POST', '/datasets/cache/clear'),
  recomputeJob: (ds: string) => send<{ job_id: string }>('POST', `/datasets/${encodeURIComponent(ds)}/recompute/job`), // (U-204 차례 3: a job — stages · n / N · time left)
  qJob: (id: string, waiter: string) => request('GET', `/q/jobs/${encodeURIComponent(id)}?waiter=${encodeURIComponent(waiter)}`).then((r) => r.json() as Promise<QJob>),
  alignPlan: (ids: string[] = []) => send<{ job_id: string }>('POST', `/align/plan?ids=${encodeURIComponent(ids.join(','))}`), // (U-204 [모두 이 판에 맞추기])
  alignRun: (ids: string[]) => send<{ job_id: string }>('POST', `/align/run?ids=${encodeURIComponent(ids.join(','))}`),
  alignJob: (id: string) => request('GET', `/align/job/${encodeURIComponent(id)}`).then((r) => r.json() as Promise<QJob & { rows: AlignRow[] }>),
  rebuild: (ds: string) => send<{ job_id: string }>('POST', `/datasets/${encodeURIComponent(ds)}/rebuild`), // (U-204 차례 4: 받은 행부터 다시 만들기 — a load job)
  recompute: async (ds: string) => { const r = await send<DatasetInfo>('POST', `/datasets/${encodeURIComponent(ds)}/recompute`); clearCache(); return r; },
  /** PLAN P3: detail 'roll' = every equipment's rolls without the per-bar marks; eqs = only those equipments */
  timeline: (metric = 'Tilt', detail: 'bar' | 'roll' = 'bar', eqs?: string[]) =>
    get<Timeline>(`/timeline${q({ metric, detail: detail === 'bar' ? null : detail, eqs: eqs?.join(',') })}`),
  viewSettings: (ds: string) => get<ViewSettings>(`/datasets/${encodeURIComponent(ds)}/view_settings`),
  saveViewSettings: async (ds: string, v: ViewSettings) => {
    const r = await send<ViewSettings>('PUT', `/datasets/${encodeURIComponent(ds)}/view_settings`, v);
    clearCache();
    return r;
  },
  setRolls: async (ds: string, body: RollsUpdate) => { const r = await send<RollsResult>('POST', `/datasets/${ds}/rolls`, body); clearCache(); return r; },
  // the list can change by other viewers: always fresh, but the requests of one screen render share one call
  datasets: () => {
    if (!datasetsFlight) {
      datasetsFlight = request('GET', '/datasets').then((r) => r.json() as Promise<DatasetInfo[]>);
      const done = () => setTimeout(() => { datasetsFlight = null; }, 1000);
      datasetsFlight.then(done, done);
    }
    return datasetsFlight;
  },
  // ① 최근 로드: always fresh (another viewer may have loaded)
  recentLoads: (limit = 20) => request('GET', `/loads${q({ limit })}`).then((r) => r.json() as Promise<LoadRecord[]>),
  serverInfo: () => get<ServerInfo>('/server-info'),
  renameDataset: (id: string, name: string) => send<DatasetInfo>('PATCH', `/datasets/${id}${q({ name })}`),
  /** 검토 S7-164 · 165: the calculation files no key of today uses (n · bytes · by kind) — and [정리] (deletes them). */
  unusedFiles: (ds: string) => send<{ n: number; bytes: number; by: { rolltrend: number; whatif: number; cause?: number }; keep_whatif: number }>('GET', `/datasets/${encodeURIComponent(ds)}/unused?dataset=${encodeURIComponent(ds)}`),
  unusedClean: (ds: string) => send<{ n: number; bytes: number; failed: number }>('POST', `/datasets/${encodeURIComponent(ds)}/unused/clean?dataset=${encodeURIComponent(ds)}`),
  deleteDataset: async (id: string) => { const r = await send<{ deleted: string; default: string | null }>('DELETE', `/datasets/${id}`); clearCache(); return r; },
  /** target = the dataset on this screen (accumulate) or a new one */
  startLoad: async (files: { file: File; path: string }[], opts: { newDataset: boolean; name?: string; dataset?: string | null; site?: string | null }) => {
    const fd = new FormData();
    files.forEach(({ file, path }) => fd.append('files', file, path));
    if (opts.newDataset || !opts.dataset) fd.append('new_dataset', 'true');
    else fd.append('dataset', opts.dataset);
    if (opts.name) fd.append('new_dataset_name', opts.name);
    if (opts.site) fd.append('site', opts.site); // (rc9: the data's site — its country · time zone)
    const r = await request('POST', '/load', { body: fd }, null);
    return r.json() as Promise<{ job_id: string; n_files: number }>;
  },
  loadEvents: (job: string, since = 0) => new EventSource(`${BASE}/load/${job}/events${since ? `?since=${since}` : ''}`), // (S7-31a: opened again from the logs the window has)
  loadSnap: (job: string, since = 0) => send<JobSnapshot>('GET', `/load/${job}?since=${since}`), // (S7-31a: asked while the stream is cut)
  /** U-130 적층 시간 (5단계 차례 7): the rolls' bars — cycle · pauses · late layers ([layer, s, ×, pause]). */
  stacktime: (eq: string, p: { dataset?: string | null; product?: string | null; rolls: string[] }) =>
    get<StackTime>(`/equipments/${encodeURIComponent(eq)}/stacktime${q({ product: p.product, rolls: p.rolls.join(','), dataset: p.dataset })}`),
  runningLoads: () => send<{ job_id: string; status: string; stage: string; source: string }[]>('GET', '/loads/running'), // (S7-31a ④ (가): a page opened again finds the running load)
  abandonLoad: (job: string) => send<{ status: string; not_cancellable?: 'saving' }>('POST', `/load/${job}/abandon`), // (S7-31a ④ (나))
  cancelLoad: (job: string) => send<{ status: string; not_cancellable?: 'saving'; stage?: string }>('POST', `/load/${job}/cancel`),
  resolve: async (job: string, choices: Record<string, string>) => {
    const r = await send<{ changed: number; conflicts: Conflict[] }>('POST', `/load/${job}/resolve`, { choices });
    clearCache();
    return r;
  },
  reportUrl: (job: string, fmt: 'json' | 'csv') => `${BASE}/load/${job}/report?fmt=${fmt}`,
  scan: async () => {
    const r = await send<unknown>('POST', '/datasets/scan');
    clearCache();
    return r;
  },
};
