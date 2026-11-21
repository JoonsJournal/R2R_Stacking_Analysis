import type { RangeMode } from './analysisSettings';
import { appSettings } from './appSettings';
import { layerScale } from './layerScale';
import { divStops, seqStops, SUSPECT_COLOR } from './palette';
import type { BarDetail, LayerSeries, TrendSegment } from '../api';
import { barLimits, type Grade, GRADE_COLORS, type GradeSource, layerGrade, marginRgb } from './grade';
import type { LayerColor } from '../store';
import { movingAvg } from './stats';
import { L } from './labels';
import { segmentColours } from './trend';

export type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// the ③ ramps (lib/palette, #13): one sequential and one diverging ramp on every screen
const DIV = () => divStops().map(hex); // (H5: read per draw — the theme may change)
const SEQ = () => seqStops().map(hex);
export const SUSPECT = hex(SUSPECT_COLOR);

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
  rgb?: RGB[]; // T4 구간: an explicit colour per layer
  segLegend?: { label: string; color: string }[];
}

/** T4 ④ 3D 색 = 추세 구간: the lane's trend segments one colour each (flat grey). */
export function segmentSpec(segments: TrendSegment[], metric: string, z: number[]): ColorSpec {
  const { colour, legend } = segmentColours(segments, metric, z);
  return { label: `구간 — ${L(metric)}`, unit: '', diverging: false, values: new Float64Array(z.length).fill(NaN), vmax: 1, note: '추세 구간',
    rgb: colour.map((c) => hex(c ?? '#C9CED6')), segLegend: legend };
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
 *  (GET /settings), auto = p2–p98 of the bar's shown layers (`shown`, the parity view — all when null;
 *  0-centred when diverging); s̄ and θ as their moving average. */
export function colorValues(L: LayerSeries, kind: LayerColor, window: number = SMOOTH_WINDOW, range: RangeMode = 'auto',
  shown: boolean[] | null = null): ColorSpec {
  const n = L.layer_idx.length;
  const key = kind === 't' ? 't' : kind === 'residual' ? 'residual' : kind === 's' ? 's' : 'rot';
  const cfg = appSettings().layers[key];
  const vmaxOf = (v: Float64Array) => layerScale([Float32Array.from(shown ? v.filter((_, i) => shown[i]) : v)], cfg.kind === 'diverging' ? 'diverging' : 'sequential',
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
  const raw = kind === 's' ? L.dx.map((x, k) => (x + L.dy[k]) / 2) : L.rot;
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
    const [NEG, MID, POS] = DIV();
    return t < 0 ? mix(MID, NEG, -t) : mix(MID, POS, t);
  }
  const t = Math.max(0, Math.min(1, v / spec.vmax));
  const S = SEQ();
  return t < 0.5 ? mix(S[0], S[1], t * 2) : mix(S[1], S[2], (t - 0.5) * 2);
}

export function cssColor(c: RGB): string {
  return `rgb(${c.map((x) => Math.round(x * 255)).join(',')})`;
}


// caution / warning status of a bar index (③ cards)
export type Status = 'ok' | 'caution' | 'warning' | 'na';
export interface Limits { caution: number; warning: number; abs?: boolean; lower?: boolean }

export function status(v: number | null, lim: Limits): Status {
  if (v == null || !isFinite(v)) return 'na';
  const x = lim.abs ? Math.abs(v) : v;
  if (lim.lower) return x <= lim.warning ? 'warning' : x <= lim.caution ? 'caution' : 'ok';
  return x >= lim.warning ? 'warning' : x >= lim.caution ? 'caution' : 'ok';
}
