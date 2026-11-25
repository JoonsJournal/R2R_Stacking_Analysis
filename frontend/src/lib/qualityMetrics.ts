// ② ③ colour indices in three groups (PLAN H3·H5): 품질 (app/quality.py) / 원인 (rc3) / 형상. The default is
// the final grade; a user's earlier pick is remembered in this browser (URL first, then the browser, then
// the default).
import type { GradeDist } from '../api';
import { stored } from './browserStore';

export type MetricGroup = { label: string; items: [string, string][]; disabled?: boolean };

export const TL_GROUPS: MetricGroup[] = [
  { label: '품질', items: [['final_grade', '최종 등급 (bar 줄무늬)'], ['le_c', '○ 이하 bar 비율 (B | C 선택)'], ['d_bars', 'D bar 비율'], ['a_bars', 'A bar 비율'], ['score', '평균 품질 점수'], ['final_margin', '평균 최종 MARGIN']] },
  { label: '원인', items: [['main_factor', '주 요인 (Main factor) — 롤의 B 이하 bar 에서 가장 많은 갈래'], ['first_drop', '평균 첫 등급 하락 층 (First grade drop)']] },
  { label: '형상', items: [['Tilt', '롤 평균 Tilt |g|'], ['Tilt_MD', '롤 평균 경사 MD 성분 (Tilt MD) ±'], ['Tilt_CD', '롤 평균 경사 CD 성분 (Tilt CD) ±'], ['Bow', '롤 평균 Bow'], ['Zigzag', '롤 평균 Zigzag'], ['BSI', '롤 평균 BSI']] },
];
/** ③ matrix: 품질 (app/quality.py via /matrix) / 원인 (rc3) / 형상 (the v0.5 list, set by RollView). */
export const MX_QUALITY: [string, string][] = [
  ['final_grade', '최종 등급'], ['quality_score', '품질 점수'], ['r_A', 'A 층 비율'], ['r_le_b', 'B 이하 층 비율'],
  ['r_le_c', 'C 이하 층 비율'], ['r_D', 'D 층 비율'], ['first_drop', '첫 등급 하락 층'], ['final_margin', '최종 MARGIN'],
];
/** ③ matrix 형상 (the v0.5 list) and the matrix's three groups — the old roll screen's 지수 and the 2판 cards' option
 *  (5단계 차례 2 — one list, moved here from views/RollView). */
export const MX_SHAPE: [string, string][] = [
  ['Tilt', 'Tilt 크기 |g| (µm/100층)'], ['Shape', '형상 유형 (범주)'], ['Tilt_MD', '경사 MD 성분 (Tilt MD) ±'], ['Tilt_CD', '경사 CD 성분 (Tilt CD) ±'],
  ['Bow', 'Bow'], ['Scale', 'Scale-profile (호리병−/배럴+)'], ['Twist', 'Twist 크기'], ['Zigzag', 'Zigzag 드리프트'],
  ['Overlap', 'Overlap'], ['BSI', 'BSI'],
  ['Periodicity', 'Periodicity'], ['Envelope', 'Envelope'], ['Placement', '배치 B (R1 기준)'],
];
export const MX_GROUPS: MetricGroup[] = [
  { label: '품질', items: MX_QUALITY }, { label: '원인', items: [['main_factor', '주 요인 (Main factor) — 갈래 범주색']] },
  { label: '형상', items: MX_SHAPE },
];
/** ② quality indices where a higher value is better (colour inverted). */
export const TL_LOWER = new Set(['a_bars', 'score', 'final_margin']);

export const QUALITY_DEFAULT = 'final_grade';

/** URL → this browser → the default; unknown values fall back to the default. */
export function pickMetric(url: string | null, key: string, allowed: string[]): string {
  if (url && allowed.includes(url)) return url;
  const s = stored(key);
  return s && allowed.includes(s) ? s : QUALITY_DEFAULT;
}

export const enabledKeys = (groups: MetricGroup[]) => groups.filter((g) => !g.disabled).flatMap((g) => g.items.map(([k]) => k));

/** The rolls' final-grade distributions added up (PLAN H7): counts, shares, C-or-worse, the bar-weighted score. */
export function sumDist(ds: (GradeDist | undefined)[]): GradeDist | null {
  const have = ds.filter((d): d is GradeDist => !!d && d.n > 0);
  if (!have.length) return null;
  const counts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  let n = 0, nNone = 0, nNg = 0, sc = 0;
  for (const d of have) {
    (Object.keys(counts) as (keyof typeof counts)[]).forEach((g) => { counts[g] += d.counts[g]; });
    n += d.n; nNone += d.n_none; nNg += d.n_ng; sc += (d.score ?? 0) * d.n;
  }
  const sh = (c: number) => c / n;
  return { n, n_none: nNone, n_ng: nNg, counts, shares: { A: sh(counts.A), B: sh(counts.B), C: sh(counts.C), D: sh(counts.D), E: sh(counts.E) },
    p_le_b: sh(n - counts.A), p_le_c: sh(counts.C + counts.D + counts.E), p_d: sh(counts.D), p_a: sh(counts.A), score: sc / n };
}
