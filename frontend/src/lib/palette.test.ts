import { describe, expect, it } from 'vitest';
import { AXIS, COMPARE_COLORS, CORNER_COLORS, NONE_COLOR, ROT, SHAPE_COLORS, WARNING_RED } from './palette';
import { GRADE_COLORS } from './grade';

describe('one palette (#13)', () => {
  it('corners and θ are none of the axis colours; compare lines are not the warning red; shapes all differ', () => {
    for (const c of [...CORNER_COLORS, ROT.color]) expect([AXIS.md, AXIS.cd]).not.toContain(c);
    expect(COMPARE_COLORS).not.toContain(WARNING_RED);
    const shapes = Object.values(SHAPE_COLORS);
    expect(new Set(shapes).size).toBe(shapes.length);
    expect(GRADE_COLORS.none).toBe(NONE_COLOR);
  });
});
