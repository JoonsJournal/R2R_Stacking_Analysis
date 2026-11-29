// 5단계 차례 5 걸음 1 ~ 3 (S5_차례5_걸음0_사슬_진단_경향.md · review S5-10): 품질 사슬 · 롤 경향 · 진단 as window kinds —
// off until their bodies (the reason said — 품질 사슬's has come) · one model at a time, several paged · the rolls · bar picked are marks · their
// options (rc8's choices) · 롤 경향 · 진단 share the group's analysis condition with the FP run chart.
import { describe, expect, it } from 'vitest';
import { t } from '../core/terms';
import { KINDS } from './kinds';
import { RT_COND } from './fprunOptions';
import { CHAIN_OPTIONS, DIAG_OPTIONS, TREND_OPTIONS } from './order5Options';
import './terms';

describe('품질 사슬 · 롤 경향 · 진단 — steps 1 ~ 3', () => {
  const places: Record<string, string[]> = { rollchain: ['tab.roll baro.g.quality big'], rolltrend: ['tab.home baro.g.often big', 'tab.roll baro.g.flow big'], rolldiag: ['tab.roll baro.g.rview small'] };
  for (const id of ['rollchain', 'rolltrend', 'rolldiag']) {
    const k = KINDS.list.find((x) => x.id === id)!;
    it(`${id}: in rc8's rows' places (${places[id].join(' · ')}) · on (걸음 4 — their bodies; not done: a build given out sends them to the old roll screen)`, () => {
      expect(k.ribbon?.map((r) => `${r.tab} ${r.group} ${r.big ? 'big' : 'small'}`)).toEqual(places[id]); // (rc8's rows' sizes)
      expect([k.off, k.done, typeof k.toOld]).toEqual([undefined, true, 'function']); // (걸음 4: their bodies · 15: 켬)
      expect(t(k.term)).not.toBe(k.term); expect(t(k.one!)).not.toBe(k.one);
    });
    it(`${id}: one model at a time — several paged · the rolls · bar picked are marks`, () => {
      if (id !== 'rolldiag') expect(k.commands?.map((c) => c.id)).toEqual([`${id === 'rollchain' ? 'chain' : 'trend'}.full`, `${id === 'rollchain' ? 'chain' : 'trend'}.valueFit`]); // (걸음 7: 전체 범위 · 값 맞춤 — the part answers them)
      expect([k.takes.unit, k.takes.way, k.takes.fit, k.takes.downFrom, k.takes.part, k.takes.mark, k.takes.max, k.takes.over]).toEqual(['product', 'page', 'both', ['eq'], 'whole', ['roll', 'bar'], 1, 'page']); // (7단계 차례 0 걸음 2: 'both' · downFrom ['eq'] — an equipment of one model reads down to it; several: the level table's gate)
    });
  }
  it("their options: rc8's choices · the window's — the analysis condition the group's, the FP run chart's very two", () => {
    expect(CHAIN_OPTIONS.map((o) => [o.key, o.scope, o.initial, o.values?.length])).toEqual([['metric', 'window', 'auto', 9], ['tool', 'kind', 'select', 3]]); // (걸음 7: rc8's tool row — the kind's, as the FP run chart's)
    expect(TREND_OPTIONS.map((o) => [o.key, o.scope, o.initial])).toEqual([['view', 'window', 'modes'], ['value', 'window', 'g'], ['line', 'window', true], ['cp', 'window', true], ['err', 'window', true], ['tool', 'kind', 'select'], ['rtOut', 'group', 'incl'], ['rtPick', 'group', null]]);
    expect(DIAG_OPTIONS.map((o) => o.key)).toEqual(['rtOut', 'rtPick']);
    const fp = KINDS.list.find((x) => x.id === 'fprun')!;
    for (const o of RT_COND) { expect(fp.options?.find((x) => x.key === o.key)).toBe(o); expect(TREND_OPTIONS).toContain(o); expect(DIAG_OPTIONS).toContain(o); }
    for (const o of [...CHAIN_OPTIONS, ...TREND_OPTIONS]) { expect(t(o.term)).not.toBe(o.term); for (const x of o.values ?? []) expect(t(x.term)).not.toBe(x.term); }
  });
});
