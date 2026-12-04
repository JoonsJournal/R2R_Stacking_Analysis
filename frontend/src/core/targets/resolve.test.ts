// resolve on the invented process (core/testkit — 지어낸 보기): the table of states (review START_S3 K2).
import { describe, expect, it } from 'vitest';
import { makeTree, ref, S } from '../testkit/process';
import { resolve, splitBy, unitsOfKey } from './resolve';
import type { Binding, TargetRef, TargetSet, Takes } from './types';

const set = (members: TargetRef[], more: Partial<TargetSet> = {}): TargetSet => ({
  id: 's', origin: { how: 'explorer' }, members, cur: null, span: null, fence: {}, kept: false, at: 0, by: 'w', ...more,
});
const ALL: Binding = { set: 'follow', pick: 'all' };
const shelves: Takes = { unit: 'shelf', way: 'concat', fit: 'both', mark: ['box'], part: 'both', max: 3, over: 'refuse', order: 'tree' };
const refuseLess = (r: { pages?: { id: string }[] }) => r.pages?.map((x) => x.id);
const boxPage: Takes = { unit: 'box', way: 'page', fit: 'down', max: 2, over: 'page' };
const tree = makeTree();
const keys = (r: ReturnType<typeof resolve>) => r.units.map((u) => `${u.ref.id}${u.marks.length ? `[${u.marks.map((m) => m.id).join('+')}]` : ''}`);

