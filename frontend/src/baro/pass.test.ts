// 7단계 차례 0 걸음 2-3: the 넘기기 lines that change the pick — down (a roll → its bars) and back up (bars → their rolls).
import { describe, expect, it } from 'vitest';
import type { CmdCtx } from '../core/commands/types';
import type { TargetRef } from '../core/targets/types';
import { R1, R2, R4, bar, eq, roll, say, tree } from './levelsFixture';
import { BARS_MAX, goBars, goRoll, type PassTree } from './pass';
import './terms';

const UNIT: Record<string, string> = { bar3d: 'baro-unit-bar', barlayer: 'baro-unit-bar', fprun: 'baro-unit-roll', rollmatrix: 'baro-unit-roll' };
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

describe('the two lines in the ribbon and the menus (baro/ribbon)', () => {
  it('Bar 분석으로 · 롤 분석으로 · 원인 분석으로: in the quick menus\' 넘기기 group · the first two are the 2판\'s own (no old-frame mark), named by where they go', async () => {
    const { ribbonCommands } = await import('./ribbon');
    const cmds = ribbonCommands(tree as never, unitOf), get = (id: string) => cmds.find((c) => c.id === id)!;
    expect(['baro.go.bar', 'baro.go.roll', 'baro.go.cause'].map((id) => [get(id).place?.menu, get(id).badge ?? null])).toEqual([['pass', null], ['pass', null], ['pass', 'baro.badge.old']]);
    expect([get('baro.go.bar').label?.(ctx([R1]).c), get('baro.go.roll').label?.(ctx([bar('b1')]).c)]).toEqual(['Bar 분석 — 이 롤의 bar 2 개로', '롤 분석 — 이 bar 의 롤로']);
    expect(cmds.filter((c) => c.place?.menu === 'pass').map((c) => c.id).sort()).toEqual(['baro.go.bar', 'baro.go.cause', 'baro.go.roll']);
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
