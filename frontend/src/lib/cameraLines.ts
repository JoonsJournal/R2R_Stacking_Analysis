// ④ 3D camera lines (D2 2.9): one line per camera (FP point) through the layers, switched per camera on a chip panel
// laid out like the equipment ([앞쪽만 | 모두 | 없음]). "앞쪽" = the cameras on the viewer's side of the bar centre
// (depth along the horizontal view direction > −ε; a middle camera seen side-on is on the boundary and counts).
// Pure, unit-tested.
import { CAM_COLORS } from './palette';

export type CamPos = 'TL' | 'TR' | 'ML' | 'MR' | 'BL' | 'BR';
export type CamMode = 'front' | 'all' | 'none';
export interface Cam { pos: CamPos; channel: string; xy: [number, number]; off: boolean; color: string }

/** Chip grid (rows top → bottom = design +y → −y, columns left → right = −x → +x): 4 cameras 2×2, 5 cameras
 *  2 / 1 / 2 (the middle one in its own column side), 6 cameras 2×3. Each cell is a camera or null. */
export function chipLayout(cams: Cam[]): (Cam | null)[][] {
  const at = (p: CamPos) => cams.find((c) => c.pos === p) ?? null;
  const rows: (Cam | null)[][] = [[at('TL'), at('TR')]];
  if (at('ML') || at('MR')) rows.push([at('ML'), at('MR')]);
  rows.push([at('BL'), at('BR')]);
  return rows;
}

/** The cameras of a bar: the engine corners (pattern_nominal / DB layout) and the 5 · 6 camera middle points. */
export function camsOf(points: { channel: string; pos: string; xy: [number, number]; off?: boolean }[]): Cam[] {
  return points.map((p, i) => {
    const pos = (p.pos === 'mid' ? (p.xy[0] < 0 ? 'ML' : 'MR') : p.pos) as CamPos;
    return { pos, channel: p.channel, xy: p.xy, off: !!p.off, color: CAM_COLORS[pos] ?? CAM_COLORS.TL ?? String(i) };
  });
}

/** Depth of a design point (µm) along the horizontal view direction of a camera direction (world x = MD, z = −CD). */
export function depth(xy: [number, number], dir: [number, number, number]): number {
  const h = Math.hypot(dir[0], dir[2]);
  if (h < 1e-6) return 0; // straight down: every camera is on the boundary
  return (xy[0] * dir[0] + -xy[1] * dir[2]) / h;
}

/** Cameras drawn for a mode: 앞쪽만 = front ones (depth ≥ −ε, ε = 2 % of the larger half width) among those switched on;
 *  모두 = all switched on; 없음 = none. `offPos` = chips switched off. */
export function drawnCams(cams: Cam[], mode: CamMode, offPos: string[], dir: [number, number, number]): CamPos[] {
  if (mode === 'none') return [];
  const on = cams.filter((c) => !offPos.includes(c.pos));
  if (mode === 'all') return on.map((c) => c.pos);
  const eps = 0.02 * Math.max(...cams.map((c) => Math.max(Math.abs(c.xy[0]), Math.abs(c.xy[1]))), 1);
  return on.filter((c) => depth(c.xy, dir) >= -eps).map((c) => c.pos);
}

/** "FP2·FP4": the front cameras of a direction (all cameras, the chips aside) — the face chip text. */
export function frontLabel(cams: Cam[], dir: [number, number, number]): string {
  const p = drawnCams(cams, 'front', [], dir);
  return cams.filter((c) => p.includes(c.pos)).map((c) => c.channel).join('·');
}
