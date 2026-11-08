// Grades A–E and their colours (D2 2.2 / 2.4). A grade has a source: the DB's GRADE column (5 = E =
// slope fail, the company's rule for it is not stated) or our calculation from a margin rate against
// the bar's A / B / C lower limits (E = the rate is below 0 %, i.e. the arrow is outside its box).
// Same colour for both E's; the meaning is always shown with the source.

import type { BarDetail } from '../api';

export type Grade = 'A' | 'B' | 'C' | 'D' | 'E';
export type GradeSource = 'db' | 'calc';
export const GRADES: Grade[] = ['A', 'B', 'C', 'D', 'E'];

/** Fill colours (also tokens --grade-a … --grade-e / --grade-none in styles/tokens.css). */
export const GRADE_COLORS: Record<Grade | 'none', string> = {
  A: '#2E7D32', B: '#8BC34A', C: '#FBC02D', D: '#F57C00', E: '#D32F2F', none: '#9AA3AF',
};

/** The DB's GRADE value (1–5, or a letter) → A–E; null when empty or unknown. */
export function gradeFromDb(g: string | number | null | undefined): Grade | null {
  if (g == null || g === '') return null;
  const s = String(g).trim().toUpperCase();
  if ((GRADES as string[]).includes(s)) return s as Grade;
  const n = Number(s);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? GRADES[n - 1] : null;
}

/** Our grade of a margin rate (%): ≥ A → A, ≥ B → B, ≥ C → C, ≥ 0 → D, < 0 → E (outside the box);
 *  null when the rate or a limit is missing. */
export function gradeOfPct(pct: number | null | undefined, a: number | null | undefined, b: number | null | undefined,
  c: number | null | undefined): Grade | null {
  if (pct == null || !Number.isFinite(pct) || a == null || b == null || c == null) return null;
  if (pct >= a) return 'A';
  if (pct >= b) return 'B';
  if (pct >= c) return 'C';
  return pct >= 0 ? 'D' : 'E';
}

const SRC: Record<GradeSource, string> = { db: 'DB', calc: '계산' };

/** "B · DB" / "E · DB: 경사 불량" / "E · 계산: 마진율 < 0" / "D · 계산: C 하한 미만". */
export function gradeMeaning(g: Grade, src: GradeSource): string {
  if (g === 'E') return src === 'db' ? 'E · DB: 경사 불량' : 'E · 계산: 마진율 < 0 (허용 상자 밖)';
  if (g === 'D') return `D · ${SRC[src]}: C 하한 미만`;
  return `${g} · ${SRC[src]}`;
}

/** Legend text of E with both meanings. */
export const E_LEGEND = 'E · DB: 경사 불량 / 계산: 마진율 < 0';

export function gradeColor(g: Grade | null): string {
  return GRADE_COLORS[g ?? 'none'];
}

/** Grade of shown layer k with its source: the DB's GRADE, else ours from MARGIN (calc) and the limits. */
export function layerGrade(detail: Pick<BarDetail, 'layers' | 'margin'>, k: number): { grade: Grade | null; source: GradeSource | null } {
  const mg = detail.margin; // DB bars only (a file's LayerGrad is not the company GRADE)
  if (!mg) return { grade: null, source: null };
  const db = gradeFromDb(detail.layers.grade?.[k]);
  if (db) return { grade: db, source: 'db' };
  const g = gradeOfPct(mg.margin_calc[k], mg.A[k], mg.B[k], mg.C[k]);
  return g ? { grade: g, source: 'calc' } : { grade: null, source: null };
}
