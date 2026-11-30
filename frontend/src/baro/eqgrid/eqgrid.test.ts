// 7단계 차례 1 걸음 3-2 — the grid's pure parts (S7_차례1_걸음3_걸음0 §2): the five states' looks (short is hatched with its
// count — never a grey fill; trend paler; 'k / n' only on a big cell) and the order · hiding · finding of lines.
import { describe, expect, it } from 'vitest';
import { floor, FLOOR, FLOOR_LIGHT, labelOn, look, seq, TREND_ALPHA, ZERO } from './ramp';
import { arrange, VIEW0 } from './order';
import type { GridData } from './types';

describe('the cell looks', () => {
  it('none · pending · short · zero · some · trend', () => {
    expect(look(undefined, 0, 1, 40)).toMatchObject({ fill: null, hatch: false, dashed: false });
    expect(look({ state: 'pending', n: 4 }, 0, 1, 40)).toMatchObject({ fill: null, dashed: true });
    const s = look({ state: 'short', n: 2, seen: 2, hit: 1 }, 0, 1, 40);
    expect(s).toMatchObject({ fill: null, hatch: true, label: '2' }); // (no grey fill — hatched with the count)
    expect(look({ state: 'zero', n: 5, seen: 5, hit: 0, v: 0 }, 0, 1, 40).fill).toBe(ZERO()); // (a neutral tint off the paper — S7-30 §2 ②)
    expect(ZERO()).not.toBe(seq(0, 0, 1));
    expect(look({ state: 'some', n: 10, seen: 10, hit: 1, v: 0.1 }, 0, 1, 40).fill).toBe(seq(floor() + (1 - floor()) * 0.1, 0, 1)); // (10 % starts up the ramp)
    expect(floor()).toBe(FLOOR_LIGHT); expect(FLOOR_LIGHT).toBeGreaterThan(FLOOR); // (light paper: further up — S7-31 §1 ② · measured 1.76 : 1 against zero)
    const big = look({ state: 'some', n: 12, seen: 12, hit: 9, v: 0.75 }, 0, 1, 40);
    expect(big).toMatchObject({ fill: seq(floor() + (1 - floor()) * 0.75, 0, 1), alpha: 1, label: '9 / 12' });
    expect(look({ state: 'some', n: 12, seen: 12, hit: 9, v: 0.75 }, 0, 1, 20).label).toBeNull(); // (a small cell: no words)
    expect(look({ state: 'some', n: 4, seen: 4, hit: 2, v: 0.5, trend: true }, 0, 1, 40).alpha).toBe(TREND_ALPHA);
    expect(seq(0, 0, 1)).not.toBe(seq(1, 0, 1));
    expect(labelOn('rgb(250,220,180)', 'x')).toBe('#1C1F24'); // (a light fill: dark words)
    expect(labelOn('rgb(40,20,10)', 'x')).toBe('#E8EBEF');
    expect(labelOn(null, 'x')).toBe('x');
  });
});

describe('the lines', () => {
  const d: GridData = {
    rows: [{ id: 'EQ02', n: 9, v: 0.1 }, { id: 'EQ01', n: 3, v: 0.6 }, { id: 'EQ03', n: 0, v: null }, { id: 'EQ04', n: 2, v: null }],
    cols: [{ id: 'M2', n: 5, v: 0.2 }, { id: 'M1', n: 9, v: 0.4 }],
    cells: { 'EQ02|M1': { state: 'some', n: 9, seen: 9, hit: 1, v: 0.11 }, 'EQ01|M1': { state: 'some', n: 3, seen: 3, hit: 2, v: 0.6 },
      'EQ02|M2': { state: 'zero', n: 5, seen: 5, hit: 0, v: 0 }, 'EQ04|M2': { state: 'short', n: 2, seen: 2, hit: 0 } },
  };
  it('order by name · bad first · roll count', () => {
    expect(arrange(d, { ...VIEW0, keepCols: true }).cols.map((c) => c.id)).toEqual(['M2', 'M1']); // (keepCols: the answer's order — map A)
    expect(arrange(d, VIEW0).cols.map((c) => c.id)).toEqual(['M1', 'M2']);
    expect(arrange(d, VIEW0).rows.map((r) => r.id)).toEqual(['EQ01', 'EQ02', 'EQ04']); // (EQ03 — no cell — hidden at first)
    expect(arrange(d, { ...VIEW0, order: 'bad' }).rows.map((r) => r.id)).toEqual(['EQ01', 'EQ02', 'EQ04']);
    expect(arrange(d, { ...VIEW0, order: 'n' }).rows.map((r) => r.id)).toEqual(['EQ02', 'EQ01', 'EQ04']);
    expect(arrange(d, { ...VIEW0, order: 'n' }).cols.map((c) => c.id)).toEqual(['M1', 'M2']);
  });
  it('hide the empty (on) · the short (option) · find', () => {
    expect(arrange(d, { ...VIEW0, hideEmpty: false }).rows.map((r) => r.id)).toContain('EQ03');
    expect(arrange(d, { ...VIEW0, hideShort: true }).rows.map((r) => r.id)).toEqual(['EQ01', 'EQ02']); // (EQ04: short only)
    expect(arrange(d, { ...VIEW0, find: 'q02' }).rows.map((r) => r.id)).toEqual(['EQ02']);
    expect(arrange(d, { ...VIEW0, find: 'm2' }).cols.map((c) => c.id)).toEqual(['M2']);
  });
});
