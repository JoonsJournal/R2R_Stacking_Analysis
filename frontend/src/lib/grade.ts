// Grades A–E and their colours (D2 2.2 / 2.4). A grade has a source: the DB's GRADE column (5 = E =
// 경사 불량, slope fail — the company's rule for it is not stated) or our calculation, A–D from the
// margin against the bar's A / B / C lower limits (below C is D even when the rate is negative — D3).
// A rate below 0 % (the arrow leaves its box) is shown apart from GRADE: '허용 상자 밖'.

import type { BarDetail } from '../api';
import { NONE_COLOR } from './palette';

export type Grade = 'A' | 'B' | 'C' | 'D' | 'E';
export type GradeSource = 'db' | 'calc';
export const GRADES: Grade[] = ['A', 'B', 'C', 'D', 'E'];

/** Fill colours (also tokens --grade-a … --grade-e / --grade-none in styles/tokens.css). */
export const GRADE_COLORS: Record<Grade | 'none', string> = {
  A: '#2E7D32', B: '#8BC34A', C: '#FBC02D', D: '#F57C00', E: '#D32F2F', none: NONE_COLOR,
};

/** The DB's GRADE value (1–5, or a letter) → A–E; null when empty or unknown. */
export function gradeFromDb(g: string | number | null | undefined): Grade | null {
  if (g == null || g === '') return null;
  const s = String(g).trim().toUpperCase();
  if ((GRADES as string[]).includes(s)) return s as Grade;
  const n = Number(s);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? GRADES[n - 1] : null;
}

/** Our grade of a margin rate (%): ≥ A → A, ≥ B → B, ≥ C → C, else D (also below 0 % — that is
 *  '허용 상자 밖', not a grade); null when the rate or a limit is missing. */
export function gradeOfPct(pct: number | null | undefined, a: number | null | undefined, b: number | null | undefined,
  c: number | null | undefined): Grade | null {
  if (pct == null || !Number.isFinite(pct) || a == null || b == null || c == null) return null;
  if (pct >= a) return 'A';
  if (pct >= b) return 'B';
  if (pct >= c) return 'C';
  return 'D';
}

const SRC: Record<GradeSource, string> = { db: 'DB', calc: '계산' };

/** "B · DB" / "E · DB: 경사 불량" / "D · 계산: C 하한 미만". */
export function gradeMeaning(g: Grade, src: GradeSource): string {
  if (g === 'E') return 'E · DB: 경사 불량';
  if (g === 'D') return `D · ${SRC[src]}: C 하한 미만`;
  return `${g} · ${SRC[src]}`;
}

/** Legend text of E with both meanings. */
export const E_LEGEND = 'E · DB: 경사 불량';

export function gradeColor(g: Grade | null): string {
  return GRADE_COLORS[g ?? 'none'];
}

/** Grade of shown layer k with its source: the DB's GRADE, else ours from MARGIN (calc) and the limits. */
export function layerGrade(detail: Pick<BarDetail, 'layers' | 'margin'>, k: number): { grade: Grade | null; source: GradeSource | null } {
  const mg = detail.margin; // DB bars only (a file's LayerGrad is not the company GRADE)
  if (!mg) return { grade: null, source: null };
  const db = gradeFromDb(detail.layers.grade?.[k]);
  if (db) return { grade: db, source: 'db' };
  const g = gradeFromDb(mg.grade_calc[k]); // ours: A–D, stored by the analysis (official N = 20)
  return g ? { grade: g, source: 'calc' } : { grade: null, source: null };
}

const hexRgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

/** Continuous colour of a margin rate (%) with the grade bands of the bar's A / B / C: below 0 % = E;
 *  inside a band the colour runs from that grade's to the next better one's (so a limit itself has the
 *  better grade's colour); ≥ A = A. 0–255 RGB; grey when the rate or a limit is missing. */
export function marginRgb(pct: number | null | undefined, a: number | null | undefined, b: number | null | undefined,
  c: number | null | undefined): [number, number, number] {
  if (pct == null || !Number.isFinite(pct) || a == null || b == null || c == null) return hexRgb(GRADE_COLORS.none);
  if (pct < 0) return hexRgb(GRADE_COLORS.E);
  if (pct >= a) return hexRgb(GRADE_COLORS.A);
  const bands: [number, number, Grade, Grade][] = [[0, c, 'D', 'C'], [c, b, 'C', 'B'], [b, a, 'B', 'A']];
  const [lo, hi, g0, g1] = bands.find(([lo, hi]) => pct >= lo && pct < hi) ?? bands[0];
  const t = hi > lo ? (pct - lo) / (hi - lo) : 0;
  const x = hexRgb(GRADE_COLORS[g0]), y = hexRgb(GRADE_COLORS[g1]);
  return [0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as [number, number, number];
}

/** A / B / C of the bar for its colours: the medians of the rows' limits (null when missing). */
export function barLimits(mg: { A: (number | null)[]; B: (number | null)[]; C: (number | null)[] } | null | undefined): [number, number, number] | null {
  if (!mg) return null;
  const med = (v: (number | null)[]) => {
    const s = v.filter((x): x is number => x != null && Number.isFinite(x)).sort((p, q) => p - q);
    return s.length ? s[Math.floor(s.length / 2)] : null;
  };
  const [a, b, c] = [med(mg.A), med(mg.B), med(mg.C)];
  return a == null || b == null || c == null ? null : [a, b, c];
}
