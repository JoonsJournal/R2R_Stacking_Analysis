import { describe, expect, it } from 'vitest';
import type { CamSeries, LayerSeries, Nominal } from '../api';
import { offCornerIdx, offDisplay, parseOff } from './camoff';

const nom = {
  corners: [{ channel: 'FP1', corner: 'TL' }, { channel: 'FP3', corner: 'TR' }, { channel: 'FP4', corner: 'BR' }, { channel: 'FP2', corner: 'BL' }],
  cameras: { points: [{ channel: 'FP2', off: true }, { channel: 'FP1', off: false }] },
} as unknown as Nominal;
const L = { layer_idx: [1, 2], d: { l1_x: [1, 2], l1_y: [3, 4], l4_x: [0.5, 0.6], l4_y: [0.7, 0.8] } } as unknown as LayerSeries;
const cams = { points: [{ channel: 'FP2', off: true, x: [4000, -6000], y: [200, null] }] } as unknown as CamSeries;

describe('camera OFF display', () => {
  it('finds the OFF corner and parses the mode', () => {
    expect(offCornerIdx(nom)).toEqual([3]);
    expect(['est', 'zero', 'raw', 'x'].map(parseOff)).toEqual(['est', 'zero', 'raw', null]);
  });
  it('추정 keeps the engine estimate; 0,0 puts the corner at its design position; 실제값 at the DB value (true scale)', () => {
    expect(offDisplay(L, nom, cams, 'est', 200)).toBe(L);
    const z = offDisplay(L, nom, cams, 'zero', 200);
    expect(z.d.l4_x).toEqual([0, 0]);
    expect(z.d.l1_x).toEqual([1, 2]); // other corners untouched
    const r = offDisplay(L, nom, cams, 'raw', 200);
    expect(r.d.l4_x.map((v) => v * 200)).toEqual([4000, -6000]); // arm + X · d = arm + DB value
    expect(r.d.l4_y).toEqual([1, 0]);
  });
});
