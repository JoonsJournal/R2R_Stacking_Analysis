// 7단계 차례 0 걸음 1: what reads the level table — the old-frame lines' level (baro/ribbon) · what the kinds take after it
// (걸음 0 §4: the nine Bar 분석 kinds a bar only · the roll matrix from an equipment).
import { describe, expect, it } from 'vitest';
import { offForState } from '../core/app/selection';
import type { CmdCtx } from '../core/commands/types';
import { resolve } from '../core/targets';
import type { TargetRef, TargetSet } from '../core/targets/types';
import { KINDS } from './kinds';
import { analysisCell, kindGate, kindRows, levelOf, oldRowOff } from './levels';
import { splitParts } from './splitParts';
import { R1, R2, ROOT, bar, eq, model, ref, say, tree } from './levelsFixture';
import { ROWS, ribbonCommands } from './ribbon';
import type { BaroTree } from './tree';
import './terms';

describe('the lines that go to the old frame — their level (baro/ribbon)', () => {
  const cmds = ribbonCommands(tree as unknown as BaroTree), off = (id: string, members: TargetRef[], hit?: TargetRef) => say(cmds.find((c) => c.id === `baro.${id}`)!.when?.({ win: null, members, hit } as CmdCtx) ?? null);
  const old = ROWS.filter((r) => 'old' in r);
  it('every line of 설비 분석 · 원인 분석 · 넘기기 has its level; the data lines have none (any level)', () => {
    const leveled = old.filter((r) => 'level' in r && r.level).map((r) => r.id);
    expect(ROWS.find((r) => r.id === 'eq.report')).toMatchObject({ make: 'quality', level: { of: 'eq' } }); // (차례 8 걸음 2: the 2판's own — its level kept)
    expect(leveled).toEqual(['eq.timeline', 'eq.compare', 'roll.side', 'cause.verdict', 'cause.cand', 'cause.table', 'cause.data', 'cause.copy']); // (걸음 2-3: go.roll · go.bar are the 2판's own now — baro/pass; 차례 7 걸음 1: go.cause · go.eq too)
    expect(old.filter((r) => !leveled.includes(r.id)).map((r) => ('old' in r ? r.old : ''))).toEqual(old.filter((r) => !leveled.includes(r.id)).map(() => 'data'));
    expect(ROWS.filter((r) => r.places.some((p) => p.group === 'baro.g.next')).every((r) => 'level' in r && r.level?.pass)).toBe(true);
  });
  it('nothing picked: every line on, as before', () => { for (const r of old) expect([r.id, off(r.id, [])]).toEqual([r.id, '']); });
  it('a roll picked: 설비 분석 only through 넘기기 · 원인 분석 on · Bar 분석으로 on (its bars become the pick — 걸음 2-3)', () => {
    expect([off('eq.timeline', [R1]), off('cause.verdict', [R1]), off('go.cause', [R1]), off('go.bar', [R1]), off('go.data', [R1])])
      .toEqual(['넘기기 ▸ 에서 엽니다 — 대상이 위 레벨로 바뀝니다', '', '', '', '']);
  });
  it('a bar picked: 원인 분석 · 롤 분석 through their 넘기기 lines (the way up is on) · 설비 분석 off', () => {
    expect([off('cause.verdict', [bar('b1')]), off('go.cause', [bar('b1')]), off('go.roll', [bar('b1')]), off('eq.report', [bar('b1')])])
      .toEqual(['넘기기 ▸ 에서 엽니다 — 대상이 위 레벨로 바뀝니다', '', '', '설비를 고르세요']);
  });
  it('an equipment picked: 설비 · 원인 · 롤 on; a row pressed outside the set is that row alone', () => {
    expect([off('eq.compare', [eq('EQ1')]), off('cause.cand', [eq('EQ1')]), off('go.roll', [eq('EQ1')]), off('go.bar', [eq('EQ1')])]).toEqual(['', '', '', '롤을 하나 또는 bar 를 고르세요']);
    expect([off('go.bar', [eq('EQ1')], bar('b1')), off('go.bar', [bar('b1'), bar('b2')], bar('b1'))]).toEqual(['', '']);
    expect(oldRowOff(undefined, levelOf([R1], tree))).toBeNull();
  });
});

