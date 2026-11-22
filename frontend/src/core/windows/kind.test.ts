// The fixed list of window kinds (ARCH_05 6.1): checked at once.
import { describe, expect, it } from 'vitest';
import { registerTerms } from '../terms';
import { KINDS } from '../testkit/process';
import { checkKinds, defineKinds, type WindowKind } from './kind';

registerTerms({ 'test.kind.a': 'A', 'test.kind.b': 'B', 'test.opt.x': 'X' }, 'test');
const k = (o: Partial<WindowKind>): WindowKind => ({
  id: 'a', term: 'test.kind.a', icon: 'img', takes: { unit: KINDS.find((x) => x.id === 'box')!.id, way: 'tiles', fit: 'none' }, options: [], Body: () => null, min: { w: 200, h: 120 }, ...o,
});

describe('defineKinds', () => {
  it('a good list: found by id', () => {
    const ks = defineKinds([k({}), k({ id: 'b', term: 'test.kind.b' })]);
    expect(ks.get('b')?.term).toBe('test.kind.b');
    expect(ks.get('none')).toBeUndefined();
  });
  it('every fault is named: twice the id · unknown term · no takes · no size · option twice · unknown option term', () => {
    const errs = checkKinds([
      k({}), k({}), k({ id: 'c', term: 'test.kind.none' }), k({ id: 'd', takes: undefined as never }), k({ id: 'e', min: { w: 0, h: 0 } }),
      k({ id: 'f', options: [{ key: 'x', term: 'test.opt.x', scope: 'window', initial: 1 }, { key: 'x', term: 'test.opt.none', scope: 'kind', initial: 2 }] }),
    ]);
    expect(errs).toEqual([
      'id a twice', 'c: term test.kind.none not registered', 'd: no takes', 'e: no min size', 'f: option x twice', 'f: option term test.opt.none not registered',
    ]);
    expect(() => defineKinds([k({}), k({})])).toThrow(/id a twice/);
  });
});
