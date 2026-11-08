// ④ t(z) profile columns in step with the coordinate mode (D2 2.3):
//   rel  (Datum 상대좌표): the engine t — points + MA + linear fit, no actual line
//   abs  (실제 좌표): the centre of the used cameras in actual coordinates as points (● odd ○ even, never one
//        line through both parities); the fit is the relative one moved by each parity's Datum (same shape);
//        with the moving average, two lines: odd solid, even dotted
//   both (둘 다): relative first; [실제 좌표 겹치기] (off by default) adds the actual values faint as two lines
//        (odd solid, even dotted) on their own scale
// The scale (s) and rotation (θ) columns are Datum-based in every mode.
import type { CoordMode } from '../store';
import { linfit, movingAvg } from './stats';

export interface PSeries {
  v: ArrayLike<number>; color: string; kind: 'points' | 'line' | 'dash' | 'dot'; faint?: boolean; own?: boolean;
}
export interface TCol { title: string; series: PSeries[]; actualLines: number; value: (i: number) => number }

export const ABS_TITLE = '실제 좌표(카메라 기준, 설치 오프셋 포함)';
export const OVERLAY_NOTE = '실제 = 카메라 기준 값 · 두 선 간격 = 홀짝 엇갈림';
export const DATUM_ONLY = 'Datum 기준(모드 무관)';

/** v on the layers of one parity, NaN on the others; with `win`, its moving average over that parity only. */
export function parityLine(v: ArrayLike<number>, z: ArrayLike<number>, odd: boolean, win: number | null): Float64Array {
  const out = new Float64Array(v.length).fill(NaN);
  const idx: number[] = [];
  for (let i = 0; i < v.length; i++) if ((z[i] % 2 === 1) === odd && Number.isFinite(v[i])) idx.push(i);
  const vals = idx.map((i) => v[i]);
  const sm = win ? movingAvg(vals, win) : vals;
  idx.forEach((i, j) => { out[i] = sm[j]; });
  return out;
}

/** Median of (a − b) over the layers of one parity (the Datum of the centre trajectory). */
function parityShift(a: ArrayLike<number>, b: ArrayLike<number>, z: ArrayLike<number>, odd: boolean): number {
  const d: number[] = [];
  for (let i = 0; i < a.length; i++) if ((z[i] % 2 === 1) === odd && Number.isFinite(a[i]) && Number.isFinite(b[i])) d.push(a[i] - b[i]);
  d.sort((p, q) => p - q);
  return d.length ? d[Math.floor(d.length / 2)] : NaN;
}

export function tColumn(mode: CoordMode, name: string, rel: ArrayLike<number>, act: ArrayLike<number> | null, z: ArrayLike<number>,
  opt: { ma: boolean; win: number; overlay: boolean; color: string; dark: string }): TCol {
  const f = linfit(z, rel);
  const fit = Float64Array.from(z, (x) => f.intercept + f.slope * x);
  const win = opt.ma ? opt.win : null;
  if (mode === 'abs' && act) {
    // the relative fit moved by each parity's Datum lies on the actual points (same shape)
    const shifted = (odd: boolean) => {
      const s = parityShift(act, rel, z, odd);
      return Float64Array.from(fit, (y, i) => ((z[i] % 2 === 1) === odd ? y + s : NaN));
    };
    const lines: PSeries[] = opt.ma ? [
      { v: parityLine(act, z, true, win), color: opt.dark, kind: 'line' },
      { v: parityLine(act, z, false, win), color: opt.dark, kind: 'dot' }] : [];
    return {
      title: `${name} · 실제 좌표`, actualLines: lines.length, value: (i) => act[i],
      series: [{ v: act, color: opt.color, kind: 'points' }, ...lines,
        { v: shifted(true), color: opt.dark, kind: 'dash' }, { v: shifted(false), color: opt.dark, kind: 'dash' }],
    };
  }
  const over: PSeries[] = mode === 'both' && act && opt.overlay ? [
    { v: parityLine(act, z, true, win), color: opt.dark, kind: 'line', faint: true, own: true },
    { v: parityLine(act, z, false, win), color: opt.dark, kind: 'dot', faint: true, own: true }] : [];
  return {
    title: name, actualLines: over.length, value: (i) => rel[i],
    series: [{ v: rel, color: opt.color, kind: 'points' }, ...(opt.ma ? [{ v: movingAvg(rel, opt.win), color: opt.dark, kind: 'line' } as PSeries] : []),
      { v: fit, color: opt.dark, kind: 'dash' }, ...over],
  };
}
