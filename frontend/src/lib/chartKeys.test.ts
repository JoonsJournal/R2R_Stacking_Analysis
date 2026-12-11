// S7-174a: the key help's chart rows leave out no handler of the hook (read from its source — no copy that drifts).
import { describe, expect, it } from 'vitest';
import { CHART_KEYS } from './chartKeys';
import SRC from './useChartNav.ts?raw';

describe('the chart keys table', () => {
  it('every NavSpec handler has a row', () => {
    const spec = SRC.slice(SRC.indexOf('NavSpec'), SRC.indexOf('export function useChartNav'));
    const hs = [...spec.matchAll(/^\s{2}((?:on|has|value)[A-Z]\w*)\?:/gm)].map((m) => m[1]);
    const named = new Set(CHART_KEYS.flatMap((k) => k.on));
    expect(hs.length).toBeGreaterThan(10);
    expect(hs.filter((h) => !named.has(h))).toEqual([]);
  });
});
