// A window's state from its resolve (S4-59): over what the kind takes — a kind that pages draws the current one (no
// word); a kind that refuses says so, whatever units the resolve carries.
import { describe, expect, it } from 'vitest';
import type { Resolved } from '../targets';
import { ref } from '../testkit/process';
import { stateOf } from './winState';

const over = (units: number) => ({ units: Array.from({ length: units }, (_, i) => ({ ref: ref('box', `b${i}`) })), state: { k: 'over', n: 5, max: 1 } }) as unknown as Resolved;

describe('empty (review S5-5 ⑧): nothing picked — the body speaks · picked but nothing here — the frame says "대상 없음"', () => {
  const empty = (picked: number) => ({ units: [], n: { picked, units: 0 }, state: { k: 'empty' } }) as unknown as Resolved;
  it('nothing picked: ok (the body\'s own word)', () => { expect(stateOf(empty(0), () => {})).toEqual({ k: 'ok' }); });
  it('picked but nothing of it here: said', () => { expect(stateOf(empty(3), () => {})).toMatchObject({ k: 'say', term: 'core.state.none', tone: 'info' }); });
});

describe('over what the kind takes (S4-59)', () => {
  it('a kind that pages: drawn (the current one) — no word', () => {
    expect(stateOf(over(1), () => {}, {}, true)).toEqual({ k: 'ok' });
  });
  it('a kind that pages, past its pageMax (F3 — the resolve refuses: no unit): said, never a blank body (G5 ④)', () => {
    expect(stateOf(over(0), () => {}, {}, true)).toMatchObject({ k: 'say', term: 'core.state.over', slots: { n: 5, max: 1 } });
  });
  it('a kind that refuses: said — also when the resolve carries units', () => {
    expect(stateOf(over(1), () => {}, {}, false)).toMatchObject({ k: 'say', term: 'core.state.over', slots: { n: 5, max: 1 } });
    expect(stateOf(over(0), () => {}, {}, false)).toMatchObject({ k: 'say', term: 'core.state.over' });
  });
});

describe('걸음 2-4: what the kind does not take — its offered command as a button under the words, while it can run', () => {
  const unfit = { units: [], n: { picked: 1, units: 0 }, state: { k: 'unfit', refs: [ref('shelf', 'A')] } } as unknown as Resolved;
  const offer = { term: 'test.offer', run: () => {} };
  it('the frame\'s words · the kind\'s own words: the button with both', () => {
    expect(stateOf(unfit, () => {}, {}, false, offer)).toMatchObject({ k: 'say', term: 'core.state.unfit', action: offer });
    expect(stateOf(unfit, () => {}, { unfit: 'test.unfit' }, true, offer)).toMatchObject({ k: 'say', term: 'test.unfit', action: offer });
  });
  it('the command cannot run now (no offer): the words alone', () => {
    expect(stateOf(unfit, () => {}, { unfit: 'test.unfit' }, true, null)).not.toHaveProperty('action');
    expect(stateOf(unfit, () => {})).not.toHaveProperty('action');
  });
  it('another state keeps its own button (over: the picked tab) — the offer is for unfit only', () => {
    expect((stateOf(over(0), () => {}, {}, false, offer) as { action?: { term: string } }).action?.term).toBe('core.detail.picked');
    expect(stateOf(over(0), () => {}, { over: 'test.over' }, false, offer)).not.toHaveProperty('action');
  });
});


const mixed = { state: { k: 'mixed', by: 'shelf', groups: ['a', 'b', 'c'] }, units: [], n: { picked: 3, units: 0 } } as unknown as Resolved;
describe('a mixed pick refused (검토 S7-57b §1-5)', () => {
  it('its slots filled with the kind\'s word · [나란히 열기] under it when the command can run', () => {
    const run = () => {};
    const s = stateOf(mixed, () => {}, {}, false, null, { name: (k) => (k === 'shelf' ? '선반' : k), side: { term: 'core.state.sideOpen', run } });
    expect(s).toMatchObject({ k: 'say', term: 'core.state.mixed', slots: { kind: '선반', n: 3 }, action: { term: 'core.state.sideOpen', run } });
  });
  it('no side command (off): the words only', () => {
    expect(stateOf(mixed, () => {}, {}, false, null, { name: (k) => k, side: null })).not.toHaveProperty('action');
  });
});
