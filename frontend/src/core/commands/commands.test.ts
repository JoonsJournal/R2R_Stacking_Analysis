// The command list (ARCH_05 6.4 · 6.6 — review S4-5): one id once · one key for one command · ⌘ is Ctrl · the ribbon
// from `place` · a button runs the command found when pressed · `later` keeps the place and says why.
import { describe, expect, it } from 'vitest';
import { registerTerms } from '../terms';
import { ref } from '../testkit/process';
import { defineCommands, keyLabel, keyName, normKey, ribbonOf, withRuns, type CmdCtx, type Command } from '.';

registerTerms({ 'test.later': '이 판에는 아직', 'test.needTwo': '{n}개 더' }, 'test');
const ctx: CmdCtx = { win: null, members: [ref('box', 'A1')] };
const cmd = (id: string, more: Partial<Command> = {}): Command => ({ id, term: `t.${id}`, scope: 'app', run: () => {}, ...more });
const TABS = [{ id: 'home', term: 't.home' }, { id: 'view', term: 't.view' }];

describe('the command list', () => {
  it('an id is registered once', () => {
    expect(() => defineCommands([cmd('a'), cmd('a')])).toThrow(/twice/);
  });
  it('a key belongs to one command — however it is written (Meta = Ctrl)', () => {
    expect(() => defineCommands([cmd('a', { place: { key: 'Ctrl+.' } }), cmd('b', { place: { key: 'meta + .' } })])).toThrow(/key/);
    const c = defineCommands([cmd('a', { place: { key: 'Ctrl+.' } }), cmd('b', { place: { key: 'F2' } })]);
    expect(c.forKey('Ctrl+.')?.id).toBe('a');
    expect(c.forKey('F2')?.id).toBe('b');
  });
  it('a key event is named the list\'s way: ⌘ is Ctrl, letters upper, Shift kept for named keys only', () => {
    const e = (key: string, m: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) =>
      keyName({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...m });
    expect(e('.', { metaKey: true })).toBe('Ctrl+.');
    expect(e('.', { ctrlKey: true })).toBe('Ctrl+.');
    expect(e('a', { ctrlKey: true })).toBe('Ctrl+A');
    expect(e('F10', { shiftKey: true })).toBe('Shift+F10');
    expect(normKey('shift+ctrl+f')).toBe('Ctrl+Shift+F');
    expect(keyLabel('Ctrl+.')).toBe('Ctrl + .');
    // 5단계 차례 7 걸음 3: the space key is named (a blank was trimmed to nothing — no command could have it)
    expect([e(' '), e(' ', { shiftKey: true })]).toEqual(['Space', 'Shift+Space']);
    expect(defineCommands([cmd('play', { place: { key: 'Space' } })]).forKey(e(' '))?.id).toBe('play');
    expect([e('ArrowLeft', { metaKey: true }), e('Home')]).toEqual(['Ctrl+ArrowLeft', 'Home']);
  });
  it('S4-13: Shift stays on letters and digits (Ctrl+Shift+K is not Ctrl+K) · a symbol typed with Shift drops it', () => {
    const e = (key: string, code: string, m: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) =>
      keyName({ key, code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...m });
    expect(e('K', 'KeyK', { ctrlKey: true, shiftKey: true })).toBe('Ctrl+Shift+K');
    expect(e('k', 'KeyK', { ctrlKey: true })).toBe('Ctrl+K');
    expect(e('Z', 'KeyZ', { metaKey: true, shiftKey: true })).toBe('Ctrl+Shift+Z');
    expect(e('!', 'Digit1', { ctrlKey: true, shiftKey: true })).toBe('Ctrl+Shift+1'); // the digit's key, not the symbol it types
    expect(e('?', 'Slash', { shiftKey: true })).toBe('?');
    expect(e('+', 'Equal', { ctrlKey: true, shiftKey: true })).toBe('Ctrl++');
    expect(() => defineCommands([cmd('undo', { place: { key: 'Ctrl+Z' } }), cmd('redo', { place: { key: 'Ctrl+Shift+Z' } })])).not.toThrow();
    expect([normKey('Ctrl++'), normKey('ctrl + +'), normKey('+'), keyLabel('Ctrl++')]).toEqual(['Ctrl++', 'Ctrl++', '+', 'Ctrl + +']);
  });
  it('the ribbon comes from `place`: tabs in the frame\'s order, groups in the order first registered', () => {
    const c = defineCommands([
      cmd('open', { place: { ribbon: { tab: 'home', group: 'g.win', big: true } } }),
      cmd('layout', { place: { ribbon: { tab: 'home', group: 'g.board' } } }),
      cmd('theme', { place: { ribbon: { tab: 'view', group: 'g.view' } } }),
      cmd('open2', { place: { ribbon: { tab: 'home', group: 'g.win' } } }),
      cmd('nowhere'),
    ]);
    const tabs = ribbonOf(c, TABS, ctx, () => {});
    expect(tabs.map((x) => x.id)).toEqual(['home', 'view']);
    expect(tabs[0].groups.map((g) => [g.term, g.buttons.map((b) => b.id)])).toEqual([['g.win', ['open', 'open2']], ['g.board', ['layout']]]);
    expect(tabs[0].groups[0].buttons[0].big).toBe(true);
  });
  it('off: `later` (kept in place, U-46) before `when`; the reason is the button\'s; pressed from `on`', () => {
    const c = defineCommands([
      cmd('a', { later: 'test.later', when: () => 't.when', place: { ribbon: { tab: 'home', group: 'g' } } }),
      cmd('b', { when: (x) => (x.members.length > 1 ? null : { term: 'test.needTwo', slots: { n: 1 } }), place: { ribbon: { tab: 'home', group: 'g' } } }),
      cmd('c', { on: () => true, place: { ribbon: { tab: 'home', group: 'g', }, key: 'Ctrl+.' } }),
    ]);
    const [a, b, k] = ribbonOf(c, TABS, ctx, () => {})[0].groups[0].buttons;
    expect([a.offText, b.offText, k.offText, k.on, k.key]).toEqual(['이 판에는 아직', '1개 더', undefined, true, 'Ctrl + .']);
  });
  it('③-나: one command in more than one place · a tab\'s unit and "not yet" · the side mark in words', () => {
    const c = defineCommands([cmd('db', { badge: 'test.later', place: { ribbon: [{ tab: 'home', group: 'g.a', big: true }, { tab: 'view', group: 'g.b' }] } })]);
    const tabs = ribbonOf(c, [{ id: 'home', term: 't.home', unit: 'u-shelf' }, { id: 'view', term: 't.view', soon: 'test.later' }], ctx, () => {});
    expect(tabs.map((x) => x.groups.map((g) => [g.term, g.buttons.map((b) => [b.id, !!b.big, b.badge])]))).toEqual([[['g.a', [['db', true, '이 판에는 아직']]]], [['g.b', [['db', false, '이 판에는 아직']]]]]);
    expect([tabs[0].unit, tabs[1].soon]).toEqual(['u-shelf', '이 판에는 아직']);
  });
  it('a button runs the command found when it is pressed — not the one it was drawn with (lesson 7)', () => {
    const seen: string[] = [];
    let list = defineCommands([cmd('x', { run: () => seen.push('old'), place: { ribbon: { tab: 'home', group: 'g' } } })]);
    const tabs = ribbonOf(list, TABS, ctx, (id) => list.get(id)?.run(ctx));
    list = defineCommands([cmd('x', { run: () => seen.push('new'), place: { ribbon: { tab: 'home', group: 'g' } } })]);
    tabs[0].groups[0].buttons[0].run?.();
    expect(seen).toEqual(['new']);
  });
});

describe('a command that needs the drawing asks by its own id (S4-60 (ㄴ))', () => {
  it('no `run` + needs view: runs the window\'s handler of its id · its own `run` stays · no `run` otherwise: an error', () => {
    const asked: string[] = [];
    const c: CmdCtx = { ...ctx, view: (id) => { asked.push(id); return true; } };
    const [a, b] = withRuns([{ id: 'w.fit', term: 't.fit', scope: 'window', needs: 'view' }, { id: 'w.png', term: 't.png', scope: 'window', needs: 'view', run: (x) => { x.view?.('export.img'); } }]);
    a.run(c); b.run(c);
    expect(asked).toEqual(['w.fit', 'export.img']);
    expect(() => withRuns([{ id: 'w.x', term: 't.x', scope: 'window' }])).toThrow('command without run: w.x');
  });
});