describe('resolve — the table of states', () => {
  it('empty: nothing picked — the frame says it (no field for it)', () => {
    expect(resolve(set([]), shelves, ALL, tree).state).toEqual({ k: 'empty' });
  });
  it('S7-29 §3 takes.empty root: nothing picked → the data set in use, whole (down to its units) · without it: empty · a pick wins', () => {
    const whole: Takes = { ...shelves, empty: 'root' };
    expect(keys(resolve(set([]), whole, ALL, tree, { root: ref('store', 'st1') }))).toEqual(['A', 'B', 'C']);
    expect(resolve(set([]), shelves, ALL, tree, { root: ref('store', 'st1') }).state).toEqual({ k: 'empty' });
    expect(resolve(set([]), whole, ALL, tree).state).toEqual({ k: 'empty' }); // (no data set in use)
    expect(keys(resolve(set([ref('shelf', 'B')]), whole, ALL, tree, { root: ref('store', 'st1') }))).toEqual(['B']);
  });
  it('one unit as it is', () => {
    const r = resolve(set([ref('shelf', 'A')]), shelves, ALL, tree);
    expect([r.state.k, keys(r), r.part, r.n]).toEqual(['ok', ['A'], 'whole', { picked: 1, units: 1 }]);
  });
  it('up: a box becomes its shelf, the box stays a mark; marks are drawn unless the option says whole', () => {
    const s = set([ref('box', 'A2'), ref('box', 'A3')]);
    const r = resolve(s, shelves, ALL, tree);
    expect([keys(r), r.part]).toEqual([['A[A2+A3]'], 'marks']);
    expect(resolve(s, shelves, ALL, tree, { part: 'whole' }).part).toBe('whole');
  });
  it('a shelf asked whole is not narrowed by a mark from another member', () => {
    expect(keys(resolve(set([ref('box', 'A2'), ref('shelf', 'A')]), shelves, ALL, tree))).toEqual(['A']);
  });
  it('down: a store becomes its shelves, in tree order', () => {
    expect(keys(resolve(set([ref('store', 'st1')]), shelves, ALL, tree))).toEqual(['A', 'B', 'C']);
  });
  it('over the upper end: refuse (nothing drawn) or page (the current one) — never a silent first n', () => {
    const four = set([ref('box', 'A1'), ref('box', 'A2'), ref('box', 'B1')]);
    const r = resolve(four, boxPage, ALL, tree);
    expect([r.state, keys(r)]).toEqual([{ k: 'over', n: 3, max: 2 }, ['A1']]);
    const r2 = resolve({ ...four, cur: ref('box', 'B1') }, boxPage, ALL, tree);
    expect([keys(r2), r2.cur.index]).toEqual([['B1'], 2]);
    expect([r.pages?.map((x) => x.id), refuseLess(r2)]).toEqual([['A1', 'A2', 'B1'], ['A1', 'A2', 'B1']]); // (UI_02 B-21: every unit to page through)
    const refuse = resolve(set([ref('store', 'st1')]), { ...shelves, max: 2 }, ALL, tree);
    expect([refuse.state, refuse.units]).toEqual([{ k: 'over', n: 3, max: 2 }, []]);
  });
  it('too few', () => {
    expect(resolve(set([ref('shelf', 'A')]), { ...shelves, min: 2 }, ALL, tree).state).toEqual({ k: 'few', min: 2 });
  });
  it('mixed: units under different ancestors — split or refuse', () => {
    const s = set([ref('box', 'A1'), ref('box', 'B1')]);
    const t: Takes = { unit: 'box', way: 'tiles', fit: 'none', same: ['shelf'] };
    const split = resolve(s, { ...t, mixed: 'split' }, ALL, tree);
    expect([split.state, keys(split)]).toEqual([{ k: 'mixed', by: 'shelf', groups: ['st1/shelf:A', 'st1/shelf:B'], split: true }, ['A1', 'B1']]); // (rc5 #4: marked drawable)
    expect(resolve(s, { ...t, mixed: 'refuse' }, ALL, tree).units).toEqual([]);
  });
  it('outside the fence: not drawn, told in left.outside', () => {
    const s = set([ref('box', 'A1'), ref('box', 'C1')], { fence: { period: ['2026-01-01', '2026-01-31'] } });
    const r = resolve(s, { unit: 'box', way: 'tiles', fit: 'none' }, ALL, tree);
    expect([keys(r), r.left.outside.map((x) => x.id)]).toEqual([['A1'], ['C1']]);
    // drawn whole, the fence is part of the fingerprint; a different period → a different key
    const other = resolve({ ...s, fence: { period: ['2026-01-01', '2026-02-28'] } }, { unit: 'box', way: 'tiles', fit: 'none' }, ALL, tree);
    expect(other.key).not.toBe(r.key);
  });
  it('down inside the fence: only the boxes of the period', () => {
    const s = set([ref('shelf', 'A')], { fence: { period: ['2026-01-02', '2026-01-03'] } });
    expect(keys(resolve(s, { unit: 'box', way: 'concat', fit: 'down' }, ALL, tree))).toEqual(['A2', 'A3']);
  });
  it('not known yet: loading (the provider fetches)', () => {
    const t2 = makeTree(undefined, { loaded: new Set(['A']) });
    expect(resolve(set([ref('shelf', 'B')]), { unit: 'box', way: 'concat', fit: 'down' }, ALL, t2).state).toEqual({ k: 'loading' });
  });
  it('lesson 4: a set wholly from another root is drawn as that root — its units keep their root (review S3-43)', () => {
    const other = { root: 'st2', kind: 'shelf', id: 'A' };
    const r = resolve(set([other]), { unit: 'shelf', way: 'concat', fit: 'none' }, ALL, tree);
    expect(r.units.map((u) => u.ref.root)).toEqual(['st2']); // never re-read as the root that happens to be open
  });
  it('물음 ④ (검토 S7-93) fill: a member the kind does not take → the app\'s one unit for it · none: unfit as before', () => {
    const boxOnly: Takes = { unit: 'box', way: 'page', fit: 'none', max: 2, over: 'page' };
    expect(resolve(set([ref('shelf', 'A')]), boxOnly, ALL, tree).state.k).toBe('unfit'); // (no fill — as before)
    const fill = (m: TargetRef, unit: string) => (m.kind === 'shelf' && unit === 'box' ? ref('box', `${m.id}2`) : null);
    const r = resolve(set([ref('shelf', 'A')]), boxOnly, ALL, tree, { fill });
    expect([r.state.k, keys(r), r.part]).toEqual(['ok', ['A2'], 'whole']); // (the shelf's one box — the pick as it is)
    expect(resolve(set([ref('shelf', 'B')]), boxOnly, ALL, tree, { fill: () => null }).state.k).toBe('unfit'); // (the app has none: unfit)
    expect(resolve(set([ref('shelf', 'A')]), boxOnly, ALL, tree, { fill: () => ref('shelf', 'B') }).state.k).toBe('unfit'); // (not the kind's unit: not taken)
    // (검토 S7-97a 나 · X2: the current one a unit inside the member — itself, not the fill · one outside it: the fill)
    expect(keys(resolve(set([ref('shelf', 'A')], { cur: ref('box', 'A1') }), boxOnly, ALL, tree, { fill }))).toEqual(['A1']);
    expect(keys(resolve(set([ref('shelf', 'A')], { cur: ref('box', 'B1') }), boxOnly, ALL, tree, { fill }))).toEqual(['A2']);
    // (S06b: the current one above the unit inside the member — its own fill · none there: the member's)
    expect(keys(resolve(set([ref('store', 'st1')], { cur: ref('shelf', 'A') }), boxOnly, ALL, tree, { fill }))).toEqual(['A2']);
    expect(resolve(set([ref('store', 'st1')]), boxOnly, ALL, tree, { fill }).state.k).toBe('unfit');
  });
  it('unfit: a kind no slot takes; other root: members from two roots in one slot', () => {
    expect(resolve(set([ref('order', 'o1')]), shelves, ALL, tree).state).toEqual({ k: 'unfit', refs: [ref('order', 'o1')] });
    expect(resolve(set([ref('shelf', 'A'), { root: 'st2', kind: 'shelf', id: 'A' }]), shelves, ALL, tree).state).toEqual({ k: 'otherRoot' });
  });
  it('the fingerprint holds cur only for page · one (a pooled window does not ask again when cur moves)', () => {
    const s = set([ref('box', 'A1'), ref('box', 'A2')]);
    const pool: Takes = { unit: 'box', way: 'pool', fit: 'none' };
    expect(resolve({ ...s, cur: ref('box', 'A1') }, pool, ALL, tree).key).toBe(resolve({ ...s, cur: ref('box', 'A2') }, pool, ALL, tree).key);
    const page: Takes = { unit: 'box', way: 'page', fit: 'none' };
    expect(resolve({ ...s, cur: ref('box', 'A1') }, page, ALL, tree).key).not.toBe(resolve({ ...s, cur: ref('box', 'A2') }, page, ALL, tree).key);
  });
  it("a window's binding: the current one, or one fixed member", () => {
    const s = set([ref('box', 'A1'), ref('box', 'A2')], { cur: ref('box', 'A2') });
    const t: Takes = { unit: 'box', way: 'tiles', fit: 'none' };
    expect(keys(resolve(s, t, { set: 'follow', pick: 'cur' }, tree))).toEqual(['A2']);
    expect(keys(resolve(s, t, { set: 'follow', pick: { fixed: 'st1/box:A1' } }, tree))).toEqual(['A1']);
  });
});

