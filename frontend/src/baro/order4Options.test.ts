// 5단계 차례 4 걸음 1 ~ 3 (S5_차례4_걸음0_풀링_마진.md · review S5-8 §2): 풀링 추세 · 마진·Grade as window kinds — off until
// their bodies (the reason said) · one model at a time, several paged · their options the window's (rc8's selects).
import { describe, expect, it } from 'vitest';
import { t } from '../core/terms';
import { KINDS } from './kinds';
import { MARGIN_OPTIONS, POOLED_OPTIONS } from './order4Options';
import './terms';

describe('풀링 추세 · 마진·Grade — steps 1 ~ 3', () => {
  for (const [id, group] of [['rollpooled', 'baro.g.dist'], ['rollmargin', 'baro.g.quality']] as const) {
    const k = KINDS.list.find((x) => x.id === id)!;
    it(`${id}: on the 롤 분석 tab (${group}) · on (걸음 4 — their bodies; not done: a build given out sends them to the old roll screen)`, () => {
      expect([k.ribbon?.[0].tab, k.ribbon?.[0].group]).toEqual(['tab.roll', group]);
      expect([k.off, k.done, typeof k.toOld]).toEqual([undefined, true, 'function']); // (걸음 4: their bodies · 15: 켬)
      if (id === 'rollmargin') expect([k.ribbon?.[1]?.tab, k.commands?.map((c) => c.id)]).toEqual(['tab.eq', ['margin.whatif']]); // (rc8's row was on 설비 분석 too · the what-if is its command)
    });
    it(`${id}: one model at a time — several paged (Q4) · the rolls · bar picked are marks`, () => {
      expect([k.takes.unit, k.takes.way, k.takes.fit, k.takes.downFrom, k.takes.part, k.takes.mark, k.takes.max, k.takes.over]).toEqual(['product', 'page', 'both', ['eq'], 'whole', ['roll', 'bar'], 1, 'page']); // (7단계 차례 0 걸음 2: 'both' · downFrom ['eq'] — an equipment of one model reads down to it; several: the level table's gate)
    });
  }
  it('their options the window\'s, rc8\'s values, every word from a term', () => {
    expect(POOLED_OPTIONS.map((o) => [o.key, o.scope, o.initial, o.values?.length])).toEqual([['metric', 'window', 'scale_profile', 4], ['k', 'window', '10', 4]]);
    expect(MARGIN_OPTIONS.map((o) => [o.key, o.scope, o.initial, o.values?.length])).toEqual([['metric', 'window', 'Tilt', 10]]);
    for (const o of [...POOLED_OPTIONS, ...MARGIN_OPTIONS]) { expect(t(o.term)).not.toBe(o.term); for (const x of o.values ?? []) expect(t(x.term)).not.toBe(x.term); }
  });
});
