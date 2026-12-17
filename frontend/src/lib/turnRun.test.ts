import { describe, expect, it } from 'vitest';
import type { FpRun, FpRunSeries } from '../api';
import rule from '../../../backend/tests/fixtures/turn_rule.json';
import { allAt, degOf, degsOf, degsSig, groupTurn, groupTurnOf, letGoIfElsewhere, pageEpoch, turnNow, turnRun, turnTag, turnedCams, usedDegs, withDeg, type TurnDeg, type TurnedSeries } from './turnRun';
import { turnFramePer, turnMove } from './turnView';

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

  it('검토 S8-8 R-2: about the origin — the field\'s table on absolute values, whatever the datum', () => {
    const A = rule.absolute.point as [number, number];
    for (const deg of [90, 180, 270] as TurnDeg[]) for (const dat of [0, 4, -1500]) { // (Datum-relative · measured · corrected)
      const d0 = run([ser('FP3', 'x', [A[0]], dat), ser('FP3', 'y', [A[1]], dat + 7)]);
      d0.layer_of = { bar: [1], layer: [1], odd: [true] };
      const d = turnRun(d0, { cams: ['FP3'], deg });
      expect([at(d, 'FP3', 'x').v![0], at(d, 'FP3', 'y').v![0]]).toEqual((rule.absolute.back as Record<string, number[]>)[String(deg)]);
    }
  });

  it('every value kind × angle: X′ · Y′ from the partner (or own) row · the datum line moves with them · min / max swap', () => {
    const X = [10, -2, 7], Y = [3, 5, -8], dx = 4, dy = -9;
    const d0 = run([ser('FP1', 'x', X, dx), ser('FP1', 'y', Y, dy)]);
    d0.layer_of = { bar: [1, 1, 1], layer: [1, 2, 3], odd: [true, false, true] };
    const want: Record<number, [(k: number) => number, (k: number) => number, number, number]> = {
      90: [(k) => -Y[k], (k) => X[k], -dy, dx], 180: [(k) => -X[k], (k) => -Y[k], -dx, -dy], 270: [(k) => Y[k], (k) => -X[k], dy, -dx] };
    for (const deg of [90, 180, 270] as TurnDeg[]) {
      const d = turnRun(d0, { cams: ['FP1'], deg }), x = at(d, 'FP1', 'x'), y = at(d, 'FP1', 'y'), [fx, fy, ddx, ddy] = want[deg];
      X.forEach((_, k) => { expect(x.v![k]).toBe(fx(k)); expect(y.v![k]).toBe(fy(k)); expect(x.ma[k]).toBe(fx(k)); });
      expect(x.datum[0].odd).toBe(ddx); expect(y.datum[0].even).toBe(ddy);
      // (Datum-relative values are those of the animation's turnMove — v − datum turned)
      X.forEach((_, k) => expect([x.v![k]! - ddx, y.v![k]! - ddy]).toEqual(turnMove([X[k] - dx, Y[k] - dy], deg === 90 ? 'r90' : deg === 180 ? 'r180' : 'r270')));
      const lo = x.lo!, hi = x.hi!;
      X.forEach((_, k) => expect(lo[k]!).toBeLessThan(hi[k]!)); // (a negated min / max swap)
    }
  });

  it('corrected follows measured: the gap after the turn = sign × the partner row\'s gap', () => {
    const meas = { x: [10, 12], y: [3, 1] }, corr = { x: [10.5, 12], y: [2, 1.25] };
    const mk = (v: { x: number[]; y: number[] }) => { const d = run([ser('FP2', 'x', v.x, 100), ser('FP2', 'y', v.y, -50)]); return d; };
    for (const [deg, f] of [[90, (g: { x: number; y: number }) => ({ x: -g.y, y: g.x })], [180, (g: { x: number; y: number }) => ({ x: -g.x, y: -g.y })], [270, (g: { x: number; y: number }) => ({ x: g.y, y: -g.x })]] as const) {
      const m = turnRun(mk(meas), { cams: ['FP2'], deg: deg as TurnDeg }), c = turnRun(mk(corr), { cams: ['FP2'], deg: deg as TurnDeg });
      [0, 1].forEach((k) => {
        const g = f({ x: corr.x[k] - meas.x[k], y: corr.y[k] - meas.y[k] });
        expect(at(c, 'FP2', 'x').v![k]! - at(m, 'FP2', 'x').v![k]!).toBeCloseTo(g.x, 9);
        expect(at(c, 'FP2', 'y').v![k]! - at(m, 'FP2', 'y').v![k]!).toBeCloseTo(g.y, 9);
      });
    }
  });

  it('two 90° = 180° · 90° then 270° = the start', () => {
    const d0 = four();
    const twice = turnRun(turnRun(d0, { cams: ['FP2'], deg: 90 }), { cams: ['FP2'], deg: 90 }), once = turnRun(d0, { cams: ['FP2'], deg: 180 });
    for (const ax of ['x', 'y']) { expect(at(twice, 'FP2', ax).v).toEqual(at(once, 'FP2', ax).v); expect(at(twice, 'FP2', ax).datum).toEqual(at(once, 'FP2', ax).datum); }
    const back = turnRun(turnRun(d0, { cams: ['FP2'], deg: 90 }), { cams: ['FP2'], deg: 270 });
    for (const ax of ['x', 'y']) { expect(at(back, 'FP2', ax).v).toEqual(at(d0, 'FP2', ax).v); expect(at(back, 'FP2', ax).lo).toEqual(at(d0, 'FP2', ax).lo); }
  });

  it('a thinned column: every array from the partner\'s own (min ↔ max when negated) — no average of the parities made here', () => {
    const x: FpRunSeries = { cam: 'FP1', axis: 'x', ma: [-700], lo: [-1501], hi: [-99], ma_odd: [-100], lo_odd: [-101], hi_odd: [-99], ma_even: [-1500], lo_even: [-1501], hi_even: [-1499],
      datum: [{ bar: 1, odd: -100, even: -1500, sd: null }], slope: [] };
    const y: FpRunSeries = { cam: 'FP1', axis: 'y', ma: [-207], lo: [-215], hi: [-195], ma_odd: [-200], lo_odd: [-205], hi_odd: [-195], ma_even: [-210], lo_even: [-215], hi_even: [-205],
      datum: [{ bar: 1, odd: -200, even: -210, sd: null }], slope: [] };
    const d0 = run([x, y]); d0.step = 4; d0.layer_of = { bar: [1], layer: [1], odd: [true] };
    const t = at(turnRun(d0, { cams: ['FP1'], deg: 90 }), 'FP1', 'x');
    expect(t.lo_odd).toEqual([195]); // (X gets −Y: −hi of Y)
    expect(t.lo).toEqual([195]); expect(t.hi).toEqual([215]); expect(t.ma).toEqual([207]);
    expect(t.datum[0]).toMatchObject({ odd: 200, even: 210 }); // (the datum line moves with the values)
  });

  it('off · no camera · null: the same run (the very object)', () => {
    const d = four();
    expect(turnRun(d, null)).toBe(d);
    expect(turnRun(d, { cams: [], deg: 90 })).toBe(d);
    expect(turnRun(d, { cams: ['FP1'], deg: 0 })).toBe(d);
    expect(turnRun(d, { degs: {} })).toBe(d);
  });

  it('the group value applies on its equipment only (the U-212 form · the old {cams, deg} read)', () => {
    expect(turnNow({ eq: 'EQ1', degs: { FP3: 90 } }, 'EQ1')).toEqual({ degs: { FP3: 90 } });
    expect(turnNow({ eq: 'EQ1', cams: ['FP3'], deg: 90 }, 'EQ1')).toEqual({ degs: { FP3: 90 } });
    expect(turnNow({ eq: 'EQ1', degs: { FP3: 90 } }, 'EQ2')).toBeNull();
    expect(turnNow({ eq: 'EQ1', cams: ['FP3'], deg: 0 }, 'EQ1')).toBeNull();
    expect(turnNow({ eq: 'EQ1', degs: {} }, 'EQ1')).toBeNull();
    expect(turnNow(undefined, 'EQ1')).toBeNull();
  });

  it('the group value: its equipment · data set only · set before this page was opened → none turned', () => {
    const v = groupTurn('EQ1', 'ds1', { FP3: 90, FP1: 180 });
    expect(groupTurnOf(v, 'EQ1', 'ds1')).toEqual({ degs: { FP1: 180, FP3: 90 } });
    expect(groupTurnOf(v, 'EQ1', 'ds2')).toBeNull();
    expect(groupTurnOf(v, 'EQ2', 'ds1')).toBeNull();
    expect(groupTurnOf({ ...v, at: pageEpoch() - 1 }, 'EQ1', 'ds1')).toEqual({ degs: {} });
    // (U-212 §2-1: a value left in the workspace in the old form reads as each camera at that angle)
    expect(groupTurnOf({ eq: 'EQ1', ds: 'ds1', cams: ['FP1', 'FP3'], deg: 270, at: pageEpoch() + 1 }, 'EQ1', 'ds1')).toEqual({ degs: { FP1: 270, FP3: 270 } });
    expect(groupTurnOf({ eq: 'EQ1', ds: 'ds1', cams: ['FP1'], deg: 0, at: pageEpoch() + 1 }, 'EQ1', 'ds1')).toEqual({ degs: {} });
  });

  it('let go when the target is another equipment or data set — not while it is not resolved yet', () => {
    const v = groupTurn('EQ1', 'ds1', { FP3: 90 });
    let n = 0; const clear = () => { n += 1; };
    letGoIfElsewhere(v, 'EQ1', 'ds1', clear); letGoIfElsewhere(v, 'EQ1', undefined, clear); letGoIfElsewhere(v, '', 'ds1', clear);
    expect(n).toBe(0);
    letGoIfElsewhere(v, 'EQ2', 'ds1', clear); letGoIfElsewhere(v, 'EQ1', 'ds2', clear);
    expect(n).toBe(2);
  });
});

