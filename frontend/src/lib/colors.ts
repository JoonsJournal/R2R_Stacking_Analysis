import type { RangeMode } from './analysisSettings';
import { appSettings } from './appSettings';
import { layerScale } from './layerScale';
import type { BarDetail, LayerSeries } from '../api';
import { barLimits, type Grade, GRADE_COLORS, type GradeSource, layerGrade, marginRgb } from './grade';
import type { LayerColor } from '../store';
import { movingAvg } from './stats';

export type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const NEG = hex('#1F5FBF');
const MID = hex('#E6E8EC');
const POS = hex('#C2410C');
const SEQ_LO = hex('#E6E8EC');
const SEQ_HI = hex('#C25E00');
export const SUSPECT = hex('#6B7280');

export const SMOOTH_WINDOW = 31; // default of the view setting ma (lib/viewSettings)

export interface ColorSpec {
  label: string;
  unit: string;
  diverging: boolean;
  values: Float64Array;
  vmax: number;
  note: string;
  negLabel?: string;
  posLabel?: string;
  // GRADE / min 마진율 (DB bars, D2 2.4): an explicit colour per layer (grey = 값 없음) and what it came from
  quality?: { kind: 'grade' | 'margin'; rgb: RGB[]; grades: (Grade | null)[]; src: (GradeSource | null)[]; limits: [number, number, number] | null };
}

/** GRADE (A–E) or min 마진율 (%) per layer: the DB's value (GRADE / smallest L·W_Margin_i), else ours
 *  (GRADE from MARGIN, rates from d), else grey. Values = the rate for 'margin', the grade 1–5 for 'grade'. */
export function qualityColors(detail: Pick<BarDetail, 'layers' | 'margin' | 'cams'>, kind: 'grade' | 'margin'): ColorSpec {
  const L = detail.layers;
  const n = L.layer_idx.length;
  const mg = detail.margin ?? null;
  const lim = barLimits(mg);
  const values = new Float64Array(n).fill(NaN);
  const rgb: RGB[] = [], grades: (Grade | null)[] = [], src: (GradeSource | null)[] = [];
  const minOf = (xs: (number | null | undefined)[]) => {
    const v = xs.filter((x): x is number => x != null && Number.isFinite(x));
    return v.length ? Math.min(...v) : null;
  };
  for (let k = 0; k < n; k++) {
    if (kind === 'grade') {
      const g = layerGrade(detail, k);
      grades.push(g.grade); src.push(g.source);
      values[k] = g.grade ? 'ABCDE'.indexOf(g.grade) + 1 : NaN;
      rgb.push(hex(GRADE_COLORS[g.grade ?? 'none']));
    } else {
      const db = mg ? minOf([...(mg.l_db[k] ?? []), ...(mg.w_db[k] ?? [])]) : null;
      const ours = minOf((detail.cams?.points ?? []).flatMap((p) => [p.l_pct?.[k], p.w_pct?.[k]]));
      const v = db ?? (mg ? ours : null);
      src.push(db != null ? 'db' : v != null ? 'calc' : null);
      grades.push(null);
      values[k] = v ?? NaN;
      rgb.push(marginRgb(v, lim?.[0], lim?.[1], lim?.[2]).map((x) => x / 255) as RGB);
    }
  }
  return kind === 'grade'
    ? { label: 'GRADE', unit: '', diverging: false, values, vmax: 5, note: 'DB GRADE, 없으면 계산', quality: { kind, rgb, grades, src, limits: lim } }
    : { label: 'min 마진율', unit: '%', diverging: false, values, vmax: 100, note: 'DB L·W 마진율 최소, 없으면 계산', quality: { kind, rgb, grades, src, limits: lim } };
}

/** ④ 3D colour of a layer value with the ③ layer heatmap's rule (#11): fixed = the display table's range
 *  (GET /settings), auto = p2–p98 of the bar (0-centred when diverging); s̄ and θ as their moving average. */
export function colorValues(L: LayerSeries, kind: LayerColor, window: number = SMOOTH_WINDOW, range: RangeMode = 'auto'): ColorSpec {
  const n = L.layer_idx.length;
  const key = kind === 't' ? 't' : kind === 'residual' ? 'residual' : kind === 's' ? 's' : 'theta';
  const cfg = appSettings().layers[key];
  const vmaxOf = (v: Float64Array) => layerScale([Float32Array.from(v)], cfg.kind === 'diverging' ? 'diverging' : 'sequential',
    range === 'fixed' ? 'fixed' : 'auto', cfg.max).hi;
  if (kind === 't') {
    const v = new Float64Array(n);
    for (let k = 0; k < n; k++) v[k] = Math.hypot(L.tx[k], L.ty[k]);
    return { label: cfg.label, unit: cfg.unit, diverging: false, values: v, vmax: vmaxOf(v), note: '층값' };
  }
  if (kind === 'residual') {
    const v = Float64Array.from(L.residual);
    return { label: cfg.label, unit: cfg.unit, diverging: false, values: v, vmax: vmaxOf(v), note: '층값' };
  }
  const raw = kind === 's' ? L.sx.map((x, k) => (x + L.sy[k]) / 2) : L.theta;
  const v = movingAvg(raw, window);
  const vmax = vmaxOf(v);
  const note = `${window}층 이동평균`;
  return kind === 's'
    ? { label: `${cfg.label} (${note})`, unit: cfg.unit, diverging: true, values: v, vmax, note, negLabel: '수축(호리병)', posLabel: '팽창(배럴)' }
    : { label: `${cfg.label} (${note})`, unit: cfg.unit, diverging: true, values: v, vmax, note, negLabel: '시계', posLabel: '반시계' };
}

export function colorAt(spec: ColorSpec, v: number): RGB {
  if (spec.diverging) {
    const t = Math.max(-1, Math.min(1, v / spec.vmax));
    return t < 0 ? mix(MID, NEG, -t) : mix(MID, POS, t);
  }
  return mix(SEQ_LO, SEQ_HI, Math.max(0, Math.min(1, v / spec.vmax)));
}

export function cssColor(c: RGB): string {
  return `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`;
}


// Ribbon tile colours (wire_03): ok → caution → warning
const OK_BG = hex('#CDE8CF'), CA_BG = hex('#FFD4A3'), WA_BG = hex('#F2A48C'), WA_DEEP = hex('#E07A5F');
export type Status = 'ok' | 'caution' | 'warning' | 'na';
export interface Limits { caution: number; warning: number; abs?: boolean; lower?: boolean }

export function status(v: number | null, lim: Limits): Status {
  if (v == null || !isFinite(v)) return 'na';
  const x = lim.abs ? Math.abs(v) : v;
  if (lim.lower) return x <= lim.warning ? 'warning' : x <= lim.caution ? 'caution' : 'ok';
  return x >= lim.warning ? 'warning' : x >= lim.caution ? 'caution' : 'ok';
}

export function tileColor(v: number | null, lim: Limits): string {
  if (v == null || !isFinite(v)) return '#EEF0F3';
  let x = lim.abs ? Math.abs(v) : v;
  let { caution, warning } = lim;
  if (lim.lower) { x = -x; caution = -caution; warning = -warning; }
  if (x < caution) return cssColor(mix(mix(OK_BG, hex('#E4F2E5'), 0.5), OK_BG, Math.max(0, x / caution)));
  if (x < warning) return cssColor(mix(CA_BG, mix(CA_BG, WA_BG, 0.4), (x - caution) / (warning - caution)));
  return cssColor(mix(WA_BG, WA_DEEP, Math.min(1, (x - warning) / Math.max(1e-9, Math.abs(warning)))));
}
