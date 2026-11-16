// The analysis settings of the server (GET /settings, #17), loaded once before any screen renders
// (App SettingsGate): the DB roll split and still-stacking lag (loader.json), t 값 3 / 2 and the practical
// floors (thresholds.json), the Datum N, and the display table (app/display.json) — caution / warning
// limits and the fixed colour range per bar index, the range of each per-layer value. No value is
// hard-coded on the screen.

export interface MetricRange { caution: number; warning: number; abs?: boolean; lower?: boolean; fixed: [number, number] }
export type LayerKind = 'diverging' | 'sequential' | 'grade' | 'margin';
export interface LayerRange { label: string; unit: string; kind: LayerKind; max: number }
export interface AppSettings {
  roll_gap_minutes_db: number; roll_in_progress_minutes: number; datum_n: number; t_min: number; t_weak: number;
  labels: Record<string, number>; metrics: Record<string, MetricRange>; layers: Record<string, LayerRange>;
  names?: Record<string, NameEntry>; // PLAN A12 display names (barshape/labels.json)
  app_name?: string; app_tagline?: string; // PLAN N1 (app/display.json)
  interaction?: Partial<import('./interaction').Interaction>; // RC5 2.7 the chart controls (app/display.json)
}
export interface NameEntry { ko: string; en: string; short: string; tip: string }

let current: AppSettings | null = null;

export function setAppSettings(s: AppSettings): void {
  current = s;
}

/** The loaded settings (the screens render only after SettingsGate has loaded them). */
export function appSettings(): AppSettings {
  if (!current) throw new Error('분석 설정(/settings)을 아직 불러오지 않았습니다');
  return current;
}
