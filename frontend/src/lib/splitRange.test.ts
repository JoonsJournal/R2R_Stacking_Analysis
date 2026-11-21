import { describe, expect, it } from 'vitest';
import { splitOptions } from './splitRange';

const f = { from: '2026-11-03T00:00:00', to: '2026-11-03T23:59:59', equips: ['A', 'B', 'C'], models: [], boundary: 'time' as const };

describe('E5b 범위 나누기', () => {
  it('equipments in halves and the period in hours, covering it exactly', () => {
    const [eq, hr] = splitOptions(f);
    expect(eq.parts.map((p) => p.equips)).toEqual([['A', 'B'], ['C']]);
    expect(hr.parts).toHaveLength(24);
    expect(hr.parts[0]).toMatchObject({ from: '2026-11-03T00:00:00', to: '2026-11-03T00:59:59' });
    expect(hr.parts[23]).toMatchObject({ from: '2026-11-03T23:00:00', to: '2026-11-03T23:59:59' });
  });
  it('one equipment or one hour: nothing to split that way', () => {
    expect(splitOptions({ ...f, equips: ['A'], to: '2026-11-03T00:59:59' })).toEqual([]);
  });
});
