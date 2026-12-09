// 검토 S7-152 §3-1: a given axis (5 ~ 95 % of all values) — a whisker past it gets ◀ · ▶ at the edge (no count: no point listed).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BoxRows } from './box';

const sum = (q05: number, q95: number) => ({ q05, q25: 1, q50: 2, q75: 3, q95, n: 40, out: [], outMore: 0 });

describe('BoxRows with a given axis', () => {
  it('the axis is the one given · a whisker past it: ◀ / ▶', () => {
    const h = renderToStaticMarkup(<BoxRows rows={[{ key: 'a', label: 'a', sum: sum(0, 4) }, { key: 'b', label: 'b', sum: sum(-20, 30) }]} width={400} domain={[-1, 5]} />);
    expect(h).toContain('data-lo="-1"');
    expect(h).toContain('data-hi="5"');
    expect([...h.matchAll(/data-testid="box-past">([^<]*)</g)].map((m) => m[1])).toEqual(['◀', '▶']);
  });
});
