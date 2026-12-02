// rc5 #2 따르는 창 (rc5 #2 걸음 0 §2 · 검토 S7-67): the frame's '지금 묶음' — kept on the frame, read at a level filled
// upward by the tree, never down; stale once the set in use is another. The invented process only (L-4).
import { describe, expect, it } from 'vitest';
import { makeClock } from '../platform';
import { makeTree, ref } from '../testkit/process';
import { K, openWs } from '../ws/model';
import { view } from '../ws/view';
import { leadAt, leadFor, leadOf, putLead, within } from './lead';


describe('the frame\'s lead', () => {
  const tree = makeTree(undefined, { loaded: new Set(['A', 'B', 'C']) });
  it('kept on the frame (host) — one value, the later wins; let go by a gone', () => {
    let t = 1;
    const ws = openWs('w1', null, new Map(), makeClock(() => t++));
    ws.apply([putLead('h1', { ref: ref('item', 'A1-x'), win: 'w9' })]);
    expect(leadOf(view(ws.model), 'h1')).toMatchObject({ win: 'w9', ref: ref('item', 'A1-x') });
    expect(ws.model.has(K.hostLead('h1'))).toBe(true);
    ws.apply([putLead('h1', null)]);
    expect(leadOf(view(ws.model), 'h1')).toBeNull();
  });
  it('read at a level: the ref itself or one above it (filled upward) — never down', () => {
    const lead = { ref: ref('item', 'A1-x'), win: 'w9' };
    expect(leadAt(tree, lead, 'item')).toEqual(ref('item', 'A1-x'));
    expect(leadAt(tree, lead, 'box')).toEqual(ref('box', 'A1'));
    expect(leadAt(tree, lead, 'shelf')).toEqual(ref('shelf', 'A'));
    expect(leadAt(tree, { ...lead, ref: ref('shelf', 'B') }, 'box')).toBeNull(); // (above the level: the window stays as it is)
    expect(leadAt(tree, { ...lead, ref: ref('order', 'o1') }, 'box')).toBeNull(); // (another tree)
    expect(leadAt(tree, null, 'box')).toBeNull();
  });
  it('U-174: below the lead — the app\'s filler (none or null: as now); a ref given is marked rep', () => {
    const lead = { ref: ref('shelf', 'A'), win: 'w9' };
    expect(leadFor(tree, lead, 'box')).toBeNull();
    expect(leadFor(tree, lead, 'box', () => null)).toBeNull();
    expect(leadFor(tree, lead, 'box', (above, kind) => (above.id === 'A' && kind === 'box' ? ref('box', 'A2') : null))).toEqual({ ref: ref('box', 'A2'), rep: true });
    expect(leadFor(tree, { ...lead, ref: ref('item', 'A1-x') }, 'box', () => ref('box', 'C1'))).toEqual({ ref: ref('box', 'A1'), rep: false }); // (upward first — the filler only below)
  });
  it('within the pick: a member or below one', () => {
    const tree = makeTree(undefined, { loaded: new Set(['A', 'B', 'C']) });
    expect(within(tree, ref('item', 'A1-x'), [ref('shelf', 'A')])).toBe(true);
    expect(within(tree, ref('box', 'B1'), [ref('shelf', 'A'), ref('box', 'B1')])).toBe(true);
    expect(within(tree, ref('box', 'B2'), [ref('shelf', 'A')])).toBe(false);
  });
});
