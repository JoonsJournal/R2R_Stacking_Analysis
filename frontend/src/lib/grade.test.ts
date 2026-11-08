import { describe, expect, it } from 'vitest';
import { barLimits, E_LEGEND, GRADE_COLORS, gradeColor, gradeFromDb, gradeMeaning, gradeOfPct, layerGrade, marginRgb } from './grade';

describe('grades', () => {
  it('our grade from a rate and the A / B / C lower limits: A–D, below C is D even when negative (D3)', () => {
    expect([97, 96.9, 94, 90, 89.9, 0, -0.1, -50].map((v) => gradeOfPct(v, 97, 94, 90))).toEqual(['A', 'B', 'B', 'C', 'D', 'D', 'D', 'D']);
    expect(gradeOfPct(null, 97, 94, 90)).toBeNull();
    expect(gradeOfPct(95, null, 94, 90)).toBeNull();
  });
  it('the DB GRADE 1–5 = A–E', () => {
    expect(['1', '2', 3, '4', '5', 'B', '', null, '7'].map(gradeFromDb)).toEqual(['A', 'B', 'C', 'D', 'E', 'B', null, null, null]);
  });
  it('E is the DB GRADE 5 only (경사 불량); the source is always shown', () => {
    expect(gradeMeaning('E', 'db')).toBe('E · DB: 경사 불량');
    expect(gradeMeaning('B', 'db')).toBe('B · DB');
    expect(gradeMeaning('D', 'calc')).toBe('D · 계산: C 하한 미만');
    expect(E_LEGEND).toBe('E · DB: 경사 불량');
    expect(gradeColor('E')).toBe(gradeColor('E')); // one colour
    expect(gradeColor(null)).toBe('#C8CDD3'); // the one 'no value' grey (lib/palette)
  });
  it('a layer: the DB GRADE first (source db), else ours (stored A–D, source calc); file bars none', () => {
    const margin = { margin_calc: [95, -3], grade_calc: [2, 4], A: [97, 97], B: [94, 94], C: [90, 90] } as never;
    const layers = (grade: string[] | null) => ({ grade }) as never;
    expect(layerGrade({ layers: layers(['5', '']), margin }, 0)).toEqual({ grade: 'E', source: 'db' });
    expect(layerGrade({ layers: layers(['5', '']), margin }, 1)).toEqual({ grade: 'D', source: 'calc' }); // MARGIN −3 %: D, not E
    expect(layerGrade({ layers: layers(null), margin }, 0)).toEqual({ grade: 'B', source: 'calc' });
    expect(layerGrade({ layers: layers(['1']), margin: null }, 0)).toEqual({ grade: null, source: null });
  });
});

describe('margin colours', () => {
  it('bands of the bar A / B / C: below 0 % = E, a limit has the better grade colour, ≥ A = A, grey without limits', () => {
    const hx = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    expect(marginRgb(-5, 97, 94, 90)).toEqual(hx(GRADE_COLORS.E));
    expect(marginRgb(0, 97, 94, 90)).toEqual(hx(GRADE_COLORS.D));
    expect(marginRgb(90, 97, 94, 90)).toEqual(hx(GRADE_COLORS.C));
    expect(marginRgb(94, 97, 94, 90)).toEqual(hx(GRADE_COLORS.B));
    expect(marginRgb(99, 97, 94, 90)).toEqual(hx(GRADE_COLORS.A));
    expect(marginRgb(95, null, 94, 90)).toEqual(hx(GRADE_COLORS.none));
    expect(barLimits({ A: [97, 97, null], B: [94, 95, 94], C: [90, 90, 90] })).toEqual([97, 94, 90]);
    expect(barLimits(null)).toBeNull();
  });
});
