// 5단계 차례 2 걸음 1 ~ 3 (S5_차례2_걸음0_Cards.md): ③'s cards as three kinds — off until their body (U-46), one index option
// for the group (the matrix's — the same value in every card), and what each takes.
import { describe, expect, it } from 'vitest';
import { t } from '../core/terms';
import { KINDS } from './kinds';
import { METRIC } from './cardsOptions';
import { cardsTarget } from './cardsBody';
import './terms';

const ids = ['rollsum', 'rollcmp', 'rollstats'];

describe('③ cards as windows — steps 1 ~ 3', () => {
  it('three kinds on the 롤 분석 tab — done (걸음 15 켬): they open here in every build, none goes to the old frame', () => {
    for (const id of ids) {
      const k = KINDS.get(id)!;
      expect([k.off, k.ribbon?.[0].tab, k.done, k.toOld]).toEqual([undefined, 'tab.roll', true, undefined]);
      expect(t(k.term)).not.toBe(k.term); // (named)
    }
  });
  it('the index: one group option shared by the three (the same value), the matrix\'s 22 · first 최종 등급 · named in rc8\'s words', () => {
    for (const id of ids) expect(KINDS.get(id)!.options).toContain(METRIC);
    expect([METRIC.scope, METRIC.initial, METRIC.values?.length]).toEqual(['group', 'final_grade', 22]);
    expect([t('baro.metric.final_grade'), t('baro.metric.Tilt')]).toEqual(['최종 등급', 'Tilt 크기 |g| (µm/100층)']);
  });
  it('what they take: 요약 · 비교 — rolls of one model (a model → its rolls · bars → their rolls), 비교 groups split (rc5 #4); 롤 비교 — the model (a roll or bar goes up)', () => {
    const [s, c, st] = ids.map((id) => KINDS.get(id)!.takes);
    expect([s.unit, s.fit, s.same, s.max]).toEqual(['roll', 'both', ['product'], undefined]);
    expect([c.unit, c.max, c.mixed]).toEqual(['roll', undefined, 'split']); // (rc5 #4 · 검토 S7-81: groups on one sheet — five rolls a group in the body, six groups by the level table)
    expect([st.unit, st.fit, st.downFrom, st.max, st.over]).toEqual(['product', 'both', ['eq'], 6, 'refuse']); // (rc5 #4 ②: six models a block each) // (7단계 차례 0 걸음 2: 'both' · downFrom ['eq'] — an equipment of one model reads down to it; several: the level table's gate)
  });
});

describe('걸음 4: the cards\' target', () => {
  const R = (id: string) => ({ root: 'ds', kind: 'roll', id });
  it('rolls (or bars) picked → those rolls; the model picked → none (rc8: the rolls shown); the model of either', () => {
    const picked = cardsTarget([{ ref: R('EQ1|CM3|R1@t1'), from: [R('EQ1|CM3|R1@t1')] }, { ref: R('EQ1|CM3|R2@t2'), from: [{ root: 'ds', kind: 'bar', id: 'EQ1|CM3|t|Bar1|S1' }] }]);
    expect([picked.model?.id, picked.rolls]).toEqual(['EQ1|CM3', ['R1@t1', 'R2@t2']]);
    const all = cardsTarget([{ ref: R('EQ1|CM3|R1@t1'), from: [{ root: 'ds', kind: 'product', id: 'EQ1|CM3' }] }]);
    expect([all.model?.id, all.rolls]).toEqual(['EQ1|CM3', []]);
    const m = cardsTarget([{ ref: { root: 'ds', kind: 'product', id: 'EQ1|CM3' }, from: [] }]);
    expect([m.model?.id, m.rolls]).toEqual(['EQ1|CM3', []]);
  });
});
