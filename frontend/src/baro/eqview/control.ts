// 7단계 차례 3 걸음 5 (S7_차례3_걸음5_걸음0_관리도): the control chart's question and its drawing's pure parts — the rolls on a
// time axis (the timeline's), the centre · limits from the equipment's earlier rolls, the EWMA, rc8's change point.
import type { Question } from '../../core/results';
import type { Analysis } from '../server';

export type ControlPoint = { roll: string; product: string; t0: string; v: number };
export type Control = { eq: string; metric: string; unit: string; n: number; points: ControlPoint[]; few: boolean; need?: number; base_n?: number;
  centre?: number; sigma?: number; ucl?: number; lcl?: number; ewma?: number[]; ewma_ucl?: number; ewma_lcl?: number; out?: number[];
  change?: { at: number; roll: string; t0: string; before: number; after: number; size: number } | null;
  /** rc5 #2 (S7-67 답 3): the models and their rolls · the limits used · each model's own chart when 'model' */
  models?: Record<string, number>; limits?: 'eq' | 'model'; by_model?: Record<string, Control> };

/** The metrics (rc8's timeline colour list — the same roll values): the quality shares first. */
export const CONTROL_METRICS = ['le_c', 'le_b', 'score', 'final_margin', 'Tilt', 'Bow', 'Zigzag', 'Twist', 'Scale', 'Envelope'] as const;

export function controlQuestion(root: string, target: string, eq: string, metric: string, limits = 'auto'): Question {
  return { what: 'eqview.control', root, target, cond: { eq, metric, limits } };
}
export const EQVIEW_CONTROL: Analysis = { url: (q) => `/eqview/control?${new URLSearchParams({ eq: String(q.cond?.eq ?? ''), metric: String(q.cond?.metric ?? 'le_c'), limits: String(q.cond?.limits ?? 'auto') })}` };
export function changesQuestion(root: string, target: string, metric: string, eqs: string[]): Question {
  return { what: 'eqview.changes', root, target, cond: { metric, ...(eqs.length ? { eqs } : {}) } };
}
/** 걸음 3 (H · 검토 S7-45 §2-3): an equipment record's before / after — the 관리도's rolls, n a side, cut at the neighbouring records. */
export type BeforeAfter = { eq: string; metric: string; unit: string; better: 'lower' | 'higher'; at: string; n: number | null; before: string[]; after: string[]; n_before: number; n_after: number;
  t_before: [string, string] | null; t_after: [string, string] | null; straddle?: string[]; judged: boolean; why?: 'few' | 'near'; mean_before?: number; mean_after?: number; diff?: number; p?: number | null; ci_lo?: number; ci_hi?: number };
export function beforeAfterQuestion(root: string, target: string, eq: string, metric: string, at: string, n: string): Question {
  return { what: 'eqview.beforeafter', root, target, cond: { eq, metric, at, n } };
}
export const EQVIEW_BEFOREAFTER: Analysis = { url: (q) => `/eqview/beforeafter?${new URLSearchParams({ eq: String(q.cond?.eq ?? ''), metric: String(q.cond?.metric ?? 'le_c'), at: String(q.cond?.at ?? ''), n: String(q.cond?.n ?? '4') })}` };
/** The words of a before / after (pure): judged and the interval clear of 0 → better / worse in the metric's direction with the
 *  difference and its interval; judged but across 0 → '가르지 못함'; not judged → why. Never '효과 없음'. */
export function beforeAfterWords(b: BeforeAfter, num: (v: number) => string): { key: string; slots: Record<string, string | number> } {
  if (!b.judged) return { key: b.why === 'near' ? 'baro.eqcontrol.ba.near' : 'baro.eqcontrol.ba.few', slots: { a: b.n_before, b: b.n_after } };
  const lo = b.ci_lo ?? 0, hi = b.ci_hi ?? 0, d = b.diff ?? 0, slots = { a: b.n_before, b: b.n_after, d: `${d >= 0 ? '+' : ''}${num(d)}`, lo: num(lo), hi: num(hi), p: b.p == null ? '—' : b.p < 0.001 ? '< 0.001' : b.p.toFixed(3) };
  if (lo <= 0 && hi >= 0) return { key: 'baro.eqcontrol.ba.cannot', slots };
  const up = d > 0, good = b.better === 'higher' ? up : !up;
  return { key: good ? 'baro.eqcontrol.ba.better' : 'baro.eqcontrol.ba.worse', slots };
}
export const EQVIEW_CHANGES: Analysis = { url: (q) => { const u = new URLSearchParams({ metric: String(q.cond?.metric ?? 'le_c') }); if (Array.isArray(q.cond?.eqs)) u.set('eqs', (q.cond!.eqs as string[]).join(',')); return `/eqview/changes?${u}`; } };

/** The chart's scales: x by time over the rolls (a small margin), y over the points · limits · EWMA (never a zero span). */
export function scales(c: Control, w: number, h: number, pad = { l: 48, r: 12, t: 10, b: 26 }, view: { t?: [number, number] | null; v?: [number, number] | null; fit?: boolean } = {}) {
  const ts = c.points.map((p) => Date.parse(p.t0));
  let lo = Infinity, hi = -Infinity, tmin = Infinity, tmax = -Infinity;
  for (const t of ts) { if (t < tmin) tmin = t; if (t > tmax) tmax = t; }
  const span = Math.max(1, tmax - tmin), tm = span * 0.03;
  const full: [number, number] = [tmin - tm, tmax + tm];
  // (U-185: a time window (zoomed) · [값 맞춤] — the values inside it with the limits · a value window given — as it is)
  const win = view.t ?? full, inWin = (i: number) => !view.t || !view.fit || (ts[i] >= win[0] && ts[i] <= win[1]);
  const vals = [...c.points.filter((_, i) => inWin(i)).map((p) => p.v), c.ucl, c.lcl, c.centre, ...(c.ewma ?? []).filter((_, i) => inWin(i))].filter((v): v is number => v != null && Number.isFinite(v));
  for (const v of vals) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  if (hi - lo < 1e-9) { lo -= 0.5; hi += 0.5; }
  const m = (hi - lo) * 0.06; lo -= m; hi += m;
  if (view.v) [lo, hi] = view.v;
  const x = (t: number) => pad.l + ((t - win[0]) / Math.max(1, win[1] - win[0])) * (w - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (h - pad.t - pad.b);
  return { x, y, lo, hi, tmin: view.t ? win[0] : tmin, tmax: view.t ? win[1] : tmax, pad, full, win };
}

/** S7-75 §2: which limits a control chart draws — each model's own ('split'), or the equipment's; '모델마다' asked while every
 *  model is under the server's 8 rolls (each 'few') falls back to the equipment's and says so ('eachFew'). Pure. */
export function shownLimits(c: { limits?: string; by_model?: Record<string, { few?: boolean }> }, models: string[]): { split: boolean; eachFew: boolean } {
  const model = c.limits === 'model' && !!c.by_model;
  const eachFew = model && models.length > 0 && models.every((m) => c.by_model![m]?.few);
  return { split: model && !eachFew, eachFew };
}
