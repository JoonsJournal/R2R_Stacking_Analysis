// ④ 3D view angle (D2 2.9): the presets set the elevation, the azimuth turns about the bar's vertical (layer) axis in
// 90° steps (⟲ ⟳, Q / E). az = 0 is today's front view (camera on +z = the −CD side), 90 the right face (camera on +x,
// = the old 측면), 180 the back, 270 the left; 등각 keeps its corner offset (41.4°) on top of az. Pure, unit-tested.
import type { ViewPreset } from '../store';

export type Az = 0 | 90 | 180 | 270;
export const AZS: Az[] = [0, 90, 180, 270];

/** Elevation (deg) and the azimuth offset of a preset; 측면 is 정면 at az 90 (its button sets az = 90). */
const ELEV: Record<ViewPreset, number> = { front: 0, side: 0, top: 89.99, iso: (Math.atan2(24, Math.hypot(30, 34)) * 180) / Math.PI };
const BASE: Record<ViewPreset, number> = { front: 0, side: 0, top: 0, iso: (Math.atan2(30, 34) * 180) / Math.PI };
/** The az a preset button sets (정면 0, 측면 90, 상면 0, 등각 0). */
export const PRESET_AZ: Record<ViewPreset, Az> = { front: 0, side: 90, top: 0, iso: 0 };

export const normDeg = (d: number): number => ((d % 360) + 360) % 360;

/** Unit vector from the target towards the camera for a preset at azimuth az (world: x = MD, y = up, z = −CD). */
export function dirFor(preset: ViewPreset, az: number): [number, number, number] {
  const e = (ELEV[preset] * Math.PI) / 180, a = ((BASE[preset] + az) * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
}

/** The azimuth (deg, 0…360) of a camera direction relative to the preset's own offset. */
export function azOf(preset: ViewPreset, dir: [number, number, number]): number {
  return normDeg((Math.atan2(dir[0], dir[2]) * 180) / Math.PI - BASE[preset]);
}

/** The nearest 90° step of a free angle. */
export function snapAz(deg: number): Az {
  return (normDeg(Math.round(normDeg(deg) / 90) * 90) as Az);
}

/** ⟳ (+1, clockwise seen from above) / ⟲ (−1): from a free angle, snap first, then one step. */
export function stepAz(deg: number, step: 1 | -1): Az {
  return normDeg(snapAz(deg) + 90 * step) as Az;
}

/** A free angle off its 90° step by more than this is "자유 회전". */
export const FREE_DEG = 2;
export function isFree(deg: number): boolean {
  const d = Math.abs(normDeg(deg) - snapAz(deg));
  return Math.min(d, 360 - d) > FREE_DEG;
}

export const FACE_NAMES: Record<Az, string> = { 0: '앞면', 90: '오른쪽면', 180: '뒷면', 270: '왼쪽면' };
