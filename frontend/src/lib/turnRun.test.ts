import { describe, expect, it } from 'vitest';
import type { FpRun, FpRunSeries } from '../api';
import rule from '../../../backend/tests/fixtures/turn_rule.json';
import { groupTurn, groupTurnOf, letGoIfElsewhere, pageEpoch, turnNow, turnRun, type TurnDeg, type TurnedSeries } from './turnRun';
import { turnMove } from './turnView';

// U-202 (검토 S7-163f §2-1): several cameras turned in the FP run — the values per camera = turnMove · the one rule table ·
// a camera whose X row alone is shown still turns (its Y read behind) · the others as they are · off = the same run.
const ser = (cam: string, axis: 'x' | 'y', v: number[], datum = 0): FpRunSeries => ({
  cam, axis, v, ma: v, lo: v.map((x) => x - 1), hi: v.map((x) => x + 1), lo_at: v.map(() => 0), hi_at: v.map(() => 1),
  datum: [{ bar: 1, odd: datum, even: datum, sd: null }], slope: [{ bar: 1, slope_um_per_100: 2, sd: null }],
});
const run = (series: FpRunSeries[]): FpRun => ({
  equip_id: 'EQ', product: 'M', rolls: ['R1'], value: 'disp', ng: false, layers: null, ma: 1, x: 2, window: [0, 2], step: 1,
  bars: [], hidden_ng: 0, missing_range: 0, series, layer_of: { bar: [1, 1], layer: [1, 2], odd: [true, false] },
});
const P = rule.point as [number, number];
const four = () => run(['FP1', 'FP2', 'FP3', 'FP4'].flatMap((c, i) => [ser(c, 'x', [P[0] + i, P[0]]), ser(c, 'y', [P[1] + i, P[1]])]));
const at = (d: FpRun | null, cam: string, axis: string) => d!.series.find((s) => s.cam === cam && s.axis === axis)! as TurnedSeries;

