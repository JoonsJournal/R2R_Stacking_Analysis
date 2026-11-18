// ④ the layer range as layer numbers ↔ the 3D's range mode (sectionMode 'range', layerRange = indices into the bar's
// layers). One way for every ④ chart that zooms its layers (FP 전체, the profiles, the trend rail — RC5 2.5).
import { useUI } from '../store';

/** The 3D range in layer numbers, null when the whole bar is shown. */
export function rangeOf(li: number[]): [number, number] | null {
  const s = useUI.getState();
  if (s.sectionMode !== 'range' || !li.length) return null;
  return [li[Math.max(0, Math.min(li.length - 1, s.layerRange[0]))], li[Math.max(0, Math.min(li.length - 1, s.layerRange[1]))]];
}

/** Show layers r[0]…r[1] as the 3D's range (null = the whole bar). */
export function setRange3d(li: number[], r: [number, number] | null): void {
  const s = useUI.getState();
  if (r == null) { s.set({ sectionMode: 'full' }); return; }
  const i0 = li.findIndex((x) => x >= Math.min(r[0], r[1])), i1 = li.length - 1 - [...li].reverse().findIndex((x) => x <= Math.max(r[0], r[1]));
  s.set({ sectionMode: 'range', layerRange: [Math.max(0, i0), Math.max(0, i1)] });
}
