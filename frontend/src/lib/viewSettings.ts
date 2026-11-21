// Per-viewer view settings: the moving-average window (ma); ref is always the standard Datum with N = 20
// (exploring another N was removed 2026-11-08 — D2 2.1; ?n= and a saved n are ignored).
// Decided per viewer — URL (?ma=) → this browser (localStorage) → the dataset's saved default (only
// changed by [이 설정을 데이터셋 기본값으로 저장]) → built-in. Another viewer changing theirs never
// changes this screen.
import type { ViewSettings } from '../api';

export const BUILTIN: ViewSettings = { ref: 'datum', n: null, ma: 31 };
export const MA_MIN = 5;
export const MA_MAX = 201;
export const DATUM_N = 20;
// references of rc3 and before (saved URLs, this browser): read as the Datum, their N dropped
const LEGACY = ['median', 'mean', 'raw', 'early'];

/** Moving-average window: an odd number in 5…201 (even → next odd). */
export function oddWindow(v: number): number {
  if (!Number.isFinite(v)) return BUILTIN.ma;
  const n = Math.min(MA_MAX, Math.max(MA_MIN, Math.round(v)));
  return n % 2 === 0 ? Math.min(MA_MAX, n + 1) : n;
}

export function refLabel(): string {
  return `Datum: 처음 ${DATUM_N}층 홀짝 각각 평균`;
}

/** URL or this browser's saved value → the settings it sets (n is never read: always 20). */
export function parse(raw: { ref?: string | null; n?: string | number | null; ma?: string | number | null }): Partial<ViewSettings> {
  const out: Partial<ViewSettings> = {};
  if (raw.ref === 'datum' || (!!raw.ref && LEGACY.includes(raw.ref))) out.ref = 'datum';
  if (raw.ma != null && raw.ma !== '' && Number.isFinite(Number(raw.ma))) out.ma = oddWindow(Number(raw.ma));
  return out;
}

/** URL > browser > dataset default > built-in, key by key. */
export function decide(url: Partial<ViewSettings>, browser: Partial<ViewSettings>, dataset: Partial<ViewSettings> | null): ViewSettings {
  const pick = <K extends keyof ViewSettings>(k: K): ViewSettings[K] =>
    (url[k] !== undefined ? url[k] : browser[k] !== undefined ? browser[k] : dataset?.[k] !== undefined ? dataset[k] : BUILTIN[k]) as ViewSettings[K];
  return { ref: pick('ref'), n: null, ma: oddWindow(pick('ma')) };
}
