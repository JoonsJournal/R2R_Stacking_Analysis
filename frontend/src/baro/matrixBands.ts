// 5단계 차례 3-나 걸음 1 (S5_차례3나_걸음0_묶음띠.md §1 · review S5-6 §3): a mixed pick on one sheet — one band per
// (equipment, model), in the order the window's option `group` says (equipment › model · model › equipment), up to 1,000
// rolls (the bands after that are left and said — UI_04 R-6: never dropped silently). The rolls of a band come from the
// tree (the explorer's count — no question asked).
import type { TargetRef } from '../core/targets/types';

export type BandOrder = 'eq' | 'model';
export const BAND_ROLL_CAP = 1000;

export type Band = { model: TargetRef; eq: string; product: string; rolls: number; marks: TargetRef[] };
export type Bands = { bands: Band[]; left: { bands: number; rolls: number }; total: number };

const naturally = (a: string, b: string) => a.localeCompare(b, 'ko', { numeric: true });

/** The bands of the resolved units (each a model with its marks): ordered, cut at `cap` rolls (the first band always shown —
 *  a model longer than the cap is shown whole). `rollsOf` = the model's rolls known (undefined: not read yet — counted 0). */
export function bandsOf(units: { ref: TargetRef; marks?: TargetRef[] }[], rollsOf: (model: TargetRef) => number | undefined,
  order: BandOrder = 'eq', cap = BAND_ROLL_CAP): Bands {
  const all: Band[] = units.filter((u) => u.ref.kind === 'product').map((u) => {
    const [eq, product] = u.ref.id.split('|');
    return { model: u.ref, eq, product, rolls: Math.max(0, rollsOf(u.ref) ?? 0), marks: u.marks ?? [] };
  });
  all.sort(order === 'model'
    ? (a, b) => naturally(a.product, b.product) || naturally(a.eq, b.eq)
    : (a, b) => naturally(a.eq, b.eq) || naturally(a.product, b.product));
  const bands: Band[] = [];
  let n = 0;
  for (const b of all) {
    if (bands.length && n + b.rolls > cap) break;
    bands.push(b); n += b.rolls;
  }
  const total = all.reduce((s, b) => s + b.rolls, 0);
  return { bands, left: { bands: all.length - bands.length, rolls: total - n }, total };
}
