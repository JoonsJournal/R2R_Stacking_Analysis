import { describe, expect, it } from 'vitest';
import { type AxisBar, axisBars, makeAxis } from './barAxis';

const b = (uid: string, roll: string, n: number, start: string): AxisBar => ({ uid, label: uid, roll_id: roll, n_layers: n, start, ng: false, restart: false });
const all = [b('r2b1', 'R2', 100, '2026-11-02T10:00'), b('r1b2', 'R1', 300, '2026-11-02T09:30'), b('r1b1', 'R1', 100, '2026-11-02T09:00'), b('x', 'R9', 50, '2026-11-01')];

describe('the common bar axis (RC5 4)', () => {
  it('the chosen rolls in stacking order', () => {
    expect(axisBars(all, ['R2', 'R1']).map((x) => x.uid)).toEqual(['r1b1', 'r1b2', 'r2b1']);
  });
  it('a bar restarted in segments is one bar: its valid segment', () => {
    const segs = [{ ...b('E|P|T1|Bar3|S1', 'R1', 97, '2026-11-02T09:00'), ng: true }, b('E|P|T1|Bar3|S2', 'R1', 400, '2026-11-02T09:03')];
    expect(axisBars(segs, ['R1']).map((x) => x.uid)).toEqual(['E|P|T1|Bar3|S2']);
  });
  it('layer-proportional and equal widths fill the plot; u ↔ x round trip', () => {
    const bars = axisBars(all, ['R1', 'R2']);
    const p = makeAxis(bars, 'layers', 500, null);
    expect(p.slot('r1b1')).toEqual([0, 100]);
    expect(p.slot('r1b2')).toEqual([100, 400]);
    expect(p.slot('r2b1')![1]).toBeCloseTo(500);
    const e = makeAxis(bars, 'equal', 300, null);
    expect(e.slot('r1b2')).toEqual([100, 200]);
    expect(p.u(p.x(1.25))).toBeCloseTo(1.25);
  });
  it('a zoom shows the u range across the plot', () => {
    const bars = axisBars(all, ['R1', 'R2']);
    const z = makeAxis(bars, 'equal', 300, [1, 2]);
    expect(z.slot('r1b2')).toEqual([0, 300]);
    expect(z.slot('x')).toBeNull();
  });
});
