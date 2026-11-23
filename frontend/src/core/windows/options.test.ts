// A window's options by scope (stage 4 steps 0 ~ 3 — review S4-11 §4): with two windows of one kind, a window's option
// is that one's only · a kind's is both · a group's is the windows of that group only · an app's is every window; the
// reading order window → group → kind → first value; a target change lets go the `reset` ones.
import { describe, expect, it } from 'vitest';
import { makeClock } from '../platform';
import { registerTerms } from '../terms';
import { ref } from '../testkit/process';
import { Units } from '../testkit/Units';
import { openWindow } from '../ws/board';
import { openWs } from '../ws/model';
import { view } from '../ws/view';
import { defineKinds, type WindowKind } from './kind';
import { optionsOf, resetOnTarget, setOption } from './options';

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
  const open = (win: string, group: string) => ws.apply(openWindow(view(ws.model), { host: 'h1', kind: 'tiles', group, win, newBoard: `b-${win}` }).changes);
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
