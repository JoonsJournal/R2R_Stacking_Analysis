// Step 9 (ARCH_05 6.9 ⑥ — "옵션은 저절로 명령이 됨"): a pick option gives a command per value (pressed when it is the
// value; it sets it), a flag one toggle; they sit where the option's place says (the kind's ribbon tab · the quick
// menu); off unless a window of that kind is in use.
import { describe, expect, it } from 'vitest';
import { registerTerms } from '../terms';
import { Units } from '../testkit/Units';
import type { CmdCtx } from '../commands/types';
import { defineKinds, type WindowKind } from './kind';
import { kindTab, optionCommands } from './optionCommands';

registerTerms({ 'test.oc.k': '종류', 'test.oc.look': '보기', 'test.oc.a': '가', 'test.oc.b': '나', 'test.oc.line': '선', 'test.oc.n': '수' }, 'test');
const K = defineKinds([{ id: 'tiles', term: 'test.oc.k', icon: 'l22', takes: { unit: 'box', way: 'tiles', fit: 'down' }, Body: Units, min: { w: 100, h: 100 },
  options: [
    { key: 'look', term: 'test.oc.look', scope: 'window', type: 'pick', values: [{ id: 'a', term: 'test.oc.a' }, { id: 'b', term: 'test.oc.b' }], initial: 'a', place: { ribbon: true } },
    { key: 'line', term: 'test.oc.line', scope: 'kind', type: 'flag', initial: true, place: { menu: true } },
    { key: 'n', term: 'test.oc.n', scope: 'kind', type: 'number', initial: 3 },
  ] }]).get('tiles') as WindowKind;

describe('a kind\'s options as commands (step 9)', () => {
  const cmds = optionCommands(K);
  const opt: Record<string, unknown> = { look: 'a', line: true };
  const ctx = (kind = 'tiles'): CmdCtx => ({ win: 'w1', members: [], kind, opt: (k) => opt[k], setOpt: (k, v) => { opt[k] = v; } });
  it('a pick → one per value · a flag → a toggle · a number → none', () => {
    expect(cmds.map((c) => c.id)).toEqual(['opt.tiles.look.a', 'opt.tiles.look.b', 'opt.tiles.line']);
  });
  it('pressed when it is the value · run sets it · a toggle turns it', () => {
    const [a, b, line] = cmds;
    expect([a.on!(ctx()), b.on!(ctx())]).toEqual([true, false]);
    b.run(ctx()); expect(opt.look).toBe('b');
    line.run(ctx()); expect(opt.line).toBe(false);
  });
  it('where its place says — the kind\'s ribbon tab (its group = the option) · the quick menu', () => {
    expect(cmds[0].place?.ribbon).toEqual({ tab: kindTab('tiles'), group: 'test.oc.look' });
    expect(cmds[2].place?.menu).toBe('other');
  });
  it('off unless a window of that kind is in use', () => {
    expect(cmds[0].when!(ctx())).toBeNull();
    expect(cmds[0].when!(ctx('other'))).toBe('core.cmd.noKindWindow');
  });
});
