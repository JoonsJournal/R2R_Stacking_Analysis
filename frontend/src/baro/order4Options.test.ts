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
    it(`${id}: on the 롤 분석 tab (${group}) · 풀링 추세 on (걸음 4 — its body; not done: a build given out sends it to the old roll screen) · 마진·Grade off with its reason until its body`, () => {
      expect([k.ribbon?.[0].tab, k.ribbon?.[0].group]).toEqual(['tab.roll', group]);
      if (id === 'rollpooled') expect([k.off, k.done, typeof k.toOld]).toEqual([undefined, undefined, 'function']);
      else expect([k.off, t(k.off!)]).toEqual(['baro.off.order4Body', '새 틀의 창으로 옮기는 중 — 지금은 옛 틀에서 엽니다']);
    });
    it(`${id}: one model at a time — several paged (Q4) · the rolls · bar picked are marks`, () => {
      expect([k.takes.unit, k.takes.way, k.takes.fit, k.takes.part, k.takes.mark, k.takes.max, k.takes.over]).toEqual(['product', 'page', 'up', 'whole', ['roll', 'bar'], 1, 'page']);
    });
  }
  it('their options the window\'s, rc8\'s values, every word from a term', () => {
    expect(POOLED_OPTIONS.map((o) => [o.key, o.scope, o.initial, o.values?.length])).toEqual([['metric', 'window', 'scale_profile', 4], ['k', 'window', '10', 4]]);
    expect(MARGIN_OPTIONS.map((o) => [o.key, o.scope, o.initial, o.values?.length])).toEqual([['metric', 'window', 'Tilt', 10]]);
    for (const o of [...POOLED_OPTIONS, ...MARGIN_OPTIONS]) { expect(t(o.term)).not.toBe(o.term); for (const x of o.values ?? []) expect(t(x.term)).not.toBe(x.term); }
  });
});
