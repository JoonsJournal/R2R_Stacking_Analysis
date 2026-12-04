// U-180 §2-2 (검토 S7-93a): a map cell's tooltip says its denominator — the rolls the phenomenon could be seen on out of all ·
// one function for map A and map B / 설비 × 모델 비교 · a column head: when a roll can be read for it (the backend's seen rule).
import { describe, expect, it } from 'vitest';
import { colTipOf, denomLine, tipOf } from './eqmapBody';
import { gridTip } from './eqgridBody';
import './terms';

const cell = (seen: number, n: number) => ({ state: 'some', n, seen, hit: 2, v: 2 / Math.max(seen, 1), lo: 0.1, hi: 0.8 }) as never;

describe('the denominator (U-180 §2-2)', () => {
  it('said when some rolls could not be seen — the same words on map A and map B', () => {
    expect(denomLine(cell(5, 6))).toEqual(['볼 수 있었던 롤 5 / 전체 6 — 볼 수 없었음 1(bar 가 모자람 · 층 자료 없음)']);
    expect(denomLine(cell(6, 6))).toEqual([]);
    const a = tipOf({ id: 'EQ1' } as never, { id: 'sway' } as never, cell(5, 6));
    expect(a).toContain('볼 수 있었던 롤 5 / 전체 6 — 볼 수 없었음 1(bar 가 모자람 · 층 자료 없음)');
    const b = gridTip({ k: 'ph', ph: 'sway' } as never, { id: 'EQ1' } as never, { id: 'M1' } as never, cell(5, 6));
    expect(b).toContain(a[2]);
  });
  it('a column head: its condition where the backend has one · none for the equipment-wide ones', () => {
    expect(colTipOf({ id: 'settle' } as never)).toEqual(['초반 자리 잡기', '볼 수 있는 롤: bar 6 개 이상']);
    expect(colTipOf({ id: 'cam_flip' } as never)).toHaveLength(1);
  });
});
