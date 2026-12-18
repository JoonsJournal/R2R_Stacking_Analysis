// A window's options by scope (stage 4 steps 0 ~ 3 — review S4-11 §4): with two windows of one kind, a window's option
// is that one's only · a kind's is both · a group's is the windows of that group only · an app's is every window; the
// reading order window → group → kind → first value; a target change lets go the `reset` ones.
import { describe, expect, it } from 'vitest';
import { makeClock } from '../platform';
import { registerTerms } from '../terms';
import { ref } from '../testkit/process';
import { Units } from '../testkit/Units';
import { openWindow } from '../ws/place';
import { K, openWs } from '../ws/model';
import { view } from '../ws/view';
import { defineKinds, type WindowKind } from './kind';
import { carryOptions, optionsOf, resetOnTarget, setOption } from './options';

registerTerms({ 'test.opt.k': '종류', 'test.opt.a': '가', 'test.opt.b': '나', 'test.opt.w': '창', 'test.opt.g': '묶음', 'test.opt.app': '앱', 'test.opt.r': '되돌림' }, 'test');
/** The app's settings (step 7: a first value as the settings say it — `firstFrom`). */
const settings: { line?: boolean } = {};
const kinds = defineKinds([{
  id: 'tiles', term: 'test.opt.k', icon: 'l22', takes: { unit: 'box', way: 'tiles', fit: 'down' }, Body: Units, min: { w: 100, h: 100 },
  options: [
    { key: 'look', term: 'test.opt.w', scope: 'window', type: 'pick', values: [{ id: 'a', term: 'test.opt.a' }, { id: 'b', term: 'test.opt.b' }], initial: 'a', calc: true },
    { key: 'line', term: 'test.opt.k', scope: 'kind', type: 'flag', initial: true, firstFrom: () => settings.line },
    { key: 'half', term: 'test.opt.g', scope: 'group', type: 'pick', values: [{ id: 'a', term: 'test.opt.a' }, { id: 'b', term: 'test.opt.b' }], initial: 'a' },
    { key: 'mark', term: 'test.opt.app', scope: 'app', type: 'flag', initial: false },
    { key: 'only', term: 'test.opt.r', scope: 'window', type: 'list', initial: null, onTarget: 'reset' },
  ],
}]);
const K0 = kinds.get('tiles') as WindowKind;

function world() {
  let t = 1;
  const ws = openWs('w1', null, new Map(), makeClock(() => t++));
  const open = (win: string, group: string) => ws.apply(openWindow(view(ws.model), { host: 'h1', kind: 'tiles', group, win }).changes);
  open('A', 'g1'); open('B', 'g1'); open('C', 'g2');
  const set = (win: string, key: string, v: unknown) => ws.apply(setOption(view(ws.model), K0, win, key, v));
  const opt = (win: string) => optionsOf(view(ws.model), K0, win);
  return { ws, set, opt };
}

describe('options by scope (ARCH_01 6.1 · ARCH_05 6.2)', () => {
  it('first values when nothing is set', () => {
    expect(world().opt('A')).toEqual({ look: 'a', line: true, half: 'a', mark: false, only: null });
  });
  it('a window\'s option: that window only', () => {
    const w = world();
    w.set('A', 'look', 'b');
    expect([w.opt('A').look, w.opt('B').look, w.opt('C').look]).toEqual(['b', 'a', 'a']);
  });
  it('a kind\'s option: both windows of the kind (and a new one has it)', () => {
    const w = world();
    w.set('A', 'line', false);
    expect([w.opt('A').line, w.opt('B').line, w.opt('C').line]).toEqual([false, false, false]);
  });
  it('a group\'s option: the windows of that group only', () => {
    const w = world();
    w.set('A', 'half', 'b');
    expect([w.opt('A').half, w.opt('B').half, w.opt('C').half]).toEqual(['b', 'b', 'a']);
  });
  it('an app\'s option: every window', () => {
    const w = world();
    w.set('C', 'mark', true);
    expect([w.opt('A').mark, w.opt('B').mark, w.opt('C').mark]).toEqual([true, true, true]);
  });
  it('another target lets go the `reset` ones (REQ-본-12), keeps the others', () => {
    const w = world();
    w.set('A', 'only', [ref('box', 'A1').id]);
    w.set('A', 'look', 'b');
    w.ws.apply(resetOnTarget(view(w.ws.model), K0, 'A'));
    expect([w.opt('A').only, w.opt('A').look]).toEqual([null, 'b']);
  });
  it('the registration is checked: a value term not registered · a first value not among the values', () => {
    expect(() => defineKinds([{ ...K0, id: 'x', options: [{ key: 'v', term: 'test.opt.w', scope: 'window', type: 'pick', values: [{ id: 'a', term: 'test.nope' }], initial: 'a' }] }])).toThrow(/test.nope/);
    expect(() => defineKinds([{ ...K0, id: 'y', options: [{ key: 'v', term: 'test.opt.w', scope: 'window', type: 'pick', values: [{ id: 'a', term: 'test.opt.a' }], initial: 'z' }] }])).toThrow(/first value/);
  });

  it('step 7: a first value as the app\'s settings say it (firstFrom) — until known, `initial`; a value set wins over both', () => {
    const w = world();
    expect(w.opt('A').line).toBe(true); // (settings not known: the registered first value)
    settings.line = false;
    expect([w.opt('A').line, w.opt('B').line]).toEqual([false, false]); // (the settings say off — every window of the kind)
    w.set('A', 'line', true);
    expect(w.opt('A').line).toBe(true); // (set by the person: kept over the settings)
    delete settings.line;
  });
});

