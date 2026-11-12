// Design-size reference values (v0.6, PLAN I6): every engine index is in µm and size-free. When the
// equipment's design size is configured (config/equipment_sizes.yaml → BarDetail.size_mm = the side,
// 220 / 330 / 440 mm = 2a), ppm / µrad / an area ratio are shown next to the µm value for reference only.
import { fmt } from './format';

/** µm of a spacing / rotation displacement over the side → ppm or µrad (both = µm / side · 1e6). */
export function perSide(um: number, sizeMm: number | null | undefined): number | null {
  return sizeMm && Number.isFinite(um) ? (um / (sizeMm * 1000)) * 1e6 : null;
}

/** " (12 ppm)" / " (3.4 µrad/100층)" next to a µm value, '' without a configured size. */
export function refNote(um: number, unit: string, sizeMm: number | null | undefined, digits = 1): string {
  const v = perSide(um, sizeMm);
  return v == null ? '' : ` (${fmt(v, digits)} ${unit})`;
}

/** Overlap area ratio (%) of the all-layer intersection from the MD / CD losses (µm) and the side. */
export function overlapPct(lossMd: number, lossCd: number, sizeMm: number | null | undefined): number | null {
  if (!sizeMm || !Number.isFinite(lossMd) || !Number.isFinite(lossCd)) return null;
  const w = sizeMm * 1000;
  return 100 * (1 - lossMd / w) * (1 - lossCd / w);
}
