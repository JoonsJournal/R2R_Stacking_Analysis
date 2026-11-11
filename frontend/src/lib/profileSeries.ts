// ④ t(z) profile columns in step with the coordinate mode (D2 2.3):
//   rel  (Datum 상대좌표): the engine t — points + MA + linear fit, no actual line
//   abs  (실제 좌표): the centre of the used cameras in actual coordinates as points (● odd ○ even, never one
//        line through both parities); the fit is the relative one moved by each parity's Datum (same shape);
//        with the moving average, two lines: odd solid, even dotted
//   both (둘 다): relative first; [실제 좌표 겹치기] (off by default) adds the actual values faint as two lines
//        (odd solid, even dotted) on their own scale
// The scale (s) and rotation (θ) columns are Datum-based in every mode.
import type { CoordMode } from '../store';
import { linfit, movingAvg, quadfit } from './stats';

export interface PSeries {
  v: ArrayLike<number>; color: string; kind: 'points' | 'line' | 'dash' | 'dot'; faint?: boolean; own?: boolean;
}
export interface TCol { title: string; series: PSeries[]; actualLines: number; value: (i: number) => number }

export const ABS_TITLE = '실제 좌표(카메라 기준, 설치 오프셋 포함)';
export const OVERLAY_NOTE = '실제 = 카메라 기준 값 · 두 선 간격 = 홀짝 엇갈림';
export const DATUM_ONLY = 'Datum 기준(모드 무관)';

/** v on the layers of one parity (`isOdd` = the odd column, D4), NaN on the others; with `win`, its moving
 *  average over that parity only. */
export function parityLine(v: ArrayLike<number>, isOdd: ArrayLike<boolean>, odd: boolean, win: number | null): Float64Array {
  const out = new Float64Array(v.length).fill(NaN);
  const idx: number[] = [];
  for (let i = 0; i < v.length; i++) if (isOdd[i] === odd && Number.isFinite(v[i])) idx.push(i);
  const vals = idx.map((i) => v[i]);
  const sm = win ? movingAvg(vals, win) : vals;
  idx.forEach((i, j) => { out[i] = sm[j]; });
  return out;
}

/** Mean of (a − b) over the layers of one parity — the Datum of the centre trajectory (the same statistic
 *  as the Datum itself, a mean). */
export function parityShift(a: ArrayLike<number>, b: ArrayLike<number>, isOdd: ArrayLike<boolean>, odd: boolean): number {
  let s = 0, n = 0;
  for (let i = 0; i < a.length; i++) if (isOdd[i] === odd && Number.isFinite(a[i]) && Number.isFinite(b[i])) { s += a[i] - b[i]; n++; }
  return n ? s / n : NaN;
}

/** Parity view (#10): the layers of the chosen parity (null = all layers). */
export function keepMask(isOdd: ArrayLike<boolean>, parity: 'all' | 'odd' | 'even'): boolean[] | null {
  return parity === 'all' ? null : Array.from(isOdd, (o) => (parity === 'odd' ? o : !o));
}

/** Polynomial fit (degree 1 or 2, x centred on `zc`) over the kept layers, evaluated there; NaN elsewhere. */
export function keptFit(z: ArrayLike<number>, v: ArrayLike<number>, keep: boolean[] | null, deg: 1 | 2, zc = 0): Float64Array {
  const idx = Array.from(z, (_, i) => i).filter((i) => (!keep || keep[i]) && Number.isFinite(v[i]));
  const out = new Float64Array(z.length).fill(NaN);
  if (idx.length < deg + 1) return out;
  const x = idx.map((i) => z[i] - zc), y = idx.map((i) => v[i]);
  if (deg === 1) {
    const f = linfit(x, y);
    idx.forEach((i) => { out[i] = f.intercept + f.slope * (z[i] - zc); });
  } else {
    const q = quadfit(x, y);
    idx.forEach((i) => { const t = z[i] - zc; out[i] = q[0] + q[1] * t + q[2] * t * t; });
  }
  return out;
}

/** Moving average over the kept layers only (all layers when keep is null); NaN elsewhere. */
export function keptMA(v: ArrayLike<number>, keep: boolean[] | null, win: number): Float64Array {
  if (!keep) return movingAvg(v, win);
  return parityLine(v, keep, true, win);
}

/** Index of the first layer of a parity (−1 when none). */
function isOddIndex(isOdd: ArrayLike<boolean>, odd: boolean): number {
  for (let i = 0; i < isOdd.length; i++) if (isOdd[i] === odd) return i;
  return -1;
}

export function tColumn(mode: CoordMode, name: string, rel: ArrayLike<number>, act: ArrayLike<number> | null, z: ArrayLike<number>,
  isOdd: ArrayLike<boolean>, opt: { ma: boolean; win: number; overlay: boolean; color: string; dark: string; keep?: boolean[] | null }): TCol {
  const keep = opt.keep ?? null;
  const fit = keptFit(z, rel, keep, 1);
  const win = opt.ma ? opt.win : null;
  // the parities drawn as lines: both, or the chosen one of the parity view
  const both = (mk: (odd: boolean) => PSeries): PSeries[] => [true, false].filter((o) => !keep || keep[isOddIndex(isOdd, o)]).map(mk);
  if (mode === 'abs' && act) {
    // the relative fit moved by each parity's Datum lies on the actual points (same shape)
    const shifted = (odd: boolean) => {
      const s = parityShift(act, rel, isOdd, odd);
      return Float64Array.from(fit, (y, i) => (isOdd[i] === odd ? y + s : NaN));
    };
    const lines: PSeries[] = opt.ma ? both((o) => ({ v: parityLine(act, isOdd, o, win), color: opt.dark, kind: o ? 'line' : 'dot' })) : [];
    return {
      title: `${name} · 실제 좌표`, actualLines: lines.length, value: (i) => act[i],
      series: [{ v: act, color: opt.color, kind: 'points' }, ...lines, ...both((o) => ({ v: shifted(o), color: opt.dark, kind: 'dash' }))],
    };
  }
  const over: PSeries[] = mode === 'both' && act && opt.overlay
    ? both((o) => ({ v: parityLine(act, isOdd, o, win), color: opt.dark, kind: o ? 'line' : 'dot', faint: true, own: true })) : [];
  return {
    title: name, actualLines: over.length, value: (i) => rel[i],
    series: [{ v: rel, color: opt.color, kind: 'points' }, ...(opt.ma ? [{ v: keptMA(rel, keep, opt.win), color: opt.dark, kind: 'line' } as PSeries] : []),
      { v: fit, color: opt.dark, kind: 'dash' }, ...over],
  };
}
