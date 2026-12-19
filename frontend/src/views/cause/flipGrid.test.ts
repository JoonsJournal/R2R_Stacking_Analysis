import { describe, expect, it } from 'vitest';
import { flipCells } from './flipGrid';

describe('flipCells (rc10 N6)', () => {
  it('per roll per channel the X · Y marks — the answer’s names only', () => {
    const g = flipCells([{ roll: 'R1', flipped: ['FP3 X', 'FP3 Y'] }, { roll: 'R2', flipped: [] }, { roll: 'R3', flipped: ['FP4 Y', 'FP6 X'] }], ['FP1', 'FP2', 'FP3', 'FP4']);
    expect(g[0].cells).toEqual([[false, false], [false, false], [true, true], [false, false]]);
    expect(g[1].cells.flat().some(Boolean)).toBe(false);
    expect(g[2].cells[3]).toEqual([false, true]);
    expect(g[2].other).toEqual(['FP6 X']);
  });
});
