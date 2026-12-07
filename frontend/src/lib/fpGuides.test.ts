// U-183 B: the FP continuous chart's guides — the others read from their own datum (a camera far off-centre changes
// nothing) · a camera moving against the other three: r ≈ −1 and its flipped line on the others' median · columns with
// no value left empty.
import { describe, expect, it } from 'vitest';
import { corr, fpGuides, type GuideRow } from './fpGuides';

const bars = [0, 0, 0, 0, 0, 0];
const odd = [true, false, true, false, true, false];
const wave = [0, 1, 2, 3, 2, 1];
const row = (cam: string, base: number, sign = 1, noise = 0): GuideRow => ({
  cam, axis: 'x', v: wave.map((w, i) => base + sign * w + (i % 2 ? noise : -noise)), ma: wave.map((w) => base + sign * w),
  datum: [{ bar: 0, odd: base, even: base }],
});

describe('fpGuides (U-183 B)', () => {
  it('reads the others from their own datum — their image centres do not matter', () => {
    const g = fpGuides(row('FP3', 100, -1), [row('FP1', -50), row('FP2', 7), row('FP4', 2000)], bars, odd);
    expect(g.med.odd.map((x, i) => (odd[i] ? x : null))).toEqual([100, null, 102, null, 102, null]);
    expect(g.med.even[1]).toBe(101);
  });
  it('a camera against the other three: r −1 · its flip lies on their median', () => {
    const g = fpGuides(row('FP3', 100, -1), [row('FP1', 0), row('FP2', 5), row('FP4', -5)], bars, odd, 'x');
    expect(g.r).toBeCloseTo(-1, 6);
    expect(g.r2).toBeCloseTo(1, 6); // (U-196: the relation after the turn — read)
    expect(g.n).toBe(6);
    for (let k = 0; k < 6; k++) { const s = odd[k] ? 'odd' : 'even'; expect(g.flip[s][k]).toBeCloseTo(g.med[s][k]!, 9); }
  });
  it('U-196: 180° — this row negated about its datum; 90° — the X row shows −Y and the Y row X (the camera\'s other axis)', () => {
    const others = [row('FP1', 0), row('FP2', 5), row('FP4', -5)];
    const g = fpGuides(row('FP3', 100, -1), others, bars, odd, 'r180');
    expect(g.r2).toBeCloseTo(1, 6);
    const yRow = { ...row('FP3', 40, -1), axis: 'y' }; // (90°: the camera read (ry, −rx) — its Y row is the true −X: the X row takes −Y)
    const t = fpGuides(row('FP3', 100, 0), others, bars, odd, 'r90', yRow);
    for (let k = 0; k < 6; k++) { const s = odd[k] ? 'odd' : 'even'; expect(t.flip[s][k]).toBeCloseTo(t.med[s][k]!, 9); }
    expect(fpGuides(row('FP3', 100, -1), others, bars, odd).flip.odd.every((x) => x == null)).toBe(true); // (off: no turned line)
  });
  it('no other value: no median there · corr needs three pairs', () => {
    const lone = row('FP1', 0); lone.ma = lone.ma!.map((x, i) => (i === 2 ? null : x));
    const g = fpGuides(row('FP3', 0), [lone], bars, odd);
    expect(g.med.odd[2]).toBeNull();
    expect(corr([1, 2], [2, 4])).toBeNull();
  });
});
