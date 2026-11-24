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

describe('the window\'s tool row from the commands (step 11)', async () => {
  const { toolsOf } = await import('../commands/registry');
  const { toolsOneOf } = await import('./optionCommands');
  registerTerms({ 'test.oc.v': '값', 'test.oc.v1': '하나', 'test.oc.v2': '둘', 'test.oc.p': '고름', 'test.oc.pa': '모두', 'test.oc.pas': '모' }, 'test');
  const K2 = defineKinds([{ id: 'tl', term: 'test.oc.k', icon: 'l22', takes: { unit: 'box', way: 'tiles', fit: 'down' }, Body: Units, min: { w: 100, h: 100 },
    options: [
      { key: 'p', term: 'test.oc.p', scope: 'group', type: 'pick', values: [{ id: 'a', term: 'test.oc.pa', short: 'test.oc.pas' }], initial: 'a', place: { tools: 20 } },
      { key: 'v', term: 'test.oc.v', scope: 'window', type: 'pick', values: [{ id: 'x', term: 'test.oc.v1' }, { id: 'y', term: 'test.oc.v2' }], initial: 'x', place: { tools: 10 }, toolsOne: true },
    ] }]).get('tl') as WindowKind;
  const opt: Record<string, unknown> = { v: 'x', p: 'a' };
  const c = (kind = 'tl'): CmdCtx => ({ win: 'w', members: [], kind, opt: (k) => opt[k], setOpt: (k, v) => { opt[k] = v; } });
  const later = { id: 'k.later', term: 'test.oc.n', scope: 'window' as const, later: 'test.oc.n', place: { tools: 30 }, run: () => {} };
  it('in their order · a toolsOne pick is one button — the value in use, its values under it (S4-51) · the short word', () => {
    const row = toolsOf([...optionCommands(K2), later], c(), (x) => x.run(c()), toolsOneOf(K2));
    expect(row.map((b) => b.id)).toEqual(['opt.tl.v', 'opt.tl.p.a', 'k.later']);
    expect([row[0].label, row[0].list?.map((x) => `${x.label}${x.on ? '*' : ''}`), row[1].label, row[1].on]).toEqual(['하나', ['하나*', '둘'], '모', true]);
    row[0].list![1].run!(); expect(opt.v).toBe('y');
  });
  it('off with its reason — pressing it does nothing', () => {
    const row = toolsOf([...optionCommands(K2), later], c('other'), (x) => x.run(c()), toolsOneOf(K2));
    expect(row[0].offText).toBeTruthy();
    const v = opt.v; row[0].list![0].run!(); expect(opt.v).toBe(v);
  });
});

describe('a pick\'s values under its name in the quick menu (review S4-52)', async () => {
  const { menuGroups } = await import('../app/commands');
  const { defineCommands } = await import('../commands');
  registerTerms({ 'test.oc.m': '고름표', 'test.oc.m1': '첫째', 'test.oc.m2': '둘째', 'test.oc.f': '켬끔' }, 'test');
  const K3 = defineKinds([{ id: 'mn', term: 'test.oc.k', icon: 'l22', takes: { unit: 'box', way: 'tiles', fit: 'down' }, Body: Units, min: { w: 100, h: 100 },
    options: [
      { key: 'm', term: 'test.oc.m', scope: 'kind', type: 'pick', values: [{ id: 'a', term: 'test.oc.m1' }, { id: 'b', term: 'test.oc.m2' }], initial: 'a', place: { menu: true } },
      { key: 'f', term: 'test.oc.f', scope: 'kind', type: 'flag', initial: true, place: { menu: true } },
    ] }]).get('mn') as WindowKind;
  it('one line named for the thing, its values beside it (the one in use marked) · a flag stays one line', () => {
    const cmds = defineCommands(optionCommands(K3));
    const opt: Record<string, unknown> = { m: 'b', f: true };
    const other = menuGroups(cmds, { win: 'w', members: [], kind: 'mn', opt: (k) => opt[k] }, { root: 'r', kind: 'box', id: 'x' }, () => {})[3];
    expect(other.map((l) => [l.text, l.sub?.map((v) => `${v.text}${v.on ? '*' : ''}`)])).toEqual([['고름표', ['첫째', '둘째*']], ['켬끔', undefined]]);
  });
});
