// 7단계 차례 0 걸음 2-3: the 넘기기 lines that change the pick — down (a roll → its bars) and back up (bars → their rolls).
import { describe, expect, it } from 'vitest';
import type { CmdCtx } from '../core/commands/types';
import type { TargetRef } from '../core/targets/types';
import { R1, R2, R4, bar, eq, model, roll, say, tree } from './levelsFixture';
import { BARS_MAX, goBars, goRoll, goWindow, type PassTree } from './pass';
import './terms';

const UNIT: Record<string, string> = { bar3d: 'baro-unit-bar', barlayer: 'baro-unit-bar', fprun: 'baro-unit-roll', rollmatrix: 'baro-unit-roll', causean: 'baro-unit-cause', eqsummary: 'baro-unit-equipment' };
const unitOf = (k: string) => UNIT[k];
/** A context that keeps what a line did. */
const ctx = (members: TargetRef[], open: string[] = [], hit?: TargetRef) => {
  const did = { picked: null as TargetRef[] | null, opened: [] as string[], said: [] as string[], shown: [] as string[] };
  const c: CmdCtx = { win: null, members, hit, pickAll: (r) => { did.picked = r; }, reveal: (r) => { did.shown.push(r.id); }, open: (k) => { did.opened.push(k); }, kinds: () => open, say: (s) => { did.said.push(s); } };
  return { c, did };
};
const ids = (r: TargetRef[] | null) => (r ?? []).map((x) => `${x.kind}:${x.id}`);

