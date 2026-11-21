// RC8 U-15 · U-16 (REVIEW_NOTE_1120_1824): the growth inside a bar beside its µm as the design margin it uses, in the same words
// as ④'s factor waterfall ("마진 n %p") — 없음 < 2 %p ≤ 작음 < 5 ≤ 큼 < 10 ≤ 등급 한 칸 (the bounds: the server's
// effect_levels_pct). No design margin (file data): the µm floor alone, said so.
import type { EffectLevel } from '../api';
import { EFFECT_LEVEL } from './palette';

export const LEVEL_KO: Record<EffectLevel, string> = { none: '없음', small: '작음', big: '큼', grade: '등급 한 칸' };

/** " · 마진 3.2 %p (작음)" — empty without a design margin. */
export function marginWords(pct: number | null | undefined, level: EffectLevel | null | undefined): string {
  if (pct == null || !level) return ' · 설계 마진 없음(µm 기준)';
  return ` · 마진 ${pct.toFixed(1)} %p (${LEVEL_KO[level]})`;
}

/** The band colour of a growing bar: its level, else (no design margin) its own colour. */
export function levelColor(level: EffectLevel | null | undefined): string {
  return level ? EFFECT_LEVEL[level] : EFFECT_LEVEL.um;
}
