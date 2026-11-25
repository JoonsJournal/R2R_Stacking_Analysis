// 5단계 차례 2 걸음 1 ~ 3 (S5_차례2_걸음0_Cards.md): ③'s cards as three kinds — off until their body (U-46), one index option
// for the group (the matrix's — the same value in every card), and what each takes.
import { describe, expect, it } from 'vitest';
import { t } from '../core/terms';
import { KINDS } from './kinds';
import { METRIC } from './cardsOptions';
import './terms';

const ids = ['rollsum', 'rollcmp', 'rollstats'];

describe('③ cards as windows — steps 1 ~ 3', () => {
  it('three kinds on the 롤 분석 tab, off with their reason until the body comes (U-46)', () => {
    for (const id of ids) {
      const k = KINDS.get(id)!;
      expect([k.off, k.ribbon?.[0].tab, k.done]).toEqual(['baro.off.cardsBody', 'tab.roll', undefined]);
      expect(t(k.term)).not.toBe(k.term); // (named)
    }
    expect(t('baro.off.cardsBody')).toContain('옛 틀');
  });
  it('the index: one group option shared by the three (the same value), the matrix\'s 22 · first 최종 등급 · named in rc8\'s words', () => {
    for (const id of ids) expect(KINDS.get(id)!.options).toContain(METRIC);
    expect([METRIC.scope, METRIC.initial, METRIC.values?.length]).toEqual(['group', 'final_grade', 22]);
    expect([t('baro.metric.final_grade'), t('baro.metric.Tilt')]).toEqual(['최종 등급', 'Tilt 크기 |g| (µm/100층)']);
  });
  it('what they take: 요약 · 비교 — rolls of one model (a model → its rolls · bars → their rolls), 비교 five at most; 롤 비교 — the model (a roll or bar goes up)', () => {
    const [s, c, st] = ids.map((id) => KINDS.get(id)!.takes);
    expect([s.unit, s.fit, s.same, s.max]).toEqual(['roll', 'both', ['product'], undefined]);
    expect([c.unit, c.max, c.over]).toEqual(['roll', 5, 'refuse']);
    expect([st.unit, st.fit, st.max, st.over]).toEqual(['product', 'up', 1, 'refuse']);
  });
});
