// Review S4-49: a name cut in the middle keeps the end (where rows differ).
import { describe, expect, it } from 'vitest';
import { ref } from '../testkit/process';
import { midCut } from './midCut';

describe('midCut (S4-49)', () => {
  it('keeps the end — five names that differ at their end stay apart', () => {
    const names = ['R00101000', 'R00101001', 'R00101002', 'R00101003', 'R00101004'].map((x) => ref('box', x).id);
    const cut = names.map((x) => midCut(x, 6));
    expect(cut[4]).toBe('R…01004');
    expect(new Set(cut).size).toBe(5);
  });
  it('n characters kept around the "…" (more of the end) · the whole when it fits', () => {
    expect(midCut('abcdefghij', 7)).toBe('a…efghij');
    expect(midCut('abcdefghij', 3)).toBe('a…ij');
    expect(midCut('abc', 5)).toBe('abc');
  });
});
