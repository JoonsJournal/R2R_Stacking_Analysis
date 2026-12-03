import { describe, expect, it } from 'vitest';
import type { FpLayers } from '../api';
import { alignCams } from './fpLayersAlign';

const bar = (uid: string, channels: string[] | undefined, base: number) => {
  const names = channels ?? ['FP1', 'FP2', 'FP3', 'FP4'];
  const v = (k: number) => names.map((n) => [base + k + Number(n.slice(2)), base + k + Number(n.slice(2)) + 0.5]);
  return { uid, label: uid, roll: 'R', ng: false, t0: null, t1: null, layer: [1, 2], odd: [true, false], raw: [v(0), v(1)], actual: [v(0), v(1)], rel: [v(0), v(1)],
    datum_odd: v(0), datum_even: v(0), ...(channels ? { channels } : {}) };
};
const cams = ['FP1', 'FP2', 'FP3', 'FP4'].map((name) => ({ name, corner: null, xy: [0, 0] as [number, number] }));

describe('alignCams (검토 S7-85b §2-3)', () => {
  it('a bar in the same order — the answer as it is', () => {
    const d = { equip_id: 'E', product: 'P', rolls: ['R'], cams, bars: [bar('a', ['FP1', 'FP2', 'FP3', 'FP4'], 0)] } as unknown as FpLayers;
    expect(alignCams(d)).toBe(d);
  });
  it('a reordered bar reads by name · a bar without a camera has null there', () => {
    const d = { equip_id: 'E', product: 'P', rolls: ['R'], cams, bars: [bar('a', ['FP1', 'FP2', 'FP3', 'FP4'], 0), bar('r', ['FP2', 'FP1', 'FP4', 'FP3'], 10), bar('m', ['FP1', 'FP2', 'FP3'], 20)] } as unknown as FpLayers;
    const out = alignCams(d);
    expect(out.bars[1].actual[0].map((p) => p[0])).toEqual([11, 12, 13, 14]);
    expect(out.bars[2].actual[1][3]).toEqual([null, null]);
    expect(out.bars[2].datum_odd[3]).toEqual([null, null]);
    expect(out.bars[0]).toBe(d.bars[0]);
  });
  it('an older answer without per-bar names — as it is', () => {
    const d = { equip_id: 'E', product: 'P', rolls: ['R'], cams, bars: [bar('a', undefined, 0)] } as unknown as FpLayers;
    expect(alignCams(d)).toBe(d);
  });
});