describe('what the kinds take after the table (걸음 0 §4)', () => {
  const set = (members: TargetRef[]): TargetSet => ({ id: 's', origin: { how: 'explorer' }, members, cur: members[0] ?? null, span: null, fence: {}, kept: false, at: 0, by: '' });
  const state = (kind: string, members: TargetRef[]) => resolve(set(members), KINDS.get(kind)!.takes, { set: 'follow', pick: 'all' }, tree);
  const BAR = KINDS.list.filter((k) => k.unit === 'baro-unit-bar');
  it('the nine Bar 분석 kinds: a bar picked only — a roll · a model · an equipment are not taken (nothing below them opened)', () => {
    expect(BAR.map((k) => k.id).sort()).toEqual(['bar3d', 'barcause', 'barconcl', 'barfpall', 'barindex', 'barlayer', 'baroverlap', 'barprof', 'fpchart']);
    for (const k of BAR) {
      expect([k.id, k.takes.fit, k.takes.downFrom, k.takes.pageMax]).toEqual([k.id, 'none', undefined, 100]);
      expect([k.id, state(k.id, [bar('b1')]).state.k, state(k.id, [bar('b1'), bar('b2')]).pages?.length]).toEqual([k.id, 'ok', 2]);
      for (const up of [R1, model('EQ1|CM01'), eq('EQ1')]) { const r = state(k.id, [up]); expect([k.id, up.kind, r.state.k, r.units.length]).toEqual([k.id, up.kind, 'unfit', 0]); }
      expect([k.id, say(offForState(state(k.id, [R1]).state, k.words))]).toEqual([k.id, expect.stringMatching(/bar 를 고르세요$/)]);
    }
  });
  it('걸음 2: the one-model windows of 롤 분석 — an equipment of one model reads down to it (the table\'s small rule, wired) · of two: the gate says "제품 모델을 고르세요" before the resolve · a bar still reads up', () => {
    const rows = new Map(kindRows(KINDS.list).map((r) => [r.id, r]));
    for (const id of ['rollpooled', 'rollmargin', 'rollchain', 'rolltrend', 'rolldiag', 'rolldatum', 'rollheat', 'rollanim']) {
      const one = state(id, [eq('EQ2')]), up = state(id, [bar('b1')]);
      expect([id, one.state.k, one.units.map((u) => u.ref.id), up.state.k, up.units.map((u) => u.ref.id)]).toEqual([id, 'ok', ['EQ2|CM01'], 'ok', ['EQ1|CM01']]);
      expect([id, kindGate(rows.get(id), levelOf([eq('EQ2')], tree)), kindGate(rows.get(id), levelOf([eq('EQ1')], tree), () => splitParts([eq('EQ1')], tree))?.side?.length]).toEqual([id, null, 2]); // (U-166: of two models — split)
    }
  });
  it('rc5 #4 ②: 롤 비교 — an equipment of two models opens one window with both (a block each, not split) · seven models off', () => {
    const rows = new Map(kindRows(KINDS.list).map((r) => [r.id, r]));
    const two = state('rollstats', [eq('EQ1')]);
    expect([two.state.k, two.units.map((u) => u.ref.id), kindGate(rows.get('rollstats'), levelOf([eq('EQ1')], tree))]).toEqual(['ok', ['EQ1|CM01', 'EQ1|CM02'], null]);
  });
  it('the roll matrix: an equipment → its models as bands (down from an equipment only) · rolls · bars go up as before', () => {
    const one = state('rollmatrix', [eq('EQ1')]), two = state('rollmatrix', [eq('EQ1'), eq('EQ2')]);
    expect([one.state.k, one.units.map((u) => u.ref.id)]).toEqual(['ok', ['EQ1|CM01', 'EQ1|CM02']]);
    expect([two.state.k, two.units.length]).toEqual(['ok', 3]);
    expect([state('rollmatrix', [R1]).units.map((u) => u.ref.id), state('rollmatrix', [bar('b3')]).units.map((u) => u.ref.id)]).toEqual([['EQ1|CM01'], ['EQ2|CM01']]);
    expect(state('rollmatrix', [ref('dataset', ROOT)]).state.k).toBe('unfit');
  });
});

// 걸음 2-1: the table says over the kinds' open lines (the frame's `gate` — baro/app/def)
describe('the level table over the open lines (kindGate)', () => {
  const rows = new Map(kindRows(KINDS.list).map((r) => [r.id, r]));
  const gate = (kind: string, members: TargetRef[]) => { const g = kindGate(rows.get(kind), levelOf(members, tree), () => splitParts(members, tree)); return g?.side ? `split ${g.side.length}` : g ? `${say(g.off)}${g.hide ? ' · hidden' : ''}` : 'as before'; };
  it('every window kind of 롤 분석 · Bar 분석 has its row', () => {
    expect(KINDS.list.filter((k) => k.unit === 'baro-unit-roll' || k.unit === 'baro-unit-bar').every((k) => rows.has(k.id))).toBe(true);
  });
  it('nothing picked: nothing said (a window opens and says what to pick, as before)', () => {
    expect([gate('bar3d', []), gate('fprun', []), gate('rollmatrix', [])]).toEqual(['as before', 'as before', 'as before']);
  });
  it('a roll: the roll kinds as before · a Bar kind off "bar 를 고르세요" and not in a menu', () => {
    expect([gate('fprun', [R1]), gate('rollmatrix', [R1]), gate('bar3d', [R1]), gate('fpchart', [R1])]).toEqual(['as before', 'as before', 'bar 를 고르세요 · hidden', 'bar 를 고르세요 · hidden']);
  });
  it('a bar: the Bar kinds as before · the roll kinds too (U-153 — they read the bar\'s roll; the pick is not changed)', () => {
    expect([gate('bar3d', [bar('b1')]), gate('fprun', [bar('b1')]), gate('rollmatrix', [bar('b1')])]).toEqual(['as before', 'as before', 'as before']);
  });
  it('an equipment: of one model — the roll kinds as before; of two — split, a window each (U-166 · S7-57d — the roll matrix takes it whole)', () => {
    expect([gate('fprun', [eq('EQ2')]), gate('fprun', [eq('EQ1')]), gate('rollmatrix', [eq('EQ1')])]).toEqual(['as before', 'split 2', 'as before']);
  });
  it('a kind without a row (the table does not know it): nothing said', () => { expect(kindGate(undefined, levelOf([R1], tree))).toBeNull(); });
});

