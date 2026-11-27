// RC6 4-3 the roll-trend analysis under the shared condition (store rtCond, every window — lib/link 보기): outlier bars in /
// out / only, "이 구간만 분석" (only these bars) and "이 구간 빼고 분석" (without these). The plain answer names the outlier
// bars; when the condition leaves bars out, the analysis is asked again with them (GET roll-trend?exclude=…; the server
// keeps each condition, ETag 304 for a second window). The roll-trend tab, the FP run chart's rows and the diagnosis use it.
import { useMemo } from 'react';
import { api, type RollTrend } from '../api';
import { useAsync } from '../hooks';
import { type RtCond, useUI } from '../store';

export function excludeOf(base: RollTrend | null, c: RtCond): string[] {
  if (!base) return [];
  const all = base.rolls.flatMap((r) => r.series?.uids ?? []);
  const out = c.out === 'out' ? base.rolls.flatMap((r) => (r.outlier_bars ?? []).map((o) => o.uid)) : [];
  const shown = c.only?.filter((u) => all.includes(u)); // (bars of rolls no longer shown: ignored — never "leave out every bar")
  const keep = shown?.length ? new Set(shown) : null;
  const ex = [...new Set([...out, ...c.drop, ...(keep ? all.filter((u) => !keep.has(u)) : [])])].filter((u) => all.includes(u)).sort();
  // never "leave out every bar" (prerelease RB9: 이 구간만 then 이 구간 빼고 on the same bars asked for an analysis of nothing)
  return ex.length >= all.length ? [...new Set([...out, ...c.drop])].filter((u) => all.includes(u)).sort().slice(0, Math.max(0, all.length - 1)) : ex;
}

/** `dataset`: a 2판 window's (G5 ③ — the old store has none there); none: the old frame's (as before). */
export function useRollTrend(eq: string, product: string | null, rolls: string[], on = true, dataset: string | null = null) {
  const cond = useUI((s) => s.rtCond);
  const [base, err, , retry] = useAsync(() => (on && rolls.length ? api.rollTrend(eq, { product, rolls, ...(dataset ? { dataset } : {}) }) : Promise.resolve(null)), [eq, product, rolls.join(','), on, dataset]);
  const exclude = useMemo(() => excludeOf(base, cond), [base, cond]);
  const [cut, err2] = useAsync(() => (base && exclude.length ? api.rollTrend(eq, { product, rolls, exclude, ...(dataset ? { dataset } : {}) }) : Promise.resolve(null)), [base, exclude.join(','), dataset]);
  const d = exclude.length ? cut : base;
  const outliers = useMemo(() => new Set((base?.rolls ?? []).flatMap((r) => (r.outlier_bars ?? []).map((o) => o.uid))), [base]);
  return { d, base, err: err ?? err2, retry, cond, exclude, outliers, waiting: !!exclude.length && !cut };
}

/** The diagnosis (4-5) under the same condition as the roll-trend tab and the run chart (one exclude list). */
export function useDiagnosis(eq: string, product: string | null, rolls: string[], on = true) {
  const t = useRollTrend(eq, product, rolls, on);
  const [diag, err, , retry] = useAsync(() => (on && rolls.length && t.base ? api.rollDiagnosis(eq, { product, rolls, exclude: t.exclude }) : Promise.resolve(null)),
    [eq, product, rolls.join(','), on, !!t.base, t.exclude.join(',')]);
  return { ...t, diag, diagErr: err ?? t.err, diagRetry: err ? retry : t.retry }; // (RC7 1-1: the panel says a failure of either step)
}

export const setRtCond = (c: Partial<RtCond>) => useUI.getState().set({ rtCond: { ...useUI.getState().rtCond, ...c } });
/** 이 구간 빼고: these bars out — and out of an "이 구간만" list too, so the later choice changes the earlier (RB9). */
export function dropBars(uids: string[]): void {
  const c = useUI.getState().rtCond;
  const only = c.only ? c.only.filter((u) => !uids.includes(u)) : null;
  setRtCond({ drop: [...new Set([...c.drop, ...uids])], only: only && only.length ? only : null });
}

/** The condition in words for the state lines ("" when the analysis takes every bar as it is). */
export function condText(c: RtCond, lab: (u: string) => string, nOut: number): string {
  const p: string[] = [];
  if (c.only?.length) p.push(`${lab(c.only[0])} ~ ${lab(c.only[c.only.length - 1])} 만`);
  if (c.drop.length) p.push(c.drop.length === 1 ? `${lab(c.drop[0])} 뺌` : `${lab(c.drop[0])} ~ ${lab(c.drop[c.drop.length - 1])} 뺌 (${c.drop.length}개)`);
  if (c.out === 'out') p.push(`이상 bar ${nOut}개 뺌`);
  if (c.out === 'only') p.push('이상 bar 만 보기');
  return p.join(' · ');
}
