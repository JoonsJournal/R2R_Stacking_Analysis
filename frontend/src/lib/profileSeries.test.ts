import { describe, expect, it } from 'vitest';
import { parityLine, tColumn } from './profileSeries';

// 6 layers: relative t and actual = relative + Datum (odd 300, even 1767: a 1467 µm stagger)
const z = [1, 2, 3, 4, 5, 6];
const zo = z.map((v) => v % 2 === 1); // the odd column
const rel = [0.1, -0.2, 0.3, 0.0, 0.5, -0.1];
const act = rel.map((v, i) => v + (z[i] % 2 ? 300 : 1767));
const o = { ma: false, win: 3, overlay: false, color: '#c', dark: '#d' };
const lines = (c: ReturnType<typeof tColumn>) => c.series.filter((s) => s.kind === 'line' || s.kind === 'dot').length;

describe('t(z) columns follow the coordinate mode', () => {
  it('Datum 상대좌표: the relative values, no actual line', () => {
    const c = tColumn('rel', 't_x (MD)', rel, act, z, zo, o);
    expect(c.value(2)).toBe(0.3);
    expect(c.actualLines).toBe(0);
    expect(lines(c)).toBe(0);
  });
  it('실제 좌표: actual points (no line through both parities), fit moved per parity onto them; MA = odd + even lines', () => {
    const c = tColumn('abs', 't_x (MD)', rel, act, z, zo, o);
    expect(c.title).toBe('t_x (MD) · 실제 좌표');
    expect(c.value(1)).toBeCloseTo(1766.8);
    expect(c.actualLines).toBe(0);
    expect(c.series[0].kind).toBe('points');
    const [odd, even] = c.series.filter((s) => s.kind === 'dash');
    expect(odd.v[0]).toBeGreaterThan(299); expect(Number.isNaN(odd.v[1])).toBe(true);
    expect(even.v[1]).toBeGreaterThan(1766); expect(Number.isNaN(even.v[0])).toBe(true);
    const m = tColumn('abs', 't_x (MD)', rel, act, z, zo, { ...o, ma: true });
    expect(m.actualLines).toBe(2);
    expect(m.series.filter((s) => s.kind === 'line').length).toBe(1);
    expect(m.series.filter((s) => s.kind === 'dot').length).toBe(1);
  });
  it('둘 다: relative first; the overlay adds 0 → 2 faint lines (odd solid, even dotted) on their own scale', () => {
    expect(tColumn('both', 't_x', rel, act, z, zo, o).actualLines).toBe(0);
    const c = tColumn('both', 't_x', rel, act, z, zo, { ...o, overlay: true });
    expect(c.value(0)).toBe(0.1);
    expect(c.actualLines).toBe(2);
    expect(c.series.filter((s) => s.own).map((s) => s.kind)).toEqual(['line', 'dot']);
    expect(tColumn('rel', 't_x', rel, act, z, zo, { ...o, overlay: true }).actualLines).toBe(0); // the box is 둘 다 only
  });
  it('the moving average applies to the actual lines too, per parity', () => {
    const odd = parityLine(act, zo, true, 3);
    expect(odd[0]).toBeCloseTo((act[0] + act[2]) / 2); // window 3 at the end of the odd sub-series
    expect(Number.isNaN(odd[1])).toBe(true);
  });
});
