import { describe, expect, it } from 'vitest';
import { rollCode, rollLabel } from './format';

describe('roll names on screen', () => {
  it('the code only; with the start when the same code is another roll in view', () => {
    const ids = ['R01205845@20261105T0800', 'R01205845@20261106T1530', 'R07@20261105T0800'];
    expect(rollCode(ids[0])).toBe('R01205845');
    expect(rollLabel(ids[2], ids)).toBe('R07');
    expect(rollLabel(ids[1], ids)).toBe('R01205845 · 11/06 15:30');
    expect(rollLabel('R1', ['R1', 'R1'])).toBe('R1'); // file rolls have no start in the id
    expect(rollLabel(ids[0])).toBe('R01205845');
  });
});
