// The one write path on the invented process (core/testkit — 지어낸 보기): act · pickAt · back · Esc.
import { describe, expect, it } from 'vitest';
import { makeTree, ref } from '../testkit/process';
import { act, escape, pickAt, stepFixed, type Ctx, type TargetsModel } from './act';
import type { TargetRef, TargetSet } from './types';

const tree = makeTree();
let n = 0;
const ctx = (at = 10): Ctx => ({ at, by: 'w1', newId: () => `n${++n}`, tree });
const mk = (members: TargetRef[], more: Partial<TargetSet> = {}): TargetsModel => ({
  sets: { s: { id: 's', origin: { how: 'explorer' }, members, cur: null, span: null, fence: {}, kept: false, at: 0, by: 'w0', ...more } },
  groups: { g: { target: 's', back: [] } },
});
const cur = (m: TargetsModel) => m.sets[m.groups.g.target];
const ids = (m: TargetsModel) => cur(m).members.map((x) => x.id);

describe('pickAt — the one click rule (ARCH_02 6.7)', () => {
  it("U-195: the explorer's plain click is always that one — below a member · inside 2+ (said · back) · Ctrl · Shift as before · a window's as before", () => {
    const E = { from: 'explorer' as const };
    const d = pickAt(mk([ref('shelf', 'A')]), 'g', ref('box', 'A2'), E, ctx());
    expect([ids(d.model), cur(d.model).cur?.id, d.said]).toEqual([['A2'], 'A2', undefined]); // (a level below: that one, the upper let go)
    const m3 = mk([ref('shelf', 'A'), ref('shelf', 'B'), ref('shelf', 'C')]);
    const one = pickAt(m3, 'g', ref('shelf', 'B'), E, ctx());
    expect([ids(one.model), cur(one.model).cur?.id, one.said]).toEqual([['B'], 'B', { k: 'replaced', n: 3 }]);
    expect(ids(act(one.model, 'g', { op: 'back' }, ctx(11)).model)).toEqual(['A', 'B', 'C']);
    const c = pickAt(m3, 'g', ref('box', 'A2'), { ...E, ctrl: true }, ctx());
    expect([ids(c.model), c.said?.k]).toEqual([['A', 'B', 'C'], 'already-in']); // (Ctrl: as before)
    const w = pickAt(mk([ref('shelf', 'A')]), 'g', ref('box', 'A2'), {}, ctx());
    expect([ids(w.model), cur(w.model).cur?.id]).toEqual([['A'], 'A2']); // (a window's click: inside → the current one)
  });
  it('click inside the set: only the current one moves', () => {
    const r = pickAt(mk([ref('shelf', 'A')]), 'g', ref('box', 'A2'), {}, ctx());
    expect([ids(r.model), cur(r.model).cur?.id, r.said]).toEqual([['A'], 'A2', undefined]);
  });
  it('click outside: replaces; covering 2+ members says one line and keeps one step back (Q15 (가))', () => {
    const m = mk([ref('shelf', 'A'), ref('shelf', 'B')]);
    const r = pickAt(m, 'g', ref('shelf', 'C'), {}, ctx());
    expect([ids(r.model), cur(r.model).cur?.id, r.said]).toEqual([['C'], 'C', { k: 'replaced', n: 2 }]);
    const b = act(r.model, 'g', { op: 'back' }, ctx(11));
    expect(ids(b.model)).toEqual(['A', 'B']);
    expect(act(b.model, 'g', { op: 'back' }, ctx(12)).said).toEqual({ k: 'no-back' });
  });
  it('걸음 3-1: the fence is set on the set · a pick undone keeps the fence in use (two acts not mixed)', () => {
    const f = act(mk([ref('shelf', 'A'), ref('shelf', 'B')]), 'g', { op: 'fence', fence: { only: { k: ['x'] } } }, ctx());
    expect(cur(f.model).fence).toEqual({ only: { k: ['x'] } });
    const r = pickAt(f.model, 'g', ref('shelf', 'C'), {}, ctx());
    const g = act(r.model, 'g', { op: 'fence', fence: { only: { k: ['y'] } } }, ctx());
    const b = act(g.model, 'g', { op: 'back' }, ctx());
    expect([ids(b.model), cur(b.model).fence]).toEqual([['A', 'B'], { only: { k: ['y'] } }]);
  });
  it('replacing a single member says nothing', () => {
    expect(pickAt(mk([ref('shelf', 'A')]), 'g', ref('shelf', 'C'), {}, ctx()).said).toBeUndefined();
  });
  it('Ctrl+click: adds or removes a member; on a node below a member only the current one moves, and it says so', () => {
    const m = mk([ref('shelf', 'A')]);
    const add = pickAt(m, 'g', ref('shelf', 'B'), { ctrl: true }, ctx());
    expect(ids(add.model)).toEqual(['A', 'B']);
    expect(ids(pickAt(add.model, 'g', ref('shelf', 'A'), { ctrl: true }, ctx()).model)).toEqual(['B']);
    const inner = pickAt(m, 'g', ref('box', 'A1'), { ctrl: true }, ctx());
    expect([ids(inner.model), cur(inner.model).cur?.id, inner.said]).toEqual([['A'], 'A1', { k: 'already-in', of: ref('shelf', 'A') }]);
  });
  it('Shift+click: the range in tree order from the current one', () => {
    const m = mk([ref('box', 'A1')], { cur: ref('box', 'A1') });
    expect(ids(pickAt(m, 'g', ref('box', 'B1'), { shift: true }, ctx()).model)).toEqual(['A1', 'A2', 'A3', 'B1']);
  });
  it('a kept set is never overwritten: picking moves the group to a new temporary copy', () => {
    const m = mk([ref('shelf', 'A'), ref('shelf', 'B')], { kept: true, name: 'mine' });
    const r = pickAt(m, 'g', ref('shelf', 'C'), {}, ctx());
    expect(ids({ ...r.model, groups: { g: { target: 's', back: [] } } })).toEqual(['A', 'B']); // the kept one is as it was
    expect([r.model.groups.g.target !== 's', ids(r.model), cur(r.model).kept, cur(r.model).origin.of]).toEqual([true, ['C'], false, 's']);
  });
});

