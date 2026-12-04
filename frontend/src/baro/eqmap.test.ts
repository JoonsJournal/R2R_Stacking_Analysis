// 7단계 차례 1 걸음 3-3 — 현상 지도 A (S7_차례1_걸음0 §5 · §8): its options → the grid's view · the tooltip's lines for each
// state (Wilson interval · 'trend' · short never a share) · its level row is the stage's s7.A (D · F · E+ · P; equipment ≥ 2)
// · every phenomenon has its head and full name · the kind takes equipment (a data set down · a model up).
import { describe, expect, it } from 'vitest';
import './terms';
import { t } from '../core/terms';
import { KINDS } from './kinds';
import { cellOf, kindRows, KIND_LEVEL } from './levels';
import { PHENOMENA, tipOf } from './eqmapBody';
import { EQMAP_OPTIONS, viewOf } from './eqmapOptions';

const picked = (level: string, eq = 1, model = 1) => ({ level, n: { eq, model, roll: 0, bar: 0 }, empty: false }) as never;

describe('현상 지도 A', () => {
  it('options → the grid view (unknown → the first · empty lines hidden at first)', () => {
    expect(viewOf({})).toEqual({ order: 'name', hideEmpty: true, hideShort: false, find: '', keepCols: true });
    expect(viewOf({ order: 'bad', hideEmpty: false, hideShort: true })).toEqual({ order: 'bad', hideEmpty: false, hideShort: true, find: '', keepCols: true });
    expect(viewOf({ order: 'x' }).order).toBe('name');
    expect(EQMAP_OPTIONS.every((o) => o.calc === false)).toBe(true); // (none asks the server again)
  });
  it('the tooltip: a share with its interval · short says its count, never a share · trend said', () => {
    const row = { id: 'EQ01' }, col = { id: 'settle' };
    const some = tipOf(row, col, { state: 'some', n: 12, seen: 10, hit: 3, v: 0.3, lo: 0.108, hi: 0.603 });
    expect(some[0]).toBe('EQ01 · 초반 자리 잡기');
    expect(some[1]).toBe('나온 롤 3 / 볼 수 있던 롤 10 = 30 %');
    expect(some[2]).toBe('볼 수 있었던 롤 10 / 전체 12 — 볼 수 없었음 2(bar 가 모자람 · 층 자료 없음)'); // (U-180 §2-2: the denominator)
    expect(some[3]).toBe('95 % 구간 10.8 % ~ 60.3 % · 롤 12개');
    const short = tipOf(row, col, { state: 'short', n: 4, seen: 2, hit: 1 });
    expect(short.join(' ')).toContain('표본 모자람');
    expect(short.join(' ')).not.toContain('%');
    const tr = tipOf(row, col, { state: 'some', n: 4, seen: 4, hit: 1, v: 0.25, trend: true });
    expect(tr[tr.length - 1]).toContain('경향만');
    expect(tipOf(row, col, { state: 'pending', n: 5 })[1]).toContain('아직');
  });
  it('every phenomenon has a head and a full name', () => {
    for (const p of PHENOMENA) {
      expect(t(`baro.eqmap.head.${p}`)).not.toBe(`baro.eqmap.head.${p}`);
      expect(t(`baro.eqmap.ph.${p}`)).not.toBe(`baro.eqmap.ph.${p}`);
    }
  });
  it('its level row is s7.A — an equipment alone is off with why, two or more open', () => {
    expect(KIND_LEVEL.eqmap).toBe('s7.A');
    const row = kindRows(KINDS.list).find((r) => r.id === 'eqmap')!;
    expect(row).toBeTruthy();
    expect(cellOf(row, picked('D')).cell).toBe('open');
    expect(cellOf(row, picked('E+', 2)).cell).toBe('open');
    expect(cellOf(row, picked('R1')).cell).toBe('none');
    expect(cellOf(row, picked('B')).cell).toBe('none');
  });
  it('the kind takes equipment: a data set down, a model up (a mark)', () => {
    const k = KINDS.list.find((x) => x.id === 'eqmap')!;
    expect(k.takes).toMatchObject({ unit: 'eq', way: 'pool', fit: 'both', mark: ['product'], empty: 'root' }); // (D — S7-29 §3)
    expect(k.takes.picks).toEqual(['dataset', 'eq', 'product']);
    expect(k.done).toBe(true); // (차례 1 끝 — S7-34 §1: 켬)
  });
});
