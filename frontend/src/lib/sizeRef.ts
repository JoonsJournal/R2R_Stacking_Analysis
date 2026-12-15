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

/** 검토 S8-9a Q-2 (field 12/15b — '26.6 µm: is it a share of the area?'): the overlap loss is a length (the all-layer overlap narrower
 *  than the design rectangle, MD · CD). Its area: the share of the design rectangle (2a × 2b — the FP lever arms) the overlap lost,
 *  1 − (2a − MD)(2b − CD) ÷ (2a · 2b). No new reckoning — the answer's MD · CD and the nominal a · b. null: not known. */
export function overlapAreaLoss(lossMd: number, lossCd: number, aUm: number | null | undefined, bUm: number | null | undefined): number | null {
  if (!aUm || !bUm || !Number.isFinite(lossMd) || !Number.isFinite(lossCd)) return null;
  const A = 2 * aUm, B = 2 * bUm;
  return 1 - (Math.max(0, A - lossMd) * Math.max(0, B - lossCd)) / (A * B);
}
/** A share in words: under 0.1 % in ppm, else in % — three significant digits. */
export function shareWords(x: number): string {
  const sig3 = (v: number) => (v === 0 ? '0' : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toPrecision(3));
  return x < 0.001 ? `${sig3(x * 1e6)} ppm` : `${sig3(x * 100)} %`;
}
