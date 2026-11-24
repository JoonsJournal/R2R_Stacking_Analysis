// A window's state from its resolve (S4-59): over what the kind takes — a kind that pages draws the current one (no
// word); a kind that refuses says so, whatever units the resolve carries.
import { describe, expect, it } from 'vitest';
import type { Resolved } from '../targets';
import { ref } from '../testkit/process';
import { stateOf } from './winState';

const over = (units: number) => ({ units: Array.from({ length: units }, (_, i) => ({ ref: ref('box', `b${i}`) })), state: { k: 'over', n: 5, max: 1 } }) as unknown as Resolved;

describe('over what the kind takes (S4-59)', () => {
  it('a kind that pages: drawn (the current one) — no word', () => {
    expect(stateOf(over(1), () => {}, {}, true)).toEqual({ k: 'ok' });
  });
  it('a kind that refuses: said — also when the resolve carries units', () => {
    expect(stateOf(over(1), () => {}, {}, false)).toMatchObject({ k: 'say', term: 'core.state.over', slots: { n: 5, max: 1 } });
    expect(stateOf(over(0), () => {}, {}, false)).toMatchObject({ k: 'say', term: 'core.state.over' });
  });
});
