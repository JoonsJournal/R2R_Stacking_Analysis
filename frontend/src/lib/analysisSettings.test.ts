import { describe, expect, it } from 'vitest';
import { badges, initialSetting, STICKY_SETTINGS } from './analysisSettings';
import { colorValues } from './colors';
import { limitsFor, rangeScale } from './matrixColor';
import { keepMask, keptFit } from './profileSeries';
import type { LayerSeries } from '../api';

describe('one way to keep the analysis settings (#16)', () => {
  it('URL key, then the older keys, then the default', () => {
    expect(initialSetting('parity', '?parity=odd&mode=even')).toBe('odd');
    expect(initialSetting('parity', '?mode=even')).toBe('even'); // ④ before
    expect(initialSetting('parity', '?hm_m=odd')).toBe('odd'); // ③ heatmap before
    expect(initialSetting('range', '?hm_r=fixed')).toBe('fixed');
    expect(initialSetting('parity', '?parity=bogus')).toBe('all');
    expect(initialSetting('section', '')).toBe('full');
  });
  it('parity, coord, OFF and the colour range follow links; the section does not', () => {
    expect(STICKY_SETTINGS).toEqual(['parity', 'ghost', 'coord', 'off', 'range', 'az', 'fpmode', 'fpoff', 'hidden']);
  });
});

describe('badges from the settings (D5)', () => {
  const st = { parity: 'all' as const, coord: 'rel', offMode: 'est', rangeMode: 'auto' as const };
  it('Datum N=20 always, the rest only when set and where they act', () => {
    expect(badges('timeline', st).map((b) => b.text)).toEqual(['Datum N=20']);
    expect(badges('bar', { ...st, parity: 'odd', coord: 'abs', offMode: 'zero', rangeMode: 'fixed' }, { off: true }).map((b) => b.text))
      .toEqual(['Datum N=20', '홀수층만', '실제 좌표', 'OFF 0,0', '색 범위 고정']);
    expect(badges('matrix', { ...st, parity: 'odd' }).map((b) => b.key)).toEqual(['datum']); // the matrix has no parity view
    expect(badges('bar', { ...st, offMode: 'zero' }).map((b) => b.key)).toEqual(['datum']); // no OFF camera on this bar
  });
});

describe('parity view (#10): fits on that parity only', () => {
  it('keepMask / keptFit', () => {
    const odd = [true, false, true, false, true, false];
    expect(keepMask(odd, 'all')).toBeNull();
    expect(keepMask(odd, 'even')).toEqual([false, true, false, true, false, true]);
    const z = [1, 2, 3, 4, 5, 6], v = [1, 100, 3, 100, 5, 100]; // the even layers far off
    const f = keptFit(z, v, keepMask(odd, 'odd'), 1);
    expect(Array.from(f).filter(Number.isFinite)).toEqual([1, 3, 5]);
    expect(Number.isNaN(f[1])).toBe(true);
  });
});

describe('one display table (#11)', () => {
  it('the ③ matrix fixed range and ②: the table; diverging symmetric; inverted when lower is worse', () => {
    expect(limitsFor('Scale')?.fixed).toEqual([-5, 5]); // µm (v0.6)
    expect(rangeScale('Tilt', 'sequential', 'fixed', { auto: [0, 3], all: [0, 9] }, false)).toMatchObject({ lo: 0, hi: 15 });
    expect(rangeScale('Tilt_MD', 'diverging', 'fixed', { auto: null, all: null }, false)).toMatchObject({ lo: -15, hi: 15 });
    expect(rangeScale('Tilt', 'sequential', 'all', { auto: [0, 3], all: [0, 9] }, false)).toMatchObject({ lo: 0, hi: 9 });
    expect(rangeScale('Overlap', 'sequential', 'fixed', { auto: null, all: null }, true)).toMatchObject({ lo: 0, hi: 12.5, invert: true });
  });
  it('④ 3D colour: fixed = the layer table (Δ̄ ±5 µm, as the ③ layer heatmap), labelled as a moving average (#12)', () => {
    const n = 50;
    const L = { layer_idx: Array.from({ length: n }, (_, i) => i + 1), dx: Array(n).fill(10), dy: Array(n).fill(30), rot: Array(n).fill(0),
      tx: Array(n).fill(0), ty: Array(n).fill(0), residual: Array(n).fill(0) } as unknown as LayerSeries;
    expect(colorValues(L, 's', 31, 'fixed').vmax).toBe(5);
    expect(colorValues(L, 's', 31, 'auto').vmax).toBeCloseTo(20, 6);
    expect(colorValues(L, 's', 31).label).toBe('간격 변화 Δ̄ (31층 이동평균)');
  });
});
