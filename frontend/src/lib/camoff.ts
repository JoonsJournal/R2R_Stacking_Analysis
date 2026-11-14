// ④ display of a camera OFF for the whole bar (D2 2.5): [추정 (default) | 0,0 | 실제값]. Only the
// drawing changes — the indices, the Datum and the margin rates always leave the OFF camera out.
//   est  (추정): 3D corner = the affine estimate from the other cameras (the engine's), layer detail = a
//               faint ✕ at the camera's Datum point
//   zero (0,0) : 3D and layer detail at displacement (0, 0) = the design position, faint
//   raw  (실제값): the DB value (junk while off) as it is, grey ✕ "FPn OFF"
import type { CamSeries, LayerSeries, Nominal } from '../api';
import { CORNERS } from './geometry';

export type OffMode = 'est' | 'zero' | 'raw';
export const OFF_MODES: [OffMode, string][] = [['est', '추정'], ['zero', '0,0'], ['raw', '실제값']];
export const OFF_TIP = 'OFF 카메라(bar 전체 ENABLE = 0)를 그리는 방법만 바꾼다 — 지수·Datum·마진율 계산은 세 모드 모두 OFF 채널을 뺀다. '
  + '추정 = 나머지 카메라로 추정한 위치(3D), 0,0 = 설계 위치에 고정, 실제값 = DB 값(OFF 중 쓰레기값) 그대로';

export function parseOff(s: string): OffMode | null {
  return s === 'est' || s === 'zero' || s === 'raw' ? s : null;
}

/** Engine corners (0..3 = TL, TR, BR, BL) whose camera is OFF for the whole bar. */
export function offCornerIdx(nom: Nominal): number[] {
  const off = new Set((nom.cameras?.points ?? []).filter((p) => p.off).map((p) => p.channel));
  return nom.corners.map((c, i) => (off.has(c.channel) ? i : -1)).filter((i) => i >= 0);
}

/** The layer series the 3D draws: the OFF corners at (0, 0) or at their DB values (true scale: d = value / X,
 *  so that design arm + X · d = arm + value), else unchanged (the engine's estimate). */
export function offDisplay(L: LayerSeries, nom: Nominal, cams: CamSeries | null | undefined, mode: OffMode, X: number): LayerSeries {
  const idx = offCornerIdx(nom);
  if (mode === 'est' || !idx.length) return L;
  const d = { ...L.d };
  for (const i of idx) {
    const p = cams?.points.find((q) => q.channel === nom.corners[i].channel);
    for (const [ax, vals] of [['x', p?.x], ['y', p?.y]] as const) {
      d[`${CORNERS[i]}_${ax}`] = L.layer_idx.map((_, k) => (mode === 'zero' || !vals ? 0 : (vals[k] ?? 0) / X));
    }
  }
  return { ...L, d };
}
