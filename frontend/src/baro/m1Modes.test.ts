import { describe, expect, it } from 'vitest';
import { modeRows } from './m1Modes';

describe('m1Modes (rc10 #2)', () => {
  it('one scale over both sides · changed only when they differ', () => {
    const { rows, top } = modeRows(['Tx', 'Ty', 'Sx'], { Tx: 1, Ty: -2, Sx: null }, { Tx: 1, Ty: 3, Sx: null });
    expect(top).toBe(3);
    expect(rows.map((r) => [r.k, r.changed])).toEqual([['Tx', false], ['Ty', true], ['Sx', false]]);
    expect(rows[1].after).toBe(3);
  });
});
