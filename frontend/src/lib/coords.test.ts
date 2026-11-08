import { describe, expect, it } from 'vitest';
import type { CamSeries } from '../api';
import { camRows, centreActual, cornerDatums, parseCoord, strongCols } from './coords';

// two layers (1 odd, 2 even), four corner cameras + one middle one; d = actual − Datum of the parity
const P = (channel: string, corner: CamSeries['points'][number]['corner'], x: number[], y: number[], dOdd: [number, number], dEven: [number, number]) => ({
  channel, corner, design_xy: [0, 0] as [number, number], x, y,
  dx: x.map((v, i) => v - (i === 0 ? dOdd[0] : dEven[0])), dy: y.map((v, i) => v - (i === 0 ? dOdd[1] : dEven[1])),
  datum_odd: dOdd, datum_even: dEven, l_pct: [95, null], w_pct: [90, 88],
});
const cams: CamSeries = {
  n: 20, variant: 'Y', restored_ab_stack: true,
  points: [
    P('FP1', 'TL', [310, 312], [-1460, 5], [309, -1462], [311, 4]),
    P('FP3', 'TR', [-20, -21], [-1500, -30], [-19, -1501], [-22, -31]),
    P('FP4', 'BR', [0, 1], [-1467, 0], [0, -1467], [1, 0]),
    P('FP2', 'BL', [10, 11], [-1440, 20], [10, -1440], [11, 20]),
    P('FP5', 'mid', [100, 100], [-1467, 0], [100, -1467], [100, 0]),
  ],
};

describe('coordinate modes', () => {
  it('parses the URL value and emphasises the columns of each mode', () => {
    expect(['rel', 'abs', 'both', 'raw'].map(parseCoord)).toEqual(['rel', 'abs', 'both', null]);
    expect(strongCols('rel')).toEqual({ actual: false, datum: false, d: true });
    expect(strongCols('abs')).toEqual({ actual: true, datum: false, d: false });
    expect(strongCols('both')).toEqual({ actual: true, datum: true, d: true });
  });
  it('the camera table: actual, the Datum of the layer parity, d = actual − Datum, our L / W', () => {
    const odd = camRows(cams, 0, 1);
    expect(odd[0]).toEqual({ channel: 'FP1', corner: 'TL', actual: [310, -1460], datum: [309, -1462], d: [1, 2], lCalc: 95, wCalc: 90, off: false });
    const even = camRows(cams, 1, 2);
    expect(even[0].datum).toEqual([311, 4]);
    expect(even[0].d).toEqual([1, 1]);
    expect(even[0].lCalc).toBeNull();
    expect(even.map((r) => r.channel)).toEqual(['FP1', 'FP3', 'FP4', 'FP2', 'FP5']); // 5 cameras, the middle one too
  });
  it('the actual trajectory = centre of the used cameras; the 3D corners take each corner Datum', () => {
    const c = centreActual(cams, 2);
    expect(c.x[0]).toBeCloseTo((310 - 20 + 0 + 10 + 100) / 5);
    expect(c.y[1]).toBeCloseTo((5 - 30 + 0 + 20 + 0) / 5);
    const withOff = { ...cams, points: [...cams.points, { ...cams.points[0], channel: 'FP6', off: true, x: [9000, 9000], y: [9000, 9000] }] };
    expect(centreActual(withOff, 2).x[0]).toBeCloseTo(c.x[0]); // an OFF camera's junk is left out
    const o = cornerDatums(cams)!;
    expect(o.odd).toEqual([[309, -1462], [-19, -1501], [0, -1467], [10, -1440]]);
    expect(o.even[1]).toEqual([-22, -31]);
    expect(cornerDatums({ ...cams, points: cams.points.slice(1) })).toBeNull(); // TL camera missing
  });
});
