// 6단계 3D 의 나머지 ⑦ (S6_3D_홀짝_설계 · review S6-7 §4 — NOTE_1126 §4 '남는 0.9 %'): the odd · even layers' split in the 3D.
// The engine's numbers only (features.parity_offset_error_um · its 95 % interval — U-93, nothing computed anew there); the drawing
// with the split closed is the bar's own data: each corner series less its parity's median offset from the whole median (no sign
// convention to trust — the split is closed, never doubled). Drawing only: the values are as they are.

const KEYS = ['l1_x', 'l1_y', 'l2_x', 'l2_y', 'l3_x', 'l3_y', 'l4_x', 'l4_y'];
const median = (a: number[]) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };

/** d′: the corner series with the two parities' centres brought together (each series' odd · even medians → its whole median). */
export function closeSplit(d: Record<string, number[]>, odd: boolean[]): Record<string, number[]> {
  const out: Record<string, number[]> = { ...d };
  for (const k of KEYS) {
    const v = d[k]; if (!v) continue;
    const all = median(v), mo = median(v.filter((_, i) => odd[i])), me = median(v.filter((_, i) => !odd[i]));
    out[k] = v.map((x, i) => x - ((odd[i] ? mo : me) - all));
  }
  return out;
}

export type Split = { g: number; lo: number; hi: number };
/** The engine's split of this bar (none when it gave none). */
export function engineSplit(f: Record<string, unknown> | null | undefined): Split | null {
  const g = Number(f?.parity_offset_error_um), lo = Number(f?.parity_offset_error_um_ci95_lo), hi = Number(f?.parity_offset_error_um_ci95_hi);
  return Number.isFinite(g) ? { g, lo: Number.isFinite(lo) ? lo : 0, hi: Number.isFinite(hi) ? hi : g } : null;
}

/** (가) — review S6-7 §4: the split is surely there (its 95 % low end > 0) and draws the bar as two lumps (more than half the
 *  deviation without it). The drawing's matter: the note's words carry no judgement; (나) 'larger than the usual' waits for k. */
export const SPLIT_SHARE = 0.5;
export const splitDraws = (s: Split | null, dPrime: number): boolean => !!s && s.lo > 0 && s.g > SPLIT_SHARE * dPrime;
