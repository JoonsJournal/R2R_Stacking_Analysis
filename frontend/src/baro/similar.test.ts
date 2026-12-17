// rc9 '비슷한 것 찾기 (시험)' §1 — the band's layout (rolls joined · stops · bars ended short · the scale's top), the far order,
// the head's counts, the roll narrowing a bar press keeps, the cameras' toggle (never all off), and the kind's registration;
// §2 the neighbours' overlay toggle (three at most); §3 the boundaries among the rolls, the scale's top and the reading line;
// §4 the fake bar's layers (the cameras to the 3D's corner columns) and its height.
import { describe, expect, it } from 'vitest';
import { bandOf, chartRead, chartTop, epochSpots, farRows, headOf, mmdd, narrowRolls, nearFirst, nearLine, shapeLayers, shapeZ, signalName, SIMILAR, toggleCam, toggleNear, whenMs,
  type ChartAnswer, type Corners, type ChartRoll, type NearAnswer, type OddAnswer, type OddBar } from './similar';
import { KINDS } from './kinds';

const b = (uid: string, order: number, s: number | null, o: Partial<OddBar> = {}): OddBar =>
  ({ uid, label: uid, order, s, s_ep: s == null ? null : s / 2, r: 0.9, gap: 1, restart: order === 0, why: null, layers_off: false, status: 'valid', ...o });
const ANS: Extract<OddAnswer, { state: 'ready' }> = {
  state: 'ready', eq: 'EQ1', model: 'M1', signals: [0, 1, 2, 3, 4, 5, 6, 7], n_rolls_all: 2, n_bars: 7, n_scored: 6, over2: 2, over3: 1, over2_ep: 0, over3_ep: 0, restart2: 1, cut: null,
  rolls: [
    { roll: 'R1', t0: 't', n: 4, bars: [b('a0', 0, 1.1), b('a1', 1, 0.9), b('a2', 2, 4.2, { gap: 45, restart: true }), b('a3', 3, null, { why: '층 수 부족' })] },
    { roll: 'R2', t0: 't', n: 3, bars: [b('b0', 0, 2.5, { gap: 120 }), b('b1', 1, 1.0, { layers_off: true }), b('b2', 2, 0.8)] },
  ],
};

describe('similar §1 — band · far order · head', () => {
  it('lays the bars in order with the roll boundaries, the stops and the short bars', () => {
    const band = bandOf(ANS, 's');
    expect(band.n).toBe(7);
    expect(band.rolls).toEqual([{ at: 0, roll: 'R1' }, { at: 4, roll: 'R2' }]);
    expect(band.gaps).toEqual([{ at: 2, min: 45 }, { at: 4, min: 120 }]);
    expect(band.dots.find((d) => d.uid === 'a3')?.kind).toBe('short');
    expect(band.dots.filter((d) => d.over).map((d) => d.uid)).toEqual(['a2', 'b0']);
    expect(band.top).toBe(4.2);
    expect(bandOf(ANS, 's_ep').top).toBe(3); // (the scale reaches 3 at least)
  });
  it('puts the far bars first and counts the head', () => {
    expect(farRows(ANS, 's').map((r) => r.uid)).toEqual(['a2', 'b0', 'a0', 'b1', 'a1', 'b2']);
    expect(farRows(ANS, 's')[0].roll).toBe('R1');
    expect(headOf(ANS, 's')).toEqual({ n: 7, m: 6, a: 2, p: 33.3, b: 1, c: 2 }); // (a2 after a stop · b0 a roll's first · a3 ended short: 6 scored — the share's denominator)
  });
  it('keeps the narrowing when only a bar is pressed', () => {
    const roll = (r: string) => ({ kind: 'roll', id: `EQ1|M1|${r}` });
    expect(narrowRolls([roll('R1'), roll('R2')], [])).toEqual(['R1', 'R2']);
    expect(narrowRolls([{ kind: 'bar', id: 'a2' }], ['R1'])).toEqual(['R1']);
    expect(narrowRolls([], ['R1'])).toEqual([]);
  });
  it('turns a camera, never the last one off, and names the signals', () => {
    expect(toggleCam('1111', 1)).toBe('1011');
    expect(toggleCam('0100', 1)).toBe('0100');
    expect(signalName(0)).toBe('FP1 X');
    expect(signalName(7)).toBe('FP4 Y');
  });
  it('is a kind on the equipment tab · 비교, on while the switch is on', () => {
    const k = KINDS.get('similar');
    expect(k).toBeTruthy();
    expect(k!.ribbon).toEqual([{ tab: 'tab.eq', group: 'baro.g.compare' }]);
    expect(SIMILAR.on).toBe(true);
    expect(k!.off).toBeUndefined();
    expect(k!.takes.picks).toEqual(['eq', 'product', 'roll', 'bar']);
  });
  it('[찾기]: the nearest and the other models of the same equipment', () => {
    const row = (eq: string, model: string, times: number | null) => ({ eq, model, times, d: 1, r: 0.9, size: 1, n_rolls: 5, agree: 90 });
    const d: Extract<NearAnswer, { state: 'ready' }> = { state: 'ready', signals: [0], cross: true, me: { eq: 'EQ1', model: 'M1', why: null, floor: 0.5 },
      near: [row('EQ2', 'M1', null), row('EQ1', 'M2', 1.2), row('EQ1', 'M3', 4), row('EQ3', 'M1', 5)], left: [], missing: [] };
    expect(nearLine(d)).toEqual({ first: row('EQ1', 'M2', 1.2), sameEq: 2 });
    // (S8-21 ⑤-b: the overlay at first — the nearest three with a number, the '—' rows not taken)
    expect(nearFirst([row('EQ1', 'M2', 1.2), row('EQ1', 'M3', 4), row('EQ3', 'M1', 5), row('EQ4', 'M1', 6), row('EQ2', 'M1', null)])).toEqual(['EQ1|M2', 'EQ1|M3', 'EQ3|M1']);
    expect(nearFirst([row('EQ1', 'M2', 1.2), row('EQ2', 'M1', null)])).toEqual(['EQ1|M2']);
    expect(nearFirst([])).toEqual([]);
  });
});

