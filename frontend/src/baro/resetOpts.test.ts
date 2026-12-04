// U-176 ⑤ (rc8's 처음 상태로): only the window's shown options go back — a hidden one (the cause window's kept family) and the
// kind's · group's stay · the count said · no window: off.
import { describe, expect, it } from 'vitest';
import type { OptionDef } from '../core/windows/kind';
import './terms';
import { resetOptsCommand } from './resetOpts';

const defs: OptionDef[] = [
  { key: 'a', term: 'x', scope: 'window', initial: 'one', place: { menu: true } } as OptionDef,
  { key: 'b', term: 'x', scope: 'window', initial: 3, firstFrom: () => 5, place: { detail: true } } as OptionDef,
  { key: 'hidden', term: 'x', scope: 'window', initial: null } as OptionDef,
  { key: 'k', term: 'x', scope: 'kind', initial: true, place: { menu: true } } as OptionDef,
];

describe('옵션을 처음 값으로 (U-176 ⑤)', () => {
  it('the shown window options back · hidden and the kind\'s kept · said', () => {
    const v: Record<string, unknown> = { a: 'two', b: 9, hidden: 'settle', k: false }, said: string[] = [];
    const c = resetOptsCommand((k) => (k === 'w' ? defs : undefined));
    c.run({ win: 'x', members: [], kind: 'w', opt: (k) => v[k], setOpt: (k, x) => { v[k] = x; }, say: (s) => said.push(s) });
    expect(v).toEqual({ a: 'one', b: 5, hidden: 'settle', k: false });
    expect(said[0]).toMatch(/2/);
    expect(c.when?.({ win: null, members: [] })).toBeTruthy();
  });
});
