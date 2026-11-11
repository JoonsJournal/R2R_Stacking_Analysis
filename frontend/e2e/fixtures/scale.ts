// A company-scale ② timeline (부산, a day): 155 equipments, 91 models, 290 rolls, 4,705 bars — deterministic
// (seeded), with pauses over 15 min, restarts, rolls cut at the start of the period and rolls still stacking.
import type { GradeDist, Timeline, TimelineRoll } from '../../src/api';

export const SCALE = { equipments: 155, models: 91, rolls: 290, bars: 4705 };
const T0 = Date.parse('2026-11-05T08:00:00Z');
const DAY_S = 86_400;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 19);

/** Rolls per equipment (sum 290) and bars per roll (sum 4,705), spread unevenly but reproducibly. */
function dist(gs: TimelineRoll['grades']): GradeDist {
  const have = (gs ?? []).filter((x): x is 'A' | 'B' | 'C' | 'D' | 'E' => x != null);
  const n = have.length;
  const counts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  have.forEach((x) => { counts[x]++; });
  const sh = (c: number) => (n ? c / n : null);
  return { n, n_none: (gs ?? []).length - n, n_ng: 0, counts, shares: { A: sh(counts.A), B: sh(counts.B), C: sh(counts.C), D: sh(counts.D), E: sh(counts.E) },
    p_le_c: sh(counts.C + counts.D + counts.E), p_d: sh(counts.D), p_a: sh(counts.A), score: null };
}

export function scaleTimeline(seed = 20261105): Timeline {
  const g = rng(seed + 1);
  const r = rng(seed);
  const rollsPer = Array.from({ length: SCALE.equipments }, () => 1);
  for (let k = SCALE.equipments; k < SCALE.rolls; k++) rollsPer[Math.floor(r() * SCALE.equipments)]++;
  const barsPer = Array.from({ length: SCALE.rolls }, () => 1);
  for (let k = SCALE.rolls; k < SCALE.bars; k++) barsPer[Math.floor(r() * SCALE.rolls)]++;
  let roll = 0;
  const equipments = rollsPer.map((nr, e) => {
    const equip = `EQ${String(e + 1).padStart(3, '0')}`;
    const model = `M${String((e % SCALE.models) + 1).padStart(3, '0')}`;
    const span = DAY_S / nr;
    const rolls: TimelineRoll[] = [];
    for (let k = 0; k < nr; k++, roll++) {
      const nb = barsPer[roll];
      const start = Math.round(k * span + r() * 600);
      const len = Math.max(nb * 60, Math.round(span * (0.6 + 0.35 * r())));
      const per = len / nb;
      const bars: TimelineRoll['bars'] = [];
      const gaps: [number, number][] = [];
      for (let b = 0; b < nb; b++) {
        const a = Math.round(b * per), z = Math.round((b + 1) * per - Math.min(30, per * 0.05));
        bars.push(r() < 0.04 ? [a, z, [Math.round((a + z) / 2)]] : [a, z]);
      }
      if (nb > 3 && r() < 0.2) { // one pause over 15 min: the later bars move on
        const at = 1 + Math.floor(r() * (nb - 2)), pause = 1200 + Math.round(r() * 3600);
        for (let b = at; b < nb; b++) { const x = bars[b]; x[0] += pause; x[1] += pause; if (x.length === 3) x[2] = x[2].map((v) => v + pause); }
        gaps.push([bars[at - 1][1], bars[at][0]]);
      }
      const end = start + bars[nb - 1][1];
      rolls.push({
        roll_id: `R${String(e + 1).padStart(3, '0')}${String(k + 1).padStart(5, '0')}@${iso(T0 + start * 1000).replace(/[-:]/g, '').slice(0, 13)}`,
        product: model, start: iso(T0 + start * 1000), end: iso(T0 + end * 1000), n_bars: nb, n_ng: r() < 0.3 ? 1 : 0,
        bar_from: k === 0 && r() < 0.5 ? 3 : 1, bar_to: nb, layers: 100 + Math.round(r() * 600), mean: r() < 0.03 ? null : Math.round(r() * 1500) / 100,
        n_values: nb, shape_counts: { normal: nb }, layouts: [4 + Math.floor(r() * 3)], cam_off: 0,
        head_cut: k === 0 && start < 900, in_progress: k === nr - 1 && end > DAY_S - 1200, bars, gaps,
      });
    }
    const means = rolls.map((x) => x.mean).filter((v): v is number => v != null);
    // final grades (v0.6 ② stripes): their own generator, so the rest of the fixture stays as it was
    const all: TimelineRoll['grades'] = [];
    for (const x of rolls) {
      x.grades = x.bars.map(() => { const u = g(); return u < 0.03 ? null : u < 0.45 ? 'A' : u < 0.75 ? 'B' : u < 0.92 ? 'C' : u < 0.99 ? 'D' : 'E'; });
      x.grade_dist = dist(x.grades);
      all.push(...x.grades);
    }
    const ed = dist(all);
    return { equip_id: equip, rolls, model, models: [model], n_rolls: nr, worst: means.length ? Math.max(...means) : null, grade_dist: ed, le_c: ed.p_le_c };
  });
  return { metric: 'Tilt', unit: 'µm/100층', equipments, period: [iso(T0), iso(T0 + DAY_S * 1000)], site: 'scale' };
}
