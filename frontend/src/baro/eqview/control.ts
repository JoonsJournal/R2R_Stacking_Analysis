// 7단계 차례 3 걸음 5 (S7_차례3_걸음5_걸음0_관리도): the control chart's question and its drawing's pure parts — the rolls on a
// time axis (the timeline's), the centre · limits from the equipment's earlier rolls, the EWMA, rc8's change point.
import type { Question } from '../../core/results';
import type { Analysis } from '../server';

export type ControlPoint = { roll: string; product: string; t0: string; v: number };
export type Control = { eq: string; metric: string; unit: string; n: number; points: ControlPoint[]; few: boolean; need?: number; base_n?: number;
  centre?: number; sigma?: number; ucl?: number; lcl?: number; ewma?: number[]; ewma_ucl?: number; ewma_lcl?: number; out?: number[];
  change?: { at: number; roll: string; t0: string; before: number; after: number; size: number } | null };

/** The metrics (rc8's timeline colour list — the same roll values): the quality shares first. */
export const CONTROL_METRICS = ['le_c', 'le_b', 'score', 'final_margin', 'Tilt', 'Bow', 'Zigzag', 'Twist', 'Scale', 'Envelope'] as const;

export function controlQuestion(root: string, target: string, eq: string, metric: string): Question {
  return { what: 'eqview.control', root, target, cond: { eq, metric } };
}
export const EQVIEW_CONTROL: Analysis = { url: (q) => `/eqview/control?${new URLSearchParams({ eq: String(q.cond?.eq ?? ''), metric: String(q.cond?.metric ?? 'le_c') })}` };
export function changesQuestion(root: string, target: string, metric: string, eqs: string[]): Question {
  return { what: 'eqview.changes', root, target, cond: { metric, ...(eqs.length ? { eqs } : {}) } };
}
export const EQVIEW_CHANGES: Analysis = { url: (q) => { const u = new URLSearchParams({ metric: String(q.cond?.metric ?? 'le_c') }); if (Array.isArray(q.cond?.eqs)) u.set('eqs', (q.cond!.eqs as string[]).join(',')); return `/eqview/changes?${u}`; } };

/** The chart's scales: x by time over the rolls (a small margin), y over the points · limits · EWMA (never a zero span). */
export function scales(c: Control, w: number, h: number, pad = { l: 48, r: 12, t: 10, b: 26 }) {
  const ts = c.points.map((p) => Date.parse(p.t0));
  let lo = Infinity, hi = -Infinity, tmin = Infinity, tmax = -Infinity;
  for (const t of ts) { if (t < tmin) tmin = t; if (t > tmax) tmax = t; }
  const vals = [...c.points.map((p) => p.v), c.ucl, c.lcl, c.centre, ...(c.ewma ?? [])].filter((v): v is number => v != null && Number.isFinite(v));
  for (const v of vals) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  if (hi - lo < 1e-9) { lo -= 0.5; hi += 0.5; }
  const m = (hi - lo) * 0.06; lo -= m; hi += m;
  const span = Math.max(1, tmax - tmin), tm = span * 0.03;
  const x = (t: number) => pad.l + ((t - (tmin - tm)) / (span + 2 * tm)) * (w - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (h - pad.t - pad.b);
  return { x, y, lo, hi, tmin, tmax, pad };
}
