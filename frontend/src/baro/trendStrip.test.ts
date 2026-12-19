import { describe, expect, it } from 'vitest';
import { marginH, trendLanes, trendRows } from './trendStrip';

describe('trendStrip (rc10 #29)', () => {
  it('the table rows: trends only · layer order then metric · a lane per metric in first order', () => {
    const r = trendRows([{ class: 'up', k_start: 300, metric: 'b' }, { class: 'flat', k_start: 1, metric: 'a' }, { class: 'down', k_start: 20, metric: 'b' }, { class: 'weak_up', k_start: 20, metric: 'a' }]);
    expect(r.map((x) => `${x.metric}${x.k_start}`)).toEqual(['a20', 'b20', 'b300']);
    expect(trendLanes(r)).toEqual(['a', 'b']);
  });
  it('the margin used as a height on one scale (the largest = hMax · none = hMin)', () => {
    expect(marginH(4, 4, 12)).toBe(12);
    expect(marginH(-2, 4, 11)).toBe(7);
    expect(marginH(null, 4, 12)).toBe(3);
    expect(marginH(1, 0, 12)).toBe(3);
  });
});