describe('turnRun — several cameras, the one rule', () => {
  it('each turned camera = turnMove (= the rule table) · the others unchanged', () => {
    for (const deg of [90, 180, 270] as TurnDeg[]) {
      const d = turnRun(four(), { cams: ['FP1', 'FP3'], deg });
      for (const cam of ['FP1', 'FP3']) {
        const i = cam === 'FP1' ? 0 : 2;
        expect([at(d, cam, 'x').v![1], at(d, cam, 'y').v![1]]).toEqual((rule.back as Record<string, number[]>)[String(deg)]);
        expect([at(d, cam, 'x').v![0], at(d, cam, 'y').v![0]]).toEqual(turnMove([P[0] + i, P[1] + i], deg === 90 ? 'r90' : deg === 180 ? 'r180' : 'r270'));
        expect(at(d, cam, 'x').turned).toBe(deg);
        expect(at(d, cam, 'x').slope).toEqual([]);
      }
      for (const cam of ['FP2', 'FP4']) expect(at(d, cam, 'x')).toBe(at(four(), cam, 'x') && at(d, cam, 'x')); // (the same object)
      expect(at(d, 'FP2', 'x').v).toEqual(at(four(), 'FP2', 'x').v);
    }
  });

  it('about each row\'s own datum · a negated min / max swap (180°)', () => {
    const d0 = run([ser('FP3', 'x', [10], 4), ser('FP3', 'y', [7], 2)]);
    d0.layer_of = { bar: [1], layer: [1], odd: [true] };
    const d = turnRun(d0, { cams: ['FP3'], deg: 180 });
    expect(at(d, 'FP3', 'x').v).toEqual([4 - (10 - 4)]);
    expect(at(d, 'FP3', 'x').lo).toEqual([4 - (11 - 4)]); // (lo from hi)
    expect(at(d, 'FP3', 'x').lo_at).toEqual([1]); // (where the min lies = where the measured max lay)
    const d9 = turnRun(d0, { cams: ['FP3'], deg: 90 });
    expect(at(d9, 'FP3', 'x').v).toEqual([4 - (7 - 2)]); // (X gets −Y about Y's datum, laid on X's)
  });

  it('a thinned column, two far datums: min · max of both = of the turned parities (the scale holds the lines)', () => {
    const x: FpRunSeries = { cam: 'FP1', axis: 'x', ma: [0], lo: [0], hi: [0], ma_odd: [-100], lo_odd: [-101], hi_odd: [-99], ma_even: [-1500], lo_even: [-1501], hi_even: [-1499],
      datum: [{ bar: 1, odd: -100, even: -1500, sd: null }], slope: [] };
    const y: FpRunSeries = { cam: 'FP1', axis: 'y', ma: [0], lo: [0], hi: [0], ma_odd: [-200], lo_odd: [-205], hi_odd: [-195], ma_even: [-210], lo_even: [-215], hi_even: [-205],
      datum: [{ bar: 1, odd: -200, even: -210, sd: null }], slope: [] };
    const d0 = run([x, y]); d0.step = 4; d0.layer_of = { bar: [1], layer: [1], odd: [true] };
    const t = at(turnRun(d0, { cams: ['FP1'], deg: 90 }), 'FP1', 'x');
    expect(t.lo_odd).toEqual([-100 - (-195 + 200)]); // (X gets −Y: −hi of Y about its datum)
    expect(t.lo).toEqual([Math.min(t.lo_odd![0]!, t.lo_even![0]!)]);
    expect(t.hi).toEqual([Math.max(t.hi_odd![0]!, t.hi_even![0]!)]);
    expect(t.hi![0]! - t.lo![0]!).toBeGreaterThan(1300); // (both parities' places — not one averaged datum)
  });

  it('off · no camera · null: the same run (the very object)', () => {
    const d = four();
    expect(turnRun(d, null)).toBe(d);
    expect(turnRun(d, { cams: [], deg: 90 })).toBe(d);
    expect(turnRun(d, { cams: ['FP1'], deg: 0 })).toBe(d);
  });

  it('the group value applies on its equipment only', () => {
    expect(turnNow({ eq: 'EQ1', cams: ['FP3'], deg: 90 }, 'EQ1')).toEqual({ cams: ['FP3'], deg: 90 });
    expect(turnNow({ eq: 'EQ1', cams: ['FP3'], deg: 90 }, 'EQ2')).toBeNull();
    expect(turnNow({ eq: 'EQ1', cams: ['FP3'], deg: 0 }, 'EQ1')).toBeNull();
    expect(turnNow(undefined, 'EQ1')).toBeNull();
  });

  it('the group value: its equipment · data set only · set before this page was opened → off (the cameras kept)', () => {
    const v = groupTurn('EQ1', 'ds1', ['FP3'], 90);
    expect(groupTurnOf(v, 'EQ1', 'ds1')).toEqual({ cams: ['FP3'], deg: 90 });
    expect(groupTurnOf(v, 'EQ1', 'ds2')).toBeNull();
    expect(groupTurnOf(v, 'EQ2', 'ds1')).toBeNull();
    expect(groupTurnOf({ ...v, at: pageEpoch() - 1 }, 'EQ1', 'ds1')).toEqual({ cams: ['FP3'], deg: 0 });
  });

  it('let go when the target is another equipment or data set — not while it is not resolved yet', () => {
    const v = groupTurn('EQ1', 'ds1', ['FP3'], 90);
    let n = 0; const clear = () => { n += 1; };
    letGoIfElsewhere(v, 'EQ1', 'ds1', clear); letGoIfElsewhere(v, 'EQ1', undefined, clear); letGoIfElsewhere(v, '', 'ds1', clear);
    expect(n).toBe(0);
    letGoIfElsewhere(v, 'EQ2', 'ds1', clear); letGoIfElsewhere(v, 'EQ1', 'ds2', clear);
    expect(n).toBe(2);
  });
});
