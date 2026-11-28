import { describe, expect, it } from 'vitest';
import { dummyNote } from './dummyNote';

describe('the 3D head for a bar with dummy layers (6단계 ⑨)', () => {
  it('n dummies → the note with the machine numbers from n + 1 · none → no note', () => {
    expect(dummyNote(3)).toEqual({ n: 3, from: 4 });
    expect(dummyNote(0)).toBeNull();
    expect(dummyNote(undefined)).toBeNull();
  });
});