// U-212 (검토 S8-19a §3): each camera its own angle — a mixed value equals each camera turned alone · '넷 모두 90°' = the old
// {cams: four, deg: 90} · the old form read · the rule table (turn_rule.json) as before (the tests above).
const MIX = { FP1: 180, FP2: 270, FP3: 90 } as const;
const rOf = (g: number) => (g === 90 ? 'r90' : g === 180 ? 'r180' : 'r270') as 'r90' | 'r180' | 'r270';
describe('U-212 — each camera its own angle', () => {
  it('turnRun: a mixed value · each row = that camera turned alone · FP4 as measured', () => {
    const d0 = four(), mixed = turnRun(d0, { degs: { ...MIX } });
    for (const [cam, g] of Object.entries(MIX)) {
      const alone = turnRun(d0, { degs: { [cam]: g } });
      for (const ax of ['x', 'y']) { expect(at(mixed, cam, ax)).toEqual(at(alone, cam, ax)); expect(at(mixed, cam, ax).turned).toBe(g); }
    }
    for (const ax of ['x', 'y']) expect(at(mixed, 'FP4', ax)).toBe(at(d0, 'FP4', ax)); // (the very object)
  });

  it("turnFramePer: each camera by its own angle = turnMove of that camera alone · none → the same list", () => {
    const ms: ([number, number] | null)[] = [[1, 2], [3, -4], [-5, 6], [7, 8]], per = [MIX.FP1, MIX.FP2, MIX.FP3, 0];
    const out = turnFramePer(ms, per);
    per.forEach((g, i) => expect(out[i]).toEqual(g ? turnMove(ms[i]!, rOf(g)) : ms[i]));
    expect(out[3]).toBe(ms[3]);
    expect(turnFramePer([[1, 2], null], [90, 90])).toEqual([turnMove([1, 2], 'r90'), null]);
    expect(turnFramePer(ms, [0, 0, 0, 0])).toBe(ms);
    expect(turnFramePer(ms, [])).toBe(ms);
  });

  it("'넷 모두 90°' = the old {cams: four, deg: 90} — the run · the value", () => {
    const d0 = four(), cams = ['FP1', 'FP2', 'FP3', 'FP4'];
    expect(turnRun(d0, { degs: allAt(cams, 90) })).toEqual(turnRun(d0, { cams, deg: 90 }));
    expect(degsOf({ cams, deg: 90 })).toEqual(allAt(cams, 90));
    expect(allAt(cams, 0)).toEqual({});
  });

  it('the FP chart and the animation give the same FP2 Y for one mixed value', () => {
    const d0 = four(), mixed = turnRun(d0, { degs: { ...MIX } });
    const frame = turnFramePer(['FP1', 'FP2', 'FP3', 'FP4'].map((c) => [at(d0, c, 'x').v![0]!, at(d0, c, 'y').v![0]!] as [number, number]), [MIX.FP1, MIX.FP2, MIX.FP3, 0]);
    expect(frame[1]![1]).toBe(at(mixed, 'FP2', 'y').v![0]); // (datum 0: the moves = the values)
  });

  it('the helpers: cameras in name order · a camera\'s angle · the angles in use · the key · the animation mark · one camera set', () => {
    const t = { degs: { FP3: 90, FP1: 180 } } as const;
    expect(turnedCams(t)).toEqual(['FP1', 'FP3']);
    expect(degOf(t, 'FP1')).toBe(180); expect(degOf(t, 'FP2')).toBe(0);
    expect(usedDegs({ degs: { ...MIX, FP4: 90 } })).toEqual([90, 180, 270]);
    expect(degsSig(t)).toBe('FP1:180,FP3:90'); expect(degsSig(null)).toBe('');
    expect(turnTag(t)).toBe('FP1:r180,FP3:r90');
    expect(turnTag({ degs: { FP3: 90, FP1: 90 } })).toBe('FP1,FP3:r90'); // (one angle: the U-202 mark as it was)
    expect(turnTag({ degs: {} })).toBe('');
    expect(withDeg(t, 'FP2', 270)).toEqual({ FP1: 180, FP2: 270, FP3: 90 });
    expect(withDeg(t, 'FP1', 0)).toEqual({ FP3: 90 });
    expect(t.degs).toEqual({ FP3: 90, FP1: 180 }); // (the input kept)
    expect(degsOf({ degs: { FP1: 45, FP2: 0, FP3: 90 } })).toEqual({ FP3: 90 }); // (no other angle · 0 not written)
    expect(degsOf({ FP1: 180, FP2: 0 })).toEqual({ FP1: 180 }); expect(turnedCams({ FP3: 90, FP1: 180 })).toEqual(['FP1', 'FP3']); // (the angles themselves)
  });
});
