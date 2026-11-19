import { describe, expect, it } from 'vitest';
import type { TrendSegment } from '../api';
import { chooseSeg, overlapping, releaseSeg, segmentColours, segStyle, stepSeg } from './trend';

const seg = (metric: string, k0: number, k1: number, cls: string, slope = 1): TrendSegment => ({
  metric, k_start: k0, k_end: k1, slope_um_per_100: slope, delta_um: slope, direction: Math.sign(slope), t_hac: 4, ci_low: 0, ci_high: 1,
  class: cls, fit_start: 0, fit_end: 1, margin_pp: null, index_share: null, cam_vectors: [], pattern: 'translation', pattern_cam: null,
});

describe('trend rail (T2 · T3 · T5)', () => {
  it('draws flat thin grey, trends thicker with the slope, weak ones only when asked', () => {
    expect(segStyle(seg('tilt_md', 1, 50, 'flat'), false)).toMatchObject({ width: 1.5, caps: false });
    const a = segStyle(seg('tilt_md', 1, 50, 'up', 0.5), false)!, b = segStyle(seg('tilt_md', 1, 50, 'up', 5), false)!;
    expect(a.width).toBeCloseTo(2.5 + 3 * 0.25);
    expect(b.width).toBe(5.5);
    expect(segStyle(seg('scale', 1, 50, 'down', -1), false)!.color).not.toBe(a.color);
    expect(segStyle(seg('tilt_md', 1, 50, 'weak_up'), false)).toMatchObject({ hidden: true, width: 1 }); // a thin grey line, no gap
    expect(segStyle(seg('tilt_md', 1, 50, 'weak_up'), true)!.opacity).toBeLessThan(1);
    expect(segStyle(seg('jitter', 1, 50, 'jitter_up'), false)).toMatchObject({ width: 5, dash: '3 2' });
  });
  it('choosing sets the range display and letting go gives the previous one back', () => {
    const z = Array.from({ length: 100 }, (_, i) => i + 1);
    const c = chooseSeg(seg('tilt_md', 41, 90, 'up'), z, { sectionMode: 'full', layerRange: [0, 99], selSeg: null });
    expect(c.sectionMode).toBe('range');
    expect(c.layerRange).toEqual([40, 89]);
    const c2 = chooseSeg(seg('scale', 10, 20, 'down'), z, { sectionMode: 'range', layerRange: [40, 89], selSeg: c.selSeg });
    expect(c2.selSeg.prev).toEqual({ sectionMode: 'full', layerRange: [0, 99] }); // the display before the first choice
    expect(releaseSeg(c2.selSeg)).toEqual({ selSeg: null, sectionMode: 'full', layerRange: [0, 99] });
  });
  it('lists the other lanes over the same layers (≥ 50 %) and steps through the trends', () => {
    const all = [seg('tilt_md', 41, 90, 'up'), seg('tilt_cd', 60, 120, 'down'), seg('scale', 85, 140, 'up'), seg('twist', 1, 120, 'flat')];
    expect(overlapping(all, { metric: 'tilt_md', k0: 41, k1: 90 }).map((s) => s.metric)).toEqual(['tilt_cd']);
    expect(stepSeg(all, -Infinity, 1)!.metric).toBe('tilt_md');
    expect(stepSeg(all, 41, 1)!.metric).toBe('tilt_cd');
    expect(stepSeg(all, 60, -1)!.metric).toBe('tilt_md');
  });
  it('colours one lane per segment, flat grey', () => {
    const z = [1, 2, 3, 4, 5, 6];
    const { colour, legend } = segmentColours([seg('tilt_md', 1, 2, 'flat'), seg('tilt_md', 3, 6, 'up')], 'tilt_md', z);
    expect(legend).toHaveLength(1);
    expect(colour[0]).toBe(colour[1]);
    expect(colour[2]).toBe(legend[0].color);
  });
});
