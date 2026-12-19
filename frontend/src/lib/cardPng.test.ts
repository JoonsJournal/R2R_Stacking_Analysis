import { describe, expect, it } from 'vitest';
import { lineRuns } from './cardPng';

describe('cardPng lineRuns (rc10 M1 — a wrapped text drawn line by line)', () => {
  it('one line → one run', () => {
    expect(lineRuns([10, 10, NaN, 11, 10], 6)).toEqual([[0, 5]]);
  });
  it('two lines: the break where the top drops by more than the tolerance · the space at the wrap kept with the first line', () => {
    const tops = [10, 10, 10, NaN, 30, 30, 31];
    expect(lineRuns(tops, 6)).toEqual([[0, 4], [4, 7]]);
  });
  it('three lines · leading spaces join the first', () => {
    expect(lineRuns([NaN, 5, 5, 25, 25, 45], 6)).toEqual([[0, 3], [3, 5], [5, 6]]);
  });
  it('no characters → no runs · all spaces → one run (drawn as nothing)', () => {
    expect(lineRuns([], 6)).toEqual([]);
    expect(lineRuns([NaN, NaN], 6)).toEqual([[0, 2]]);
  });
});