describe('the app gives the frame its gate (baro/app/def)', () => {
  it('a roll picked: a Bar kind is off through the gate and left out of menus · a roll kind is not; a bar: neither (U-153)', async () => {
    const { baroApp } = await import('./app/def');
    const app = baroApp(), c = { win: null, members: [ref('bar', 'EQ1|CM01|R1|Bar1|S1')] }, r = { win: null, members: [ref('roll', 'EQ1|CM01|R1')] };
    expect(app.gate?.('bar3d', r)).toMatchObject({ hide: true });
    expect([app.gate?.('fprun', r), app.gate?.('fprun', c), app.gate?.('bar3d', c)]).toEqual([null, null, null]);
    expect(app.gate?.('fprun', { win: null, members: [] })).toBeNull();
  });
});

describe('a mixed pick is said after the menu head (걸음 2-2 — baro/app/def menuHead)', () => {
  it('rolls and a bar of another roll: read as rolls, said; one kind only: nothing said', async () => {
    const { raisedLine } = await import('./levels');
    expect(raisedLine(levelOf([R1, bar('b3')], tree))).toMatch(/섞여/);
    expect(raisedLine(levelOf([R1, R2], tree))).toBeNull();
    const { baroApp } = await import('./app/def');
    expect(typeof baroApp().menuHead).toBe('function');
    expect(baroApp().menuHead?.({ win: null, members: [] })).toBeNull();
  });
});

describe('U-153: a window that reads one level up says so in its head (baro/app/def targetName)', () => {
  it('a roll read from a bar: "… · 이 bar 의 롤" · from several: their number · a bar window · a roll picked itself: as before', async () => {
    const { baroApp } = await import('./app/def');
    const app = baroApp(), r = ref('roll', 'EQ1|CM01|R1'), b1 = ref('bar', 'EQ1|CM01|R1|Bar1|S1'), b2 = ref('bar', 'EQ1|CM01|R1|Bar2|S1');
    const plain = app.targetName!([r]);
    expect([app.targetName!([r], [b1]), app.targetName!([r], [b1, b2]), app.targetName!([r], [])]).toEqual([`${plain} · 이 bar 의 롤`, `${plain} · 고른 bar 2 개의 롤`, plain]);
    expect(app.targetName!([b1], [])).not.toMatch(/의 롤$/);
  });
});

describe('걸음 2 (review S7-2 §2 ②): every analysis that is ↑ at a level has its 넘기기 line there', () => {
  it('설비 분석 from a roll · a model (↑): 설비 분석으로 is on · from a bar (✕ — two levels up): off · 원인 분석 from a bar (↑): 원인 분석으로 on', () => {
    const cmds = ribbonCommands(tree as unknown as BaroTree), off = (id: string, members: TargetRef[]) => say(cmds.find((c) => c.id === `baro.${id}`)!.when?.({ win: null, members }) ?? null);
    expect([off('go.eq', [R1]), off('go.eq', [model('EQ1|CM01')]), off('go.eq', [bar('b1')]), off('go.cause', [bar('b1')])]).toEqual(['', '', '설비를 고르세요', '']);
    // (the table itself: wherever an analysis is ↑ there is a 넘기기 line of that analysis that is on)
    const passOf: Record<string, string> = { eq: 'go.eq', cause: 'go.cause', roll: 'go.roll', bar: 'go.bar' };
    const at: [string, TargetRef[]][] = [['EP', [model('EQ1|CM01')]], ['R1', [R1]], ['R+', [R1, R2]], ['B', [bar('b1')]]];
    for (const [lv, members] of at) for (const a of ['eq', 'cause', 'roll', 'bar'] as const) {
      if (analysisCell(a, levelOf(members, tree)).cell === 'up') expect([lv, a, off(passOf[a], members)]).toEqual([lv, a, '']);
    }
  });
});
