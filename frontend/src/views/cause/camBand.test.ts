// U-183 A (검토 S7-94a): the band's two rules — the readable rolls differ in sign (the pooled value means nothing) · the sign
// changes once in time (→ [앞의 롤만] [뒤의 롤만]); unreadable rolls are not counted.
import { describe, expect, it } from 'vitest';
import { mixedSign, oneSplit, relColour, type Band } from './camBand';

const rel = (fp3x: number | null) => [[1, 1], [1, 1], [fp3x, 1], [1, 1]];
const ok = (r: boolean) => [[true, true], [true, true], [r, true], [true, true]];
const b = (roll: string, t0: string, v: number | null, readable = true): Band => ({ roll, t0, rel: rel(v), ok: ok(readable), noise: [1, 1, 1, 1] });

describe('the camera band (U-183 A)', () => {
  it('opposite then together, once in time: mixed · split at the first roll after', () => {
    const bs = [b('R1', '2026-11-28T08', -0.95), b('R2', '2026-11-29T08', -0.9), b('R3', '2026-12-01T08', 0.92), b('R4', '2026-12-02T08', 0.95)];
    expect(mixedSign(bs, 2, 0)).toBe(true);
    expect(oneSplit(bs, 2, 0)).toEqual({ at: 2, before: ['R1', 'R2'], after: ['R3', 'R4'] });
    expect(mixedSign(bs, 0, 0)).toBe(false);
    expect(oneSplit(bs, 0, 0)).toBeNull();
  });
  it('an unreadable roll is not counted · two changes are no split', () => {
    const one = [b('R1', '2026-11-28T08', -0.95), b('R2', '2026-11-29T08', 0.9, false)];
    expect(mixedSign(one, 2, 0)).toBe(false);
    const zig = [b('R1', '1', -0.9), b('R2', '2', 0.9), b('R3', '3', -0.9)];
    expect([mixedSign(zig, 2, 0), oneSplit(zig, 2, 0)]).toEqual([true, null]);
  });
  it('the colour: +1 green · 0 grey · −1 red', () => {
    expect([relColour(1), relColour(0), relColour(-1)]).toEqual(['rgb(46,125,50)', 'rgb(154,160,166)', 'rgb(198,40,40)']);
  });
});
