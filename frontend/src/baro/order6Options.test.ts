// 5단계 차례 6 걸음 1 ~ 3 (S5_차례6_걸음0_Datum추세.md · review S5-12 §5): Datum 추세 as a window kind — off until its body
// (the reason said) · in rc8's row's place (롤 분석 › 층 흐름, big) · one model, several paged · the rolls · bar picked marks ·
// its scatter's indexes the window's (Q1 — rc8's values) · the tool the kind's · the condition the group's (the FP run
// chart's very two) · its commands: 전체 범위 · 값 맞춤 · 발자국 재생 (Q3) · FP 연속 차트에서 보기 (Q4).
import { describe, expect, it } from 'vitest';
import { t } from '../core/terms';
import { KINDS } from './kinds';
import { RT_COND } from './fprunOptions';
import { DATUM_OPTIONS } from './order6Options';
import './terms';

describe('Datum 추세 — steps 1 ~ 4', () => {
  const k = KINDS.list.find((x) => x.id === 'rolldatum')!;
  it("in rc8's row's place · its body (걸음 4) · 걸음 15 켬 (rc3 에 듦): a build given out opens the window", () => {
    expect(k.ribbon?.map((r) => `${r.tab} ${r.group} ${r.big ? 'big' : 'small'}`)).toEqual(['tab.roll baro.g.flow big']);
    expect([k.off, k.done, typeof k.toOld, (k.Body as { displayName?: string }).displayName]).toEqual([undefined, true, 'function', 'DoubleLook(DatumBody)'] /* (검토 S8-8 R-1: the body wrapped for '두 번 클릭 → 상세 창') */);
    expect(t(k.term)).toBe('Datum 추세');
  });
  it('one model at a time — several paged · the rolls · bar picked are marks', () => {
    expect([k.takes.unit, k.takes.way, k.takes.fit, k.takes.downFrom, k.takes.part, k.takes.mark, k.takes.max, k.takes.over]).toEqual(['product', 'page', 'both', ['eq'], 'whole', ['roll', 'bar'], 1, 'page']); // (7단계 차례 0 걸음 2: 'both' · downFrom ['eq'] — an equipment of one model reads down to it; several: the level table's gate)
  });
  it("its options: the scatter's two (the window's — rc8's values) · the tool (the kind's) · the condition (the group's)", () => {
    expect(DATUM_OPTIONS.map((o) => [o.key, o.scope, o.initial, o.values?.length])).toEqual([
      ['sx', 'window', 'translation_md', 8], ['sy', 'window', 'final_margin', 3], ['tool', 'kind', 'select', 3], ['rtOut', 'group', 'incl', 3], ['rtPick', 'group', null, undefined]]);
    for (const o of RT_COND) expect(DATUM_OPTIONS).toContain(o);
    for (const o of DATUM_OPTIONS.slice(0, 3)) { expect(t(o.term)).not.toBe(o.term); for (const x of o.values ?? []) expect(t(x.term)).not.toBe(x.term); }
  });
  it('its commands: 전체 범위 · 값 맞춤 · 발자국 재생 · FP 연속 차트에서 보기 — off with their reason while the part cannot', () => {
    expect(k.commands?.map((c) => c.id)).toEqual(['datum.full', 'datum.valueFit', 'datum.pairClear', 'datum.play', 'datum.toFp']);
    const play = k.commands!.find((c) => c.id === 'datum.play')!;
    expect(play.when?.({ can: () => false } as never)).toBe('baro.off.datum.play');
    expect(play.when?.({ can: () => true } as never)).toBeNull();
    for (const c of k.commands!) expect(t(c.term)).not.toBe(c.term);
  });
});