describe('Shift and Ctrl + Shift from the explorer\'s anchor (UI_07 Q4 — review S4-1)', () => {
  it('Shift runs from the anchor the caller gives, not from the current one', () => {
    const m = mk([ref('box', 'A1')], { cur: ref('box', 'B2') });
    const r = pickAt(m, 'g', ref('box', 'A3'), { shift: true, anchor: ref('box', 'A1') }, ctx());
    expect(ids(r.model)).toEqual(['A1', 'A2', 'A3']);
    expect(cur(r.model).cur?.id).toBe('A3');
  });
  it('Ctrl + Shift adds the range to what is chosen', () => {
    const m = mk([ref('box', 'C1')]);
    const r = pickAt(m, 'g', ref('box', 'A2'), { ctrl: true, shift: true, anchor: ref('box', 'A1') }, ctx());
    expect(ids(r.model)).toEqual(['C1', 'A1', 'A2']);
  });
  it("the range stays on the anchor's level: a box clicked from a shelf anchor takes its shelf", () => {
    const m = mk([ref('shelf', 'A')]);
    const r = pickAt(m, 'g', ref('box', 'B1'), { shift: true, anchor: ref('shelf', 'A') }, ctx());
    expect(ids(r.model)).toEqual(['A', 'B']);
  });
  it('without an anchor Shift still starts from the current one (charts and tables)', () => {
    const m = mk([ref('box', 'A1')], { cur: ref('box', 'A1') });
    const r = pickAt(m, 'g', ref('box', 'A3'), { shift: true }, ctx());
    expect(ids(r.model)).toEqual(['A1', 'A2', 'A3']);
  });
});

describe('act — the rest of the write path', () => {
  it('stamps the act (at, by) for the bus and storage order', () => {
    const r = act(mk([ref('shelf', 'A')]), 'g', { op: 'cur', ref: ref('box', 'A1') }, ctx(42));
    expect([cur(r.model).at, cur(r.model).by]).toEqual([42, 'w1']);
  });
  it('step moves the current one among the units and stops at the ends, saying so', () => {
    const units = [ref('box', 'A1'), ref('box', 'A2')];
    const m = mk(units, { cur: ref('box', 'A1') });
    const r = act(m, 'g', { op: 'step', d: 1, units }, ctx());
    expect(cur(r.model).cur?.id).toBe('A2');
    expect(act(r.model, 'g', { op: 'step', d: 1, units }, ctx()).said).toEqual({ k: 'end', d: 1 });
  });
  it('◀ ▶ in a window fixed to one member changes only that window (ARCH_02 6.6 rule 4)', () => {
    const units = [ref('box', 'A1'), ref('box', 'A2')];
    expect(stepFixed('st1/box:A1', units, 1)).toEqual({ fixed: 'st1/box:A2' });
    expect(stepFixed('st1/box:A2', units, 1)).toEqual({ end: 1 });
  });
  it('make → a new set the group shows; show keeps one step back; a set a group looks at is not dropped', () => {
    const r = act(mk([ref('shelf', 'A')]), 'g', { op: 'make', origin: { how: 'result', ref: 'q1' }, members: [ref('box', 'A1'), ref('box', 'A1')] }, ctx());
    expect([ids(r.model), r.made]).toEqual([['A1'], r.model.groups.g.target]);
    expect(act(r.model, 'g', { op: 'drop', id: r.made! }, ctx()).model.sets[r.made!]).toBeDefined();
    expect(ids(act(r.model, 'g', { op: 'back' }, ctx()).model)).toEqual(['A']);
  });
  it('the fence belongs to the set', () => {
    const r = act(mk([ref('shelf', 'A')]), 'g', { op: 'fence', fence: { period: ['2026-01-01', '2026-01-02'] } }, ctx());
    expect(cur(r.model).fence).toEqual({ period: ['2026-01-01', '2026-01-02'] });
  });
});

describe('Esc for targets (REQ-본-6): span, then the current one — members are never emptied', () => {
  it('one step each, then nothing', () => {
    let m = mk([ref('shelf', 'A')], { cur: ref('box', 'A1'), span: { a: ref('box', 'A1'), b: ref('box', 'A2') } });
    const e1 = escape(m, 'g', ctx()); m = e1.model;
    const e2 = escape(m, 'g', ctx()); m = e2.model;
    const e3 = escape(m, 'g', ctx());
    expect([e1.done, e2.done, e3.done, ids(e3.model)]).toEqual(['span', 'cur', null, ['A']]);
  });
});