describe('down — Bar 분석: 이 롤의 bar n 개로 (goBars)', () => {
  const g = goBars(tree, unitOf);
  it('one roll: on, named with its bars; pressed — the pick becomes those bars, said, and the 3D opens when no Bar window is there', () => {
    const { c, did } = ctx([R1]);
    expect([say(g.when!(c)), g.label!(c)]).toEqual(['', 'Bar 분석 — 이 롤의 bar 2 개로']);
    g.run(c);
    expect([ids(did.picked), did.opened, did.said]).toEqual([['bar:b1', 'bar:b2'], ['bar3d'], ['고름을 이 롤의 bar 2 개로 바꿈']]);
    expect(did.shown).toEqual([R1.id]); // (the roll's row opened in the explorer — the new pick is seen there)
  });
  it('in a quick menu only where it goes down (a roll) — bars picked already · an equipment: not listed', () => {
    expect([[R1], [bar('b1')], [eq('EQ1')], [R1, R2]].map((m) => g.hide!(ctx(m).c))).toEqual([false, true, true, true]);
  });
  it('a roll with NG bars (review S7-4 ①): all its rows are picked, the line says how many are NG — "bar 2 개로(NG 1)"', () => {
    const withNg: PassTree = { parent: tree.parent, children: tree.children, describe: () => ({ ng: 1 }) };
    const n = goBars(withNg, unitOf), { c, did } = ctx([R1]);
    expect(n.label!(c)).toBe('Bar 분석 — 이 롤의 bar 2 개로(NG 1)'); n.run(c);
    expect(ids(did.picked)).toEqual(['bar:b1', 'bar:b2']);
    expect(goBars({ parent: tree.parent, children: tree.children, describe: () => ({ ng: 0 }) }, unitOf).label!(ctx([R1]).c)).toBe('Bar 분석 — 이 롤의 bar 2 개로');
  });
  it('a Bar window there already: the pick changes, no window is opened (it follows)', () => {
    const { c, did } = ctx([R1], ['fprun', 'barlayer']); g.run(c);
    expect([ids(did.picked), did.opened]).toEqual([['bar:b1', 'bar:b2'], []]);
  });
  it('off with its words: two rolls · an equipment · nothing · a roll without bars — and pressed, nothing is done', () => {
    expect([[R1, R2], [eq('EQ1')], [], [R2]].map((m) => say(g.when!(ctx(m).c)))).toEqual(['롤을 하나 또는 bar 를 고르세요', '롤을 하나 또는 bar 를 고르세요', '롤을 하나 또는 bar 를 고르세요', '이 롤에 bar 가 없습니다']);
    const { c, did } = ctx([R1, R2]); g.run(c);
    expect([did.picked, did.opened]).toEqual([null, []]);
  });
  it(`more than ${BARS_MAX} bars: off — said with both numbers, never cut to the first hundred`, () => {
    const many: PassTree = { parent: tree.parent, children: (r) => (r.kind === 'roll' ? Array.from({ length: BARS_MAX + 1 }, (_, i) => bar(`x${i}`)) : tree.children(r, {})) };
    const big = goBars(many, unitOf), { c, did } = ctx([R1]);
    expect(say(big.when!(c))).toBe('bar 를 100 개까지 고르세요 — 이 롤은 101 개'); big.run(c); expect(did.picked).toBeNull();
    const edge: PassTree = { parent: tree.parent, children: (r) => (r.kind === 'roll' ? Array.from({ length: BARS_MAX }, (_, i) => bar(`x${i}`)) : tree.children(r, {})) };
    expect(say(goBars(edge, unitOf).when!(ctx([R1]).c))).toBe('');
  });
  it('a roll whose bars are not read yet: 불러오는 중 (on once they are)', () => {
    const unread: PassTree = { parent: tree.parent, children: (r) => (r.kind === 'roll' ? undefined : tree.children(r, {})) };
    expect(say(goBars(unread, unitOf).when!(ctx([R1]).c))).toBe('불러오는 중');
    // (and it asks the tree to read them — else, from the ribbon alone, nothing does and it stays so)
    const asked: string[] = [];
    goBars({ ...unread, loadOf: (r) => { asked.push(r.id); } }, unitOf).when!(ctx([R1]).c);
    expect(asked).toEqual([R1.id]);
    const read: string[] = [];
    goBars({ parent: tree.parent, children: tree.children, loadOf: (r) => { read.push(r.id); } }, unitOf).when!(ctx([R1]).c);
    expect(read).toEqual([]); // (read already: not asked again)
  });
  it('bars not read yet but the roll\'s own numbers known (the explorer\'s): on at once, named with them — pressed: the row opened, the bars asked for, and picked when they come', () => {
    let have = false; const subs: (() => void)[] = []; const asked: string[] = [];
    const lazy: PassTree = { parent: tree.parent, children: (r) => (r.kind === 'roll' ? (have ? tree.children(r, {}) : undefined) : tree.children(r, {})),
      describe: () => ({ count: 1, ng: 1 }), loadOf: (r) => { asked.push(r.id); }, subscribe: (fn) => { subs.push(fn); return () => { subs.splice(subs.indexOf(fn), 1); }; } };
    const g2 = goBars(lazy, unitOf), { c, did } = ctx([R1]);
    expect([say(g2.when!(c)), g2.label!(c)]).toEqual(['', 'Bar 분석 — 이 롤의 bar 2 개로(NG 1)']);
    g2.run(c);
    expect([did.shown, asked, did.picked, did.opened]).toEqual([[R1.id], [R1.id], null, []]); // (opened and asked — nothing picked before they are read)
    have = true; subs.slice().forEach((fn) => fn());
    expect([ids(did.picked), did.opened, did.said, subs.length]).toEqual([['bar:b1', 'bar:b2'], ['bar3d'], ['고름을 이 롤의 bar 2 개로 바꿈'], 0]); // (picked once — it stops listening)
    // (review S7-7 §1 1: pressed, then another pick before the bars come — what came late is dropped, the newer pick stays)
    have = false; subs.length = 0;
    const late = ctx([R1]); let nowPicked: TargetRef[] = [R1];
    late.c.picked = () => nowPicked;
    g2.run(late.c); nowPicked = [R2];
    have = true; subs.slice().forEach((fn) => fn());
    expect([late.did.picked, late.did.opened, subs.length]).toEqual([null, [], 0]);
    // (too many by the roll's own numbers: off without a read)
    have = false;
    expect(say(goBars({ ...lazy, describe: () => ({ count: 99, ng: 2 }) }, unitOf).when!(ctx([R1]).c))).toBe('bar 를 100 개까지 고르세요 — 이 롤은 101 개');
  });
  it('bars picked already: on — it opens the 3D when no Bar window is there, the pick as it is', () => {
    const { c, did } = ctx([bar('b1')]); expect(say(g.when!(c))).toBe(''); g.run(c);
    expect([did.picked, did.opened]).toEqual([null, ['bar3d']]);
  });
  it('a roll pressed outside the set: that roll alone', () => {
    const { c, did } = ctx([eq('EQ1')], [], R1); expect(say(g.when!(c))).toBe(''); g.run(c);
    expect(ids(did.picked)).toEqual(['bar:b1', 'bar:b2']);
  });
});

