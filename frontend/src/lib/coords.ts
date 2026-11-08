// ④ coordinate display modes (D2 2.3). Only how coordinates are shown changes; rotation, scale, shear
// and every shape index are always computed from the Datum (actual coordinates carry the camera
// alignment error, so they mean nothing by themselves).
//   rel  (Datum 상대좌표, default): d = actual − Datum of the layer's parity
//   abs  (실제 좌표): the FP value as in the DB / file (camera image centre, camera offset included)
//   both (둘 다)
import type { CamPoint, CamSeries } from '../api';
import type { CoordMode } from '../store';
import type { ParityOffset } from './geometry';
import type { Pt } from './stats';

export const COORD_MODES: [CoordMode, string, string][] = [
  ['rel', 'Datum 상대좌표', 'd = 실제 좌표 − Datum(그 층 홀짝의 처음 N층 평균). 지수·회전·배율은 모드와 무관하게 항상 Datum 기준'],
  ['abs', '실제 좌표', 'DB(또는 파일)의 FP 값 그대로 — 카메라 이미지 중심 기준, 카메라 설치 오프셋 포함. 지수·회전·배율은 모드와 무관하게 항상 Datum 기준'],
  ['both', '둘 다', '실제 좌표·Datum·변위 d 를 모두 표시. 지수·회전·배율은 모드와 무관하게 항상 Datum 기준'],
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

/** The camera table of shown layer k (layerNo = its layer number: the Datum of its parity). */
export function camRows(c: CamSeries, k: number, layerNo: number): CamRow[] {
  return c.points.map((p) => {
    const dat = layerNo % 2 === 1 ? p.datum_odd : p.datum_even;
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

/** Datum of the four engine corners (TL, TR, BR, BL) per parity, for the 3D "실제 좌표" stack: corner =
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
