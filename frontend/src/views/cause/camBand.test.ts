// U-183 A (검토 S7-94a): the band's two rules — the readable rolls differ in sign (the pooled value means nothing) · the sign
// changes once in time (→ [앞의 롤만] [뒤의 롤만]); unreadable rolls are not counted.
import { describe, expect, it } from 'vitest';
import { camState, mixedSign, oneSplit, relColour, type Band } from './camBand';
import { periodOf } from './camCards';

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

// 검토 S7-96 §2-1: the band's state is the judgement's eye — a roll with only a spacing (every camera opposite to the others'
// median) is no camera flip: red 0 · several apart 8 · a roll with one camera flipped on X: red 1 · the card's period reads it.
const OK4 = [[true, true], [true, true], [true, true], [true, true]];
const spacing: Band = { roll: 'S', t0: '2026-11-01T08', rel: [[-1, -1], [-1, -1], [-1, -1], [-1, -1]], ok: OK4, noise: null };
const oneFlip = (roll: string, t0: string): Band => ({ roll, t0, rel: [[0.9, 0.9], [0.9, 0.9], [-0.95, 0.9], [0.9, 0.9]], ok: OK4, noise: null });
const fine = (roll: string, t0: string): Band => ({ roll, t0, rel: [[0.9, 0.9], [0.9, 0.9], [0.9, 0.9], [0.9, 0.9]], ok: OK4, noise: null });
const states = (b: Band) => [0, 1, 2, 3].flatMap((c) => [0, 1].map((ax) => camState(b, c, ax).s));

describe('the camera band state (검토 S7-96 §2-1)', () => {
  it('a spacing-only roll: red 0 · several apart 8', () => {
    const s = states(spacing);
    expect(s.filter((x) => x === 'flip1').length).toBe(0);
    expect(s.filter((x) => x === 'multi').length).toBe(8);
    expect(camState(spacing, 0, 0).k).toBe(4);
  });
  it('one camera flipped on X: red 1 · the rest together', () => {
    const s = states(oneFlip('A', '2026-11-01T08'));
    expect(s.filter((x) => x === 'flip1')).toEqual(['flip1']);
    expect(camState(oneFlip('A', '2026-11-01T08'), 2, 0).s).toBe('flip1');
  });
  it('the card\'s period: a camera flip only — a spacing roll is not this camera\'s flip', () => {
    const bands = [oneFlip('A', '2026-11-01T08'), oneFlip('B', '2026-11-02T08'), fine('C', '2026-11-03T08')];
    expect(periodOf(bands, 2, 0)).toMatchObject({ kind: 'split', a: '11/01', b: '11/02', c: '11/03' });
    expect(periodOf([spacing, spacing], 0, 0).kind).not.toBe('all');
    expect(oneSplit(bands, 2, 0)?.after).toEqual(['C']);
    expect(mixedSign(bands, 2, 0)).toBe(true);
  });
});
