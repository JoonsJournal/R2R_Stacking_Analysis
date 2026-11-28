// 7단계 차례 0 걸음 1: what reads the level table — the old-frame lines' level (baro/ribbon) · what the kinds take after it
// (걸음 0 §4: the nine Bar 분석 kinds a bar only · the roll matrix from an equipment).
import { describe, expect, it } from 'vitest';
import { offForState } from '../core/app/selection';
import type { CmdCtx } from '../core/commands/types';
import { resolve } from '../core/targets';
import type { TargetRef, TargetSet } from '../core/targets/types';
import { KINDS } from './kinds';
import { levelOf, oldRowOff } from './levels';
import { R1, ROOT, bar, eq, model, ref, say, tree } from './levelsFixture';
import { ROWS, ribbonCommands } from './ribbon';
import type { BaroTree } from './tree';
import './terms';

describe('the lines that go to the old frame — their level (baro/ribbon)', () => {
  const cmds = ribbonCommands(tree as unknown as BaroTree), off = (id: string, members: TargetRef[], hit?: TargetRef) => say(cmds.find((c) => c.id === `baro.${id}`)!.when?.({ win: null, members, hit } as CmdCtx) ?? null);
  const old = ROWS.filter((r) => 'old' in r);
  it('every line of 설비 분석 · 원인 분석 · 넘기기 has its level; the data lines have none (any level)', () => {
    const leveled = old.filter((r) => 'level' in r && r.level).map((r) => r.id);
    expect(leveled).toEqual(['eq.timeline', 'eq.compare', 'eq.report', 'go.roll', 'roll.side', 'go.bar', 'go.cause', 'cause.verdict', 'cause.cand', 'cause.table', 'cause.data', 'cause.copy']);
    expect(old.filter((r) => !leveled.includes(r.id)).map((r) => ('old' in r ? r.old : ''))).toEqual(old.filter((r) => !leveled.includes(r.id)).map(() => 'data'));
    expect(old.filter((r) => r.places.some((p) => p.group === 'baro.g.next')).every((r) => 'level' in r && r.level?.pass)).toBe(true);
  });
  it('nothing picked: every line on, as before', () => { for (const r of old) expect([r.id, off(r.id, [])]).toEqual([r.id, '']); });
  it('a roll picked: 설비 분석 only through 넘기기 · 원인 분석 on · Bar 분석으로 off', () => {
    expect([off('eq.timeline', [R1]), off('cause.verdict', [R1]), off('go.cause', [R1]), off('go.bar', [R1]), off('go.data', [R1])])
      .toEqual(['넘기기 ▸ 에서 엽니다 — 대상이 위 레벨로 바뀝니다', '', '', 'bar 를 고르세요', '']);
  });
  it('a bar picked: 원인 분석 · 롤 분석 through their 넘기기 lines (the way up is on) · 설비 분석 off', () => {
    expect([off('cause.verdict', [bar('b1')]), off('go.cause', [bar('b1')]), off('go.roll', [bar('b1')]), off('eq.report', [bar('b1')])])
      .toEqual(['넘기기 ▸ 에서 엽니다 — 대상이 위 레벨로 바뀝니다', '', '', '설비를 고르세요']);
  });
  it('an equipment picked: 설비 · 원인 · 롤 on; a row pressed outside the set is that row alone', () => {
    expect([off('eq.compare', [eq('EQ1')]), off('cause.cand', [eq('EQ1')]), off('go.roll', [eq('EQ1')]), off('go.bar', [eq('EQ1')])]).toEqual(['', '', '', 'bar 를 고르세요']);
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
  it('the roll matrix: an equipment → its models as bands (down from an equipment only) · rolls · bars go up as before', () => {
    const one = state('rollmatrix', [eq('EQ1')]), two = state('rollmatrix', [eq('EQ1'), eq('EQ2')]);
    expect([one.state.k, one.units.map((u) => u.ref.id)]).toEqual(['ok', ['EQ1|CM01', 'EQ1|CM02']]);
    expect([two.state.k, two.units.length]).toEqual(['ok', 3]);
    expect([state('rollmatrix', [R1]).units.map((u) => u.ref.id), state('rollmatrix', [bar('b3')]).units.map((u) => u.ref.id)]).toEqual([['EQ1|CM01'], ['EQ2|CM01']]);
    expect(state('rollmatrix', [ref('dataset', ROOT)]).state.k).toBe('unfit');
  });
});
