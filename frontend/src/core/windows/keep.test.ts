// Step 12 (ARCH_05 6.1 `keep` · UI_05 Q5): a window's kept view value carries what it was for — a window looking at
// another target does not use it; a kind that ties nothing reads the value as it is.
import { describe, expect, it } from 'vitest';
import type { Resolved } from '../targets';
import { ref } from '../testkit/process';
import type { WindowKind } from './kind';
import { forOf } from './options';

const r = (id: string) => ({ units: [{ ref: ref('box', id) }] }) as unknown as Resolved; // (the invented process's target)
const tied = { keep: (x: Resolved) => x.units.map((u) => u.ref.id).join(',') } as unknown as WindowKind;
const free = {} as WindowKind;

describe('keep — what a view value is for (step 12)', () => {
  it('the value kept for this target is used · for another it is not · a value with no target is not', () => {
    expect(forOf(tied, r('a'), { v: [1, 2], for: 'a' })).toEqual([1, 2]);
    expect(forOf(tied, r('b'), { v: [1, 2], for: 'a' })).toBeUndefined();
    expect(forOf(tied, r('a'), [1, 2])).toBeUndefined();
  });
  it('a kind that ties nothing reads the value as it is', () => {
    expect(forOf(free, r('a'), [1, 2])).toEqual([1, 2]);
  });
});
