// 7단계 차례 1 걸음 3-3 — the maps' one question (S7_차례1_걸음0 §4): the same target · fence · options give the same
// question (one ask, many readers); the equipment from the target's units (narrowed by the fence's), the models and
// the period from the fence (a date end → the whole day — baro/period); its address · the ensure that never waits.
import { describe, expect, it } from 'vitest';
import { EQVIEW_MAP, eqsOf, mapQuestion } from './question';
import { ANALYSES } from '../server';

const key = (...ids: [string, string][]) => `ok|whole|${ids.map(([k, id]) => `ds1/${k}:${id}[]`).join(',')}`;

describe('the maps\' question', () => {
  it('the equipment a target names', () => {
    expect(eqsOf(key(['roll', 'EQ002|CM05|R4'], ['eq', 'EQ001'], ['product', 'EQ001|CM03']))).toEqual(['EQ001', 'EQ002']);
    expect(eqsOf(key(['dataset', 'ds1']))).toEqual([]);
  });
  it('the same target · fence · options → the same question; the fence narrows', () => {
    const t = key(['eq', 'EQ002'], ['eq', 'EQ001']);
    const f = { only: { eq: ['EQ001'], model: ['CM05', 'CM03'] }, period: ['2026-11-09', '2026-11-12'] as [string, string] };
    const a = mapQuestion('ds1', t, f, { kind: 'B', ph: 'jig' });
    expect(a).toEqual(mapQuestion('ds1', t, { ...f }, { kind: 'B', ph: 'jig' }));
    expect(a.cond).toEqual({ eqs: ['EQ001'], models: ['CM03', 'CM05'], from: '2026-11-09T00:00:00', to: '2026-11-12T23:59:59' });
    expect(mapQuestion('ds1', key(['dataset', 'ds1']), undefined, { kind: 'A', ph: 'jig' })).toEqual({ what: 'eqview.map', root: 'ds1', target: key(['dataset', 'ds1']), cond: {}, opt: { kind: 'A' } });
    expect(mapQuestion('ds1', key(['dataset', 'ds1']), { only: { eq: ['EQ003', 'EQ001'] } }, { kind: 'A' }).cond).toEqual({ eqs: ['EQ001', 'EQ003'] });
  });
  it('its address · ensure (the window\'s equipment first) · registered', () => {
    const q = mapQuestion('ds1', key(['eq', 'EQ001']), { only: { model: ['CM03'] }, period: ['2026-11-09T10:00:00', '~'] }, { kind: 'B', ph: 'settle' });
    expect(EQVIEW_MAP.url(q, 'split')).toBe('/eqview/map?kind=B&piece=split&ph=settle&eqs=EQ001&models=CM03&from=2026-11-09T10%3A00%3A00');
    expect(EQVIEW_MAP.url(q, 'body')).toContain('piece=grid');
    expect(EQVIEW_MAP.prepare!(q)).toBe('/eqview/phenom/ensure?front=EQ001');
    expect(ANALYSES['eqview.map']).toBe(EQVIEW_MAP);
  });
});
