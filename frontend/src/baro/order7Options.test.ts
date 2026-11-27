// 5단계 차례 7 걸음 1 ~ 3 (층 히트맵): the options by whose — rc8's six address keys are the window's, how it draws the
// kind's, the parity the group's (the FP run chart's one); every option has a place (no ribbon-only — S5-21a) and a term.
import { describe, expect, it } from 'vitest';
import { hasTerm } from '../core/terms';
import { HEAT_OPTIONS, HEAT_PARAMS } from './order7Options';
import { FPRUN_OPTIONS } from './fprunOptions';
import './terms';

describe('층 히트맵 options (차례 7 걸음 1 ~ 3)', () => {
  it('by whose', () => {
    const by = Object.fromEntries(HEAT_OPTIONS.map((o) => [o.key, o.scope]));
    expect(by).toEqual({ param: 'window', view: 'window', tx: 'window', yAxis: 'window', colour: 'window', range: 'window', sub: 'window',
      fitVis: 'kind', speed: 'kind', pauses: 'kind', tool: 'kind', parity: 'group' });
    expect(HEAT_OPTIONS.find((o) => o.key === 'parity')).toBe(FPRUN_OPTIONS.find((o) => o.key === 'parity'));
    expect(HEAT_OPTIONS.find((o) => o.key === 'param')?.values?.map((x) => x.id)).toEqual(HEAT_PARAMS);
  });
  it('every option has a place beside the ribbon and its words', () => {
    for (const o of HEAT_OPTIONS) {
      const p = o.place ?? {};
      expect(!!(p.tools || p.menu || p.detail), o.key).toBe(true);
      expect(hasTerm(o.term), o.term).toBe(true);
      for (const x of o.values ?? []) expect(hasTerm(x.term), x.term).toBe(true);
    }
  });
});