describe('similar §2 · §3 — overlay toggle · chart layout', () => {
  it('[찾기]: a row in and out of the overlay, three at most (the oldest out)', () => {
    expect(toggleNear([], 'A|M')).toEqual(['A|M']);
    expect(toggleNear(['A|M', 'B|M'], 'A|M')).toEqual(['B|M']);
    expect(toggleNear(['A|M', 'B|M', 'C|M'], 'D|M')).toEqual(['B|M', 'C|M', 'D|M']);
  });
  const cr = (roll: string, day: number, times: number | null, out = false): ChartRoll =>
    ({ roll, t0: `2026-11-${String(day).padStart(2, '0')}T08`, n: 8, n_use: 8, d: times, q: null, times, out, since: null });
  const CH: Extract<ChartAnswer, { state: 'ready' }> = {
    state: 'ready', eq: 'EQ1', model: 'M1', signals: [0], mid: 0.5, limit: 2.4, limit_um: 1.2, few: false, why: null, n_out: 2, last_out: '2026-11-06T08',
    rolls: [cr('R1', 1, 1), cr('R2', 2, 0.9), cr('R3', 3, 1.1), cr('R4', 4, 1), cr('R5', 5, 3.1, true), cr('R6', 6, 3.6, true)],
    epochs: [{ at: '2026-10-20T00:00:00', source: 'epoch', how: 'detected' }, { at: '2026-11-04T12:00:00', source: 'record', how: 'maintenance' },
      { at: '2026-11-30T00:00:00', source: 'record', how: 'camera' }],
    shift: [{ at: '2026-11-04T12:00:00', n: 2 }],
  };
  it('[모양의 관리도]: a boundary sits between the rolls around it; before the first · after the last not drawn', () => {
    expect(epochSpots(CH.rolls, CH.epochs).map((e) => [e.at, e.pos])).toEqual([['2026-11-04T12:00:00', 3.5]]);
    expect(whenMs('2026-11-01T08')).toBe(whenMs('2026-11-01T08:00'));
    expect(Number.isNaN(whenMs(null))).toBe(true);
  });
  it('[모양의 관리도]: the scale reaches past the largest and the limit; the reading line', () => {
    expect(chartTop(CH)).toBeCloseTo(3.6 * 1.08);
    expect(chartTop({ ...CH, rolls: [cr('R1', 1, 1)], limit: null })).toBeCloseTo(2 * 1.08);
    expect(chartRead(CH)).toEqual({ n: 2, last: '11/06', shift: { at: '2026-11-04T12:00:00', n: 2 } });
    expect(mmdd(null)).toBe('');
  });
  it('§4 the common shape as a fake bar: one layer a cell · the cameras (TL · BL · TR · BR) to l1 ~ l4 (TL · TR · BR · BL) · the height', () => {
    const corners: Corners = Array.from({ length: 40 }, (_, k) => [[k, -k], [10 + k, 0], [20 + k, 1], [30 + k, 2]]);
    const L = shapeLayers(corners)!;
    expect(L.layer_idx).toHaveLength(40);
    expect(L.layer_idx[0]).toBe(1);
    expect(L.layer_idx[39]).toBe(40);
    expect([L.d.l1_x[5], L.d.l1_y[5]]).toEqual([5, -5]); // (TL = camera 0)
    expect(L.d.l2_x[5]).toBe(25); // (TR = camera 2)
    expect(L.d.l3_x[5]).toBe(35); // (BR = camera 3)
    expect([L.d.l4_x[5], L.d.l4_y[5]]).toEqual([15, 0]); // (BL = camera 1)
    expect(L.outlier_corner.every((x) => x === -1)).toBe(true);
    expect(shapeLayers(corners, ['TL', 'BL', 'TR', 'XX'])).toBeNull();
    expect(shapeZ(400, 40, 1.2)).toBe(10);
    expect(shapeZ(400, 40, null)).toBe(1);
    expect(shapeZ(null, 40, 1.2)).toBe(1);
  });
});