describe("a window's binding — what it says (review S3-5 · S3-6 · S3-7)", () => {
  const t: Takes = { unit: 'box', way: 'page', fit: 'none' };
  it('a window fixed to a member that left the set says gone — not an empty picture with ok', () => {
    const r = resolve(set([ref('box', 'A1')]), t, { set: 'follow', pick: { fixed: 'st1/box:A2' } }, tree);
    expect([r.state, r.units]).toEqual([{ k: 'gone', refs: [ref('box', 'A2')] }, []]);
  });
  it('bound to the current one with no current one: the first unit is drawn and its place is told (1 / n)', () => {
    const r = resolve(set([ref('box', 'A1'), ref('box', 'A2')]), t, { set: 'follow', pick: 'cur' }, tree);
    expect([keys(r), r.cur.index, r.n.units]).toEqual([['A1'], 0, 2]);
  });
  it.skip('mixed groups shown split keep the upper end per group (stage 5 — the matrix)', () => {
    const s = set([ref('box', 'A1'), ref('box', 'A2'), ref('box', 'B1')]);
    const r = resolve(s, { unit: 'box', way: 'tiles', fit: 'none', same: ['shelf'], mixed: 'split', max: 1, over: 'refuse' }, ALL, tree);
    expect(r.units.length).toBeLessThanOrEqual(2);
  });
});

