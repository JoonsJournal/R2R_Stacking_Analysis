import { describe, expect, it } from 'vitest';
import { closeSplit, engineSplit, splitDraws } from './paritySplit';

describe('the odd · even split in the 3D (6단계 3D ⑦)', () => {
  it('closes the split: a series whose odd layers sit +1 and even −1 apart comes back to one centre — never doubled', () => {
    const n = 40, odd = Array.from({ length: n }, (_, i) => i % 2 === 0);
    const v = Array.from({ length: n }, (_, i) => (odd[i] ? 1 : -1) + 0.01 * Math.sin(i));
    const c = closeSplit({ l1_x: v, l1_y: v.map((x) => -x) }, odd);
    const mo = c.l1_x.filter((_, i) => odd[i]).reduce((a, b) => a + b, 0) / (n / 2), me = c.l1_x.filter((_, i) => !odd[i]).reduce((a, b) => a + b, 0) / (n / 2);
    expect(Math.abs(mo - me)).toBeLessThan(0.05); // (was 2 apart)
    expect(c.l1_x.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeLessThan(0.1); // (the deviation without the split is the small wiggle)
    expect(c.l2_x).toBeUndefined(); // (a corner not given stays not given)
  });
  it('(가): drawn as two lumps only when the split is surely there and outweighs half the deviation without it', () => {
    expect(splitDraws(engineSplit({ parity_offset_error_um: 300, parity_offset_error_um_ci95_lo: 250 }), 400)).toBe(true);
    expect(splitDraws(engineSplit({ parity_offset_error_um: 300, parity_offset_error_um_ci95_lo: 0 }), 400)).toBe(false); // (not sure)
    expect(splitDraws(engineSplit({ parity_offset_error_um: 100, parity_offset_error_um_ci95_lo: 50 }), 400)).toBe(false); // (small beside the deviation)
    expect(splitDraws(engineSplit({}), 1)).toBe(false);
  });
});
