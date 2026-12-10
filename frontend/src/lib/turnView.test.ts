import { describe, expect, it } from 'vitest';
import { fpGuides, type GuideRow } from './fpGuides';
import { turnFrame, turnMove, type Turn } from './turnView';

// (U-200 · 검토 S7-158a §3-1: the same point turned by the FP chart's rule and the animation's — the same values, both axes)
const row = (cam: string, axis: string, vals: number[]): GuideRow => ({
  key: `${cam}${axis}`, cam, axis, datum: [{ bar: 1, odd: 0, even: 0 }], ma_odd: vals, ma_even: vals,
} as unknown as GuideRow);

describe('돌려 보기 — the FP chart\'s rule, one camera', () => {
  it('90 · 180 · 270: (x, y) turned back as the FP chart turns its rows', () => {
    expect(turnMove([3, 5], 'r180')).toEqual([-3, -5]);
    expect(turnMove([3, 5], 'r90')).toEqual([-5, 3]);
    expect(turnMove([3, 5], 'r270')).toEqual([5, -3]);
    expect(turnMove([3, 5], 'off')).toEqual([3, 5]);
  });

  it('the same values as fpGuides (both axes) for every turn', () => {
    const x = 3, y = 5;
    for (const turn of ['r90', 'r180', 'r270'] as Turn[]) {
      const gx = fpGuides(row('FP3', 'x', [x]), [], [1], [true], turn, row('FP3', 'y', [y]));
      const gy = fpGuides(row('FP3', 'y', [y]), [], [1], [true], turn, row('FP3', 'x', [x]));
      const t = turnMove([x, y], turn);
      expect([gx.flip.odd[0], gy.flip.odd[0]]).toEqual(t);
    }
  });

  it('a frame: only that camera turned, the input kept', () => {
    const ms: ([number, number] | null)[] = [[1, 2], null, [3, 5], [7, 8]];
    expect(turnFrame(ms, 2, 'r180')).toEqual([[1, 2], null, [-3, -5], [7, 8]]);
    expect(ms[2]).toEqual([3, 5]);
    expect(turnFrame(ms, 2, 'off')).toBe(ms);
  });
});

// (rc7 만약 보기 M1 §2-2: one table for the server and the screen — backend/tests/fixtures/turn_rule.json, read by pytest too)
describe('the turn rule table shared with the server', () => {
  it('turnMove gives the table\'s values', async () => {
    const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as { readFileSync: (p: string, e: string) => string };
    const cwd = (globalThis as { process?: { cwd: () => string } }).process?.cwd() ?? '.';
    const rule = JSON.parse(fs.readFileSync(`${cwd}/../backend/tests/fixtures/turn_rule.json`, 'utf-8')) as { point: [number, number]; back: Record<string, [number, number]> };
    for (const [deg, want] of Object.entries(rule.back)) expect(turnMove(rule.point, `r${deg}` as Turn)).toEqual(want);
  });
});