describe('names that move — found again by the anchors (the split and the merge)', () => {
  it('renamed: follows, and says so', () => {
    const t2 = makeTree(undefined, { moved: { 'shelf:A': { k: 'renamed', to: ref('shelf', 'A9') } } });
    const r = resolve(set([ref('shelf', 'A')]), { unit: 'shelf', way: 'one', fit: 'none' }, ALL, t2);
    expect(r.left.renamed).toEqual([{ from: ref('shelf', 'A'), to: ref('shelf', 'A9') }]);
  });
  it('split: every shelf the anchors span, told as widened', () => {
    const t2 = makeTree(undefined, { moved: { 'shelf:A': { k: 'split', to: [ref('shelf', 'A'), ref('shelf', 'B')] } } });
    const r = resolve(set([ref('shelf', 'A')]), { unit: 'shelf', way: 'concat', fit: 'none' }, ALL, t2);
    expect([keys(r), r.left.widened.length]).toEqual([['A', 'B'], 1]);
  });
  it('merged: the wider shelf, told as widened', () => {
    const t2 = makeTree(undefined, { moved: { 'shelf:B': { k: 'widened', to: ref('shelf', 'A') } } });
    const r = resolve(set([ref('shelf', 'B')]), { unit: 'shelf', way: 'one', fit: 'none' }, ALL, t2);
    expect([keys(r), r.left.widened[0].to]).toEqual([['A'], [ref('shelf', 'A')]]);
  });
  it('gone: said, never dropped silently', () => {
    const t2 = makeTree(undefined, { moved: { 'shelf:A': { k: 'gone' }, 'shelf:B': { k: 'gone' } } });
    expect(resolve(set([ref('shelf', 'A'), ref('shelf', 'B')]), shelves, ALL, t2).state).toEqual({ k: 'gone', refs: [ref('shelf', 'A'), ref('shelf', 'B')] });
    const t3 = makeTree(undefined, { moved: { 'shelf:A': { k: 'gone' } } });
    const r = resolve(set([ref('shelf', 'A'), ref('shelf', 'B')]), shelves, ALL, t3);
    expect([r.state.k, keys(r), r.left.gone]).toEqual(['ok', ['B'], [ref('shelf', 'A')]]);
  });
});

describe('slots (shape — U-99 D-2): a window that takes targets in different roles', () => {
  const book: Takes = { unit: 'order', way: 'one', fit: 'none' };
  it('members are dealt to the slot whose kind takes them; the two trees may differ across slots', () => {
    const s = set([ref('shelf', 'A'), ref('order', 'o1')]);
    const r = resolve(s, { main: { unit: 'shelf', way: 'one', fit: 'none' }, more: { against: book } }, ALL, tree);
    expect([r.state.k, keys(r), keys(r.more!.against)]).toEqual(['ok', ['A'], ['o1']]);
  });
  it('a slot bound to another set reads that set (e.g. a kept reference)', () => {
    const kept = set([ref('order', 'o2')], { id: 'ref', kept: true });
    const r = resolve(set([ref('shelf', 'A')]), { main: { unit: 'shelf', way: 'one', fit: 'none' }, more: { against: book } },
      { set: 'follow', pick: 'all', more: { against: { set: 'ref', pick: 'all' } } }, tree, { setOf: (id) => (id === 'ref' ? kept : undefined) });
    expect(keys(r.more!.against)).toEqual(['o2']);
  });
  it('one slot: declaring more or not changes nothing (L-4b)', () => {
    const s = set([ref('box', 'A2')], { cur: ref('box', 'A2') });
    const plain = resolve(s, shelves, ALL, tree);
    const asSlots = resolve(s, { main: shelves }, ALL, tree);
    expect(asSlots).toEqual(plain);
  });
});