describe('a new window takes the carried options from the window it is opened from (U-27 · 차례 5 걸음 6)', () => {
  const two = defineKinds([
    { id: 'src', term: 'test.opt.k', icon: 'l22', takes: { unit: 'box', way: 'tiles', fit: 'down' }, Body: Units, min: { w: 100, h: 100 },
      options: [
        { key: 'look', term: 'test.opt.w', scope: 'window', type: 'pick', values: [{ id: 'a', term: 'test.opt.a' }, { id: 'b', term: 'test.opt.b' }, { id: 'c', term: 'test.opt.b' }], initial: 'a' },
        { key: 'half', term: 'test.opt.g', scope: 'group', type: 'pick', values: [{ id: 'a', term: 'test.opt.a' }, { id: 'b', term: 'test.opt.b' }], initial: 'a' },
      ] },
    { id: 'dst', term: 'test.opt.k', icon: 'l22', takes: { unit: 'box', way: 'tiles', fit: 'down' }, Body: Units, min: { w: 100, h: 100 }, carry: ['look', 'half', 'none'],
      options: [
        { key: 'look', term: 'test.opt.w', scope: 'window', type: 'pick', values: [{ id: 'a', term: 'test.opt.a' }, { id: 'b', term: 'test.opt.b' }], initial: 'a' },
        { key: 'half', term: 'test.opt.g', scope: 'group', type: 'pick', values: [{ id: 'a', term: 'test.opt.a' }, { id: 'b', term: 'test.opt.b' }], initial: 'a' },
      ] },
    { id: 'plain', term: 'test.opt.k', icon: 'l22', takes: { unit: 'box', way: 'tiles', fit: 'down' }, Body: Units, min: { w: 100, h: 100 },
      options: [{ key: 'look', term: 'test.opt.w', scope: 'window', type: 'pick', values: [{ id: 'a', term: 'test.opt.a' }, { id: 'b', term: 'test.opt.b' }], initial: 'a' }] },
  ]);
  const S = two.get('src') as WindowKind, D = two.get('dst') as WindowKind, P = two.get('plain') as WindowKind;
  function opened(look: string) {
    let t = 1;
    const ws = openWs('w1', null, new Map(), makeClock(() => t++));
    ws.apply(openWindow(view(ws.model), { host: 'h1', kind: 'src', group: 'g1', win: 'A' }).changes);
    ws.apply(setOption(view(ws.model), S, 'A', 'look', look));
    ws.apply(setOption(view(ws.model), S, 'A', 'half', 'b'));
    const open = (k: WindowKind, win: string) => {
      const w = view(ws.model);
      ws.apply([...openWindow(w, { host: 'h1', kind: k.id, group: 'g2', win }).changes, ...carryOptions(w, k, win, { win: 'A', kind: S })]);
      return optionsOf(view(ws.model), k, win);
    };
    return open;
  }
  it('the same key, a window option of the new kind, a value it allows: carried', () => {
    expect(opened('b')(D, 'B').look).toBe('b');
  });
  it('a value the new kind does not allow: its own first value', () => {
    expect(opened('c')(D, 'B').look).toBe('a');
  });
  it('a group option is the group\'s (not carried) · a kind without `carry` takes nothing', () => {
    const open = opened('b');
    expect(open(D, 'B').half).toBe('a'); // (the new window is in another group)
    expect(open(P, 'C').look).toBe('a');
  });
  it('carryFrom: only from the kinds named — another kind with the same key carries nothing', () => {
    const only = { ...D, carryFrom: ['other'] } as WindowKind;
    expect(opened('b')(only, 'B').look).toBe('a');
    expect(opened('b')({ ...D, carryFrom: ['src'] } as WindowKind, 'C').look).toBe('b');
  });
  it('opened from nothing: nothing carried', () => {
    expect(carryOptions(view(openWs('w2', null, new Map(), makeClock(() => 1)).model), D, 'X', null)).toEqual([]);
  });
});

describe('F2 ③: a group option a window keeps to itself (link[key] === false)', () => {
  it('read and written as its own — the other windows of the group keep the group\'s', () => {
    const ws = openWs('w1', null, new Map(), makeClock(() => 1));
    const k = kinds.get('tiles')!;
    const a = openWindow(view(ws.model), { host: 'h', kind: 'tiles', group: 'g1', win: 'a' });
    ws.apply(a.changes);
    ws.apply(openWindow(view(ws.model), { host: 'h', kind: 'tiles', group: 'g1', win: 'b' }).changes);
    ws.apply([{ key: K.win('a'), value: { ...view(ws.model).windows.a, link: { half: false } } }]);
    ws.apply(setOption(view(ws.model), k, 'a', 'half', 'b'));
    expect([optionsOf(view(ws.model), k, 'a').half, optionsOf(view(ws.model), k, 'b').half]).toEqual(['b', 'a']);
    ws.apply(setOption(view(ws.model), k, 'b', 'half', 'b'));
    ws.apply(setOption(view(ws.model), k, 'a', 'half', 'a'));
    expect([optionsOf(view(ws.model), k, 'a').half, optionsOf(view(ws.model), k, 'b').half]).toEqual(['a', 'b']);
  });
});
