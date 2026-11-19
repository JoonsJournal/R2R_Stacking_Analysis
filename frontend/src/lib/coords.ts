// ④ coordinate display modes (D2 2.3). Only how coordinates are shown changes; rotation, scale, shear
// and every shape index are always computed from the Datum (actual coordinates carry the camera
// alignment error, so they mean nothing by themselves).
//   rel  (Datum 상대값, default): d = corrected − Datum of the layer's parity
//   abs  (보정값): the FP value from the DB / file after the zigzag correction and cleaning (camera image centre,
//        camera offset included) — RC5 3 names: 측정값 · 보정값 · Datum 상대값
//   both (둘 다)
import type { CamPoint, CamSeries } from '../api';
import type { CoordMode } from '../store';
import type { ParityOffset } from './geometry';
import type { Pt } from './stats';

export const COORD_MODES: [CoordMode, string, string][] = [  // (RC5 3: in the order 보정값 · Datum 상대값; "둘 다" last)
  ['abs', '보정값', '보정값 (Corrected) — 측정값에서 엇갈림 보정과 측정 의심 정리를 거친 값. 카메라 이미지 중심 기준, 카메라 설치 오프셋 포함. 지수·회전·배율은 모드와 무관하게 항상 Datum 기준'],
  ['rel', 'Datum 상대값', 'Datum 상대값 (Datum-relative) — d = 보정값 − Datum(그 층 홀짝의 처음 20층 평균). 지수·회전·배율은 모드와 무관하게 항상 Datum 기준'],
  ['both', '둘 다', '보정값 + Datum 상대값 — 보정값·Datum·변위 d 를 모두 표시. 지수·회전·배율은 모드와 무관하게 항상 Datum 기준'],
];

export function parseCoord(s: string): CoordMode | null {
  return s === 'rel' || s === 'abs' || s === 'both' ? s : null;
}

/** Which columns of the camera table are emphasised. */
export function strongCols(mode: CoordMode): { actual: boolean; datum: boolean; d: boolean } {
  return mode === 'rel' ? { actual: false, datum: false, d: true }
    : mode === 'abs' ? { actual: true, datum: false, d: false } : { actual: true, datum: true, d: true };
}

type Num = number | null;
const pair = (a: Num | undefined, b: Num | undefined): [number, number] | null =>
  a == null || b == null ? null : [a, b];

export interface CamRow {
  channel: string; corner: CamPoint['corner']; actual: [number, number] | null; datum: [number, number] | null;
  d: [number, number] | null; lCalc: Num; wCalc: Num; off: boolean; // off: OFF for the bar — actual only
}

/** The camera table of shown layer k (odd = its parity: the Datum of that parity). */
export function camRows(c: CamSeries, k: number, odd: boolean): CamRow[] {
  return c.points.map((p) => {
    const dat = odd ? p.datum_odd : p.datum_even;
    return {
      channel: p.channel, corner: p.corner, actual: pair(p.x[k], p.y[k]), datum: pair(dat[0], dat[1]),
      d: pair(p.dx[k], p.dy[k]), lCalc: p.l_pct?.[k] ?? null, wCalc: p.w_pct?.[k] ?? null, off: !!p.off,
    };
  });
}

/** Centre of the used cameras (OFF ones left out) per layer in actual coordinates (the t(z) "실제" trajectory). */
export function centreActual(c: CamSeries, n: number): { x: Float64Array; y: Float64Array } {
  const x = new Float64Array(n).fill(NaN), y = new Float64Array(n).fill(NaN);
  for (let k = 0; k < n; k++) {
    let sx = 0, sy = 0, m = 0;
    for (const p of c.points) {
      if (p.off) continue; // an OFF camera's values are junk (lib/camoff), never in the centre
      const a = p.x[k], b = p.y[k];
      if (a == null || b == null) continue;
      sx += a; sy += b; m++;
    }
    if (m) { x[k] = sx / m; y[k] = sy / m; }
  }
  return { x, y };
}

/** Datum of the four engine corners (TL, TR, BR, BL) per parity, for the 3D "보정값" stack: corner =
 *  design arm + Datum (true scale: odd / even stagger and camera offsets) + X · d. Null when a corner
 *  camera has no Datum (the bar is cut at the start); an OFF corner gets 0 (lib/camoff draws it). */
export function cornerDatums(c: CamSeries): ParityOffset | null {
  const order = ['TL', 'TR', 'BR', 'BL'] as const;
  const even: Pt[] = [], odd: Pt[] = [];
  for (const corner of order) {
    const p = c.points.find((q) => q.corner === corner);
    if (p?.off) { odd.push([0, 0]); even.push([0, 0]); continue; } // an OFF corner has no Datum (lib/camoff draws it)
    if (!p || p.datum_odd.some((v) => v == null) || p.datum_even.some((v) => v == null)) return null;
    odd.push(p.datum_odd as Pt);
    even.push(p.datum_even as Pt);
  }
  return { even, odd };
}