describe('back up — 롤 분석: 이 bar 의 롤로 (goRoll)', () => {
  const g = goRoll(tree, unitOf);
  it('bars of one roll: named so; pressed — the pick becomes that roll, said, the FP 연속 차트 opens when no roll window is there', () => {
    const { c, did } = ctx([bar('b1'), bar('b2')], ['bar3d']);
    expect([say(g.when!(c)), g.label!(c)]).toEqual(['', '롤 분석 — 이 bar 의 롤로']);
    g.run(c);
    expect([ids(did.picked), did.opened, did.said]).toEqual([[`roll:${R1.id}`], ['fprun'], ['고름을 그 롤 1 개로 바꿈']]);
  });
  it('in a quick menu only where it goes back up (bars) — a roll picked already: not listed', () => {
    expect([[bar('b1')], [R1], [eq('EQ1')]].map((m) => g.hide!(ctx(m).c))).toEqual([false, true, true]);
  });
  it('bars of two rolls: both rolls, once each · a roll window there already: none opened', () => {
    const { c, did } = ctx([bar('b1'), bar('b3'), bar('b2')], ['rollmatrix']); g.run(c);
    expect([ids(did.picked), did.opened]).toEqual([[`roll:${R1.id}`, `roll:${R4.id}`], []]);
  });
  it('down, then up: the pick is the roll it began with (review S7-3 §1 1)', () => {
    const down = ctx([R1]); goBars(tree, unitOf).run(down.c);
    const up = ctx(down.did.picked!, ['bar3d']); g.run(up.c);
    expect(ids(up.did.picked)).toEqual([`roll:${R1.id}`]);
  });
  it('a roll picked already: its old name, on — only the first roll window when none is there; the pick as it is', () => {
    const { c, did } = ctx([roll(R1.id)]); expect([say(g.when!(c)), g.label!(c)]).toEqual(['', '롤 분석으로']); g.run(c);
    expect([did.picked, did.opened]).toEqual([null, ['fprun']]);
  });
});

describe('차례 7 걸음 1 — 원인 분석 · 설비 요약 in their 2판 windows (goWindow)', () => {
  const cause = goWindow(tree, unitOf, 'cause'), eqs = goWindow(tree, unitOf, 'eq');
  it('원인 분석 from a roll: on, \'이 롤로\' · the pick as it is · the window opened when none is there (and not again)', () => {
    const { c, did } = ctx([R1]); expect([say(cause.when!(c)), cause.label!(c)]).toEqual(['', '원인 분석 — 이 롤로']); cause.run(c);
    expect([did.picked, did.opened]).toEqual([null, ['causean']]);
    const again = ctx([R1], ['causean']); cause.run(again.c); expect(again.did.opened).toEqual([]);
  });
  it('원인 분석 from bars: their roll becomes the pick (one step up), then the window', () => {
    const { c, did } = ctx([bar('b1'), bar('b2')]); expect(cause.label!(c)).toBe('원인 분석 — 이 bar 의 롤로'); cause.run(c);
    expect([ids(did.picked), did.opened]).toEqual([[`roll:${R1.id}`], ['causean']]);
  });
  it('설비 요약 from a roll · a model: the pick stays (U-153 — only going down changes it) · named by where it goes', () => {
    const r = ctx([R1]); expect(eqs.label!(r.c)).toBe('설비 요약 — 이 롤의 설비'); eqs.run(r.c); expect([r.did.picked, r.did.opened]).toEqual([null, ['eqsummary']]);
    const m = ctx([model('EQ1|CM01')]); expect(eqs.label!(m.c)).toBe('설비 요약 — 이 모델의 설비'); eqs.run(m.c); expect(m.did.picked).toBeNull();
  });
});

describe('the two lines in the ribbon and the menus (baro/ribbon)', () => {
  it('Bar 분석으로 · 롤 분석으로 · 원인 분석으로 · 설비 분석으로: in the quick menus\' 넘기기 group · all four the 2판\'s own (no old-frame mark), named by where they go', async () => {
    const { ribbonCommands } = await import('./ribbon');
    const cmds = ribbonCommands(tree as never, unitOf), get = (id: string) => cmds.find((c) => c.id === id)!;
    expect(['baro.go.bar', 'baro.go.roll', 'baro.go.cause', 'baro.go.eq'].map((id) => [get(id).place?.menu, get(id).badge ?? null])).toEqual([['pass', null], ['pass', null], ['pass', null], ['pass', null]]); // (차례 7 걸음 1: 원인 분석 · 설비 요약 are 2판 windows now)
    expect([get('baro.go.bar').label?.(ctx([R1]).c), get('baro.go.roll').label?.(ctx([bar('b1')]).c)]).toEqual(['Bar 분석 — 이 롤의 bar 2 개로', '롤 분석 — 이 bar 의 롤로']);
    expect(cmds.filter((c) => c.place?.menu === 'pass').map((c) => c.id).sort()).toEqual(['baro.go.bar', 'baro.go.cause', 'baro.go.eq', 'baro.go.roll']);
  });
});

describe('걸음 2-4: the Bar windows offer the way down under their words', () => {
  it('the nine Bar kinds: bars only · the 넘기기 command as their button', async () => {
    const { KINDS } = await import('./kinds');
    const bars = KINDS.list.filter((k) => k.unit === 'baro-unit-bar');
    expect(bars.length).toBe(9);
    expect(bars.every((k) => k.takes.fit === 'none' && k.offer?.cmd === 'baro.go.bar' && k.offer.term === 'baro.pass.bars.short')).toBe(true);
    expect(KINDS.list.filter((k) => k.unit !== 'baro-unit-bar').every((k) => !k.offer)).toBe(true);
  });
});