describe('unitsOfKey — the units back from a fingerprint (the adapter of a question to an address — step 3)', () => {
  const back = (k: string) => unitsOfKey(k).map((u) => `${u.ref.kind}:${u.ref.id}${u.marks.length ? `[${u.marks.map((m) => m.id).join('+')}]` : ''}`);
  it('units and their marks, in order — the fence and the current one are not units', () => {
    const r = resolve(set([ref('box', 'A2'), ref('box', 'A3'), ref('shelf', 'B')]), shelves, ALL, tree);
    expect(back(r.key)).toEqual(['shelf:A[A2+A3]', 'shelf:B']);
    const w = resolve(set([ref('shelf', 'A')], { fence: { from: 1, to: 2 } as never }), shelves, ALL, tree, { part: 'whole' });
    expect(w.key).toContain('|f:');
    expect(back(w.key)).toEqual(['shelf:A']);
    const p = resolve(set([ref('box', 'A1'), ref('box', 'A2')], { cur: ref('box', 'A2') }), boxPage, ALL, tree);
    expect(p.key).toContain('|c:');
    expect(back(p.key)).toEqual(['box:A1', 'box:A2']);
  });
  it('ids that hold "|" and "," of the fence stay whole (a process\'s own ids)', () => {
    const k = 'ok|whole|st1/box:S1|A|B9@x[],st1/box:S1|A|B10@y[]|f:{"a":1,"b":2}';
    expect(unitsOfKey(k).map((u) => u.ref.id)).toEqual(['S1|A|B9@x', 'S1|A|B10@y']);
    expect(unitsOfKey('empty|whole|')).toEqual([]);
  });
});

describe('F3 (rc1 field): going down only from the named kinds · a paged slot\'s upper end', () => {
  it('downFrom: a shelf goes down to its boxes; the store above it is not taken (nothing loaded — said unfit)', () => {
    const t: Takes = { ...boxPage, downFrom: ['shelf'] };
    expect(resolve(set([ref('shelf', 'A')]), t, ALL, tree).state.k).toBe('over'); // (A's boxes · max 2 per page — paged)
    const r = resolve(set([ref('store', S)]), t, ALL, tree);
    expect([r.state.k, r.left.unfit.map((m) => m.kind)]).toEqual(['unfit', ['store']]);
    expect(resolve(set([ref('store', S)]), boxPage, ALL, tree).state.k).not.toBe('unfit'); // (without it: down from the store)
  });
  it('pageMax: past it, refused and said with the count (no page)', () => {
    const r = resolve(set([ref('shelf', 'A')]), { ...boxPage, max: 1, pageMax: 2 }, ALL, tree);
    expect([r.state, r.units.length, r.pages]).toEqual([{ k: 'over', n: 3, max: 2 }, 0, undefined]);
  });
});

describe('F2 ⑤: members split by an ancestor kind', () => {
  it('in the order first met · null while not known', () => {
    const p = splitBy(tree, [ref('box', 'A2'), ref('box', 'B1'), ref('box', 'A3')], 'shelf')!;
    expect(p.map((x) => x.members.map((m) => m.id))).toEqual([['A2', 'A3'], ['B1']]);
  });
});

