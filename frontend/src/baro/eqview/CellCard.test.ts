// 7단계 차례 1 걸음 6 — a map cell's card (CellCard): its question (the cell · the target · the period) and address, and a
// roll's state in words (not read yet · could not be seen · came out · did not).
import { describe, expect, it } from 'vitest';
import '../terms';
import { cellQuestion, EQVIEW_CELL, rollState } from './CellCard';

describe('the cell card', () => {
  it('its question and address — map A (no model) · map B (a model) · the period', () => {
    const a = cellQuestion('ds', 'k', {}, 'EQ1', 'settle');
    expect(a).toEqual({ what: 'eqview.cell', root: 'ds', target: 'k', cond: { eq: 'EQ1', ph: 'settle' } });
    expect(EQVIEW_CELL.url(a, 'cell')).toBe('/eqview/cell?eq=EQ1&ph=settle');
    const b = cellQuestion('ds', 'k', { period: ['2026-11-02', '2026-11-03'] }, 'EQ1', 'radius', 'M2');
    expect(EQVIEW_CELL.url(b, 'cell')).toBe('/eqview/cell?eq=EQ1&ph=radius&model=M2&from=2026-11-02T00%3A00%3A00&to=2026-11-03T23%3A59%3A59');
  });
  it("a roll's state in words", () => {
    const r = { roll: 'R', product: 'M', t0: '', n_bars: 1, v: null };
    expect(rollState({ ...r, read: false, seen: false, hit: false })).toBe('아직 안 읽음');
    expect(rollState({ ...r, read: true, seen: false, hit: false })).toBe('볼 수 없었음');
    expect(rollState({ ...r, read: true, seen: true, hit: true })).toBe('나옴');
    expect(rollState({ ...r, read: true, seen: true, hit: false })).toBe('안 나옴');
  });
});
