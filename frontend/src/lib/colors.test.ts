import { describe, expect, it } from 'vitest';
import { qualityColors } from './colors';
import { GRADE_COLORS } from './grade';

const hx = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
// three layers: DB GRADE B · DB GRADE empty → ours (stored A–D: MARGIN −2 % → D) · neither → grey
const detail = {
  layers: { layer_idx: [1, 2, 3], grade: ['2', '', ''] },
  margin: {
    l_db: [[95, 96], [null, null], [null, null]], w_db: [[93, 99], [null, null], [null, null]],
    margin_calc: [93, -2, null], grade_calc: [3, 4, null], A: [97, 97, 97], B: [94, 94, 94], C: [90, 90, 90],
  },
  cams: { points: [{ l_pct: [95, 91, null], w_pct: [93, 92, null] }] },
} as never;

describe('3D colour by GRADE / min 마진율', () => {
  it('GRADE: the DB value (source db), else ours (A–D), else grey', () => {
    const s = qualityColors(detail, 'grade');
    expect(s.quality!.grades).toEqual(['B', 'D', null]);
    expect(s.quality!.src).toEqual(['db', 'calc', null]);
    expect(s.quality!.rgb[0]).toEqual(hx(GRADE_COLORS.B));
    expect(s.quality!.rgb[2]).toEqual(hx(GRADE_COLORS.none));
  });
  it('min 마진율: the smallest DB L / W rate, else ours from d, else grey; the bar limits for the bands', () => {
    const s = qualityColors(detail, 'margin');
    expect(Array.from(s.values).slice(0, 2)).toEqual([93, 91]);
    expect(Number.isNaN(s.values[2])).toBe(true);
    expect(s.quality!.src).toEqual(['db', 'calc', null]);
    expect(s.quality!.limits).toEqual([97, 94, 90]);
  });
  it('a file bar (no margin): every layer grey', () => {
    const s = qualityColors({ layers: { layer_idx: [1], grade: ['A'] }, margin: null, cams: null } as never, 'grade');
    expect(s.quality!.grades).toEqual([null]);
  });
});
