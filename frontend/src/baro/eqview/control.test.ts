import { describe, expect, it } from 'vitest';
import { shownLimits, changesQuestion, controlQuestion, EQVIEW_CHANGES, EQVIEW_CONTROL, scales, type Control } from './control';

// 7단계 차례 3 걸음 5: the control chart's questions and scales.
describe('control chart', () => {
  it('asks one equipment and a metric; the changes of many', () => {
    expect(EQVIEW_CONTROL.url(controlQuestion('ds', 'k', 'EQ1', 'Tilt'), 'sum')).toBe('/eqview/control?eq=EQ1&metric=Tilt&limits=auto');
    expect(EQVIEW_CHANGES.url(changesQuestion('ds', 'k', 'le_c', ['EQ1', 'EQ2']), 'sum')).toBe('/eqview/changes?metric=le_c&eqs=EQ1%2CEQ2');
    expect(EQVIEW_CHANGES.url(changesQuestion('ds', 'k', 'le_c', []), 'sum')).toBe('/eqview/changes?metric=le_c');
  });
  it('the scales hold the points and the limits; a flat line still has a height', () => {
    const c: Control = { eq: 'E', metric: 'Tilt', unit: '', n: 2, few: false, centre: 5, ucl: 8, lcl: 2,
      points: [{ roll: 'a', product: 'M', t0: '2026-11-01T00:00:00', v: 4 }, { roll: 'b', product: 'M', t0: '2026-11-02T00:00:00', v: 9 }] };
    const s = scales(c, 400, 200);
    expect(s.lo).toBeLessThan(2); expect(s.hi).toBeGreaterThan(9);
    expect(s.x(Date.parse('2026-11-01T00:00:00'))).toBeGreaterThan(48);
    expect(s.x(Date.parse('2026-11-02T00:00:00'))).toBeLessThan(400 - 12);
    expect(s.y(s.hi)).toBeCloseTo(10); expect(s.y(s.lo)).toBeCloseTo(200 - 26);
    const flat = scales({ ...c, centre: 3, ucl: 3, lcl: 3, points: c.points.map((p) => ({ ...p, v: 3 })) }, 400, 200);
    expect(flat.hi - flat.lo).toBeGreaterThan(0.9);
  });
});

// 걸음 3 (S7-45 §2-3): a record's before / after in words — better / worse by the metric's direction only when the interval
// is clear of 0 · '가르지 못함' across 0 · not judged → why · never '효과 없음'.
import { beforeAfterWords, type BeforeAfter } from './control';
describe('beforeAfterWords', () => {
  const base: BeforeAfter = { eq: 'E', metric: 'le_c', unit: '%', better: 'lower', at: 'a', n: 4, before: [], after: [], n_before: 4, n_after: 4, t_before: null, t_after: null, judged: true };
  const n2 = (v: number) => v.toFixed(2);
  it('the direction · across 0 · not judged', () => {
    expect(beforeAfterWords({ ...base, diff: -2, ci_lo: -3, ci_hi: -1, p: 0.01 }, n2).key).toBe('baro.eqcontrol.ba.better');
    expect(beforeAfterWords({ ...base, better: 'higher', diff: -2, ci_lo: -3, ci_hi: -1, p: 0.01 }, n2).key).toBe('baro.eqcontrol.ba.worse');
    expect(beforeAfterWords({ ...base, diff: 0.5, ci_lo: -1, ci_hi: 2, p: 0.4 }, n2)).toEqual({ key: 'baro.eqcontrol.ba.cannot', slots: { a: 4, b: 4, d: '+0.50', lo: '-1.00', hi: '2.00', p: '0.400' } });
    expect(beforeAfterWords({ ...base, judged: false, why: 'near', n_before: 2 }, n2).key).toBe('baro.eqcontrol.ba.near');
    expect(beforeAfterWords({ ...base, judged: false, why: 'few', n_after: 1 }, n2).key).toBe('baro.eqcontrol.ba.few');
  });
});

describe('shownLimits (S7-75 §2 — 모델마다 with few rolls)', () => {
  it('model limits with a model of 8 rolls or more: split · all few: the equipment\'s, said · eq: neither', () => {
    expect(shownLimits({ limits: 'model', by_model: { A: { few: false }, B: { few: true } } }, ['A', 'B'])).toEqual({ split: true, eachFew: false });
    expect(shownLimits({ limits: 'model', by_model: { A: { few: true }, B: { few: true } } }, ['A', 'B'])).toEqual({ split: false, eachFew: true });
    expect(shownLimits({ limits: 'eq' }, ['A', 'B'])).toEqual({ split: false, eachFew: false });
    expect(shownLimits({ limits: 'model' }, ['A'])).toEqual({ split: false, eachFew: false }); // (no by_model — the rc4 server: the equipment's, nothing said)
  });
});
