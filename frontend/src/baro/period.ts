// 7단계 차례 0 걸음 3-5 나 (S7_차례0_걸음3_걸음0 §6 · 물음 2 — U-152): one period — the roll windows' period (the matrix's 기간 ·
// the cards' · the server's from · to) is the filter's (the set's fence), read and set in one place. A period end given as a
// date takes the whole day (a start given as a date: from its midnight — the matrix's parser needs a time).
import type { Fence } from '../core/targets/types';

export type Period = { from: string | null; to: string | null };

/** The period the roll windows ask with (the server's from · to), or null. */
export function periodOf(fence: Fence): Period | null {
  const p = fence.period;
  return p ? { from: !p[0] ? null : p[0].length === 10 ? `${p[0]}T00:00:00` : p[0], to: p[1] === '~' ? null : p[1].length === 10 ? `${p[1]}T23:59:59` : p[1] } : null; // (open ends: none)
}
/** The fence with the period set (null: let go) — a missing end is the data's own (kept open: '' sorts first · '~' last). */
export function withPeriod(fence: Fence, p: Period | null): Fence {
  return { ...fence, period: p && (p.from || p.to) ? [p.from ?? '', p.to ?? '~'] : undefined };
}
