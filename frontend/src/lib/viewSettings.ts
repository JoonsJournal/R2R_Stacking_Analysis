// Per-viewer view settings: the company Datum's N (ref is always 'datum') and moving-average window (ma).
// Decided per viewer — URL (?ref= &n= &ma=) → this browser (localStorage) → the dataset's saved
// default (only changed by [이 설정을 데이터셋 기본값으로 저장]) → built-in. Another viewer changing
// theirs never changes this screen.
import type { ViewSettings } from '../api';

export const BUILTIN: ViewSettings = { ref: 'datum', n: null, ma: 31 };
export const MA_MIN = 5;
export const MA_MAX = 201;
export const DATUM_N = 20;
export const DATUM_N_MIN = 4;
export const DATUM_N_MAX = 100;
// references of rc3 and before (saved URLs, this browser): read as the Datum, their N dropped
const LEGACY = ['median', 'mean', 'raw', 'early'];

/** Moving-average window: an odd number in 5…201 (even → next odd). */
export function oddWindow(v: number): number {
  if (!Number.isFinite(v)) return BUILTIN.ma;
  const n = Math.min(MA_MAX, Math.max(MA_MIN, Math.round(v)));
  return n % 2 === 0 ? Math.min(MA_MAX, n + 1) : n;
}

/** Datum N: layers 1…N, odd and even averaged apart (N/2 each) — even, 4…100 (odd → one less);
 *  null = the default 20. */
export function datumN(n: number | null): number | null {
  if (n == null || !Number.isFinite(n)) return null;
  const v = Math.round(n);
  return Math.max(DATUM_N_MIN, Math.min(DATUM_N_MAX, v - (v % 2)));
}

export function refLabel(n: number | null): string {
  return `Datum: 처음 ${n ?? DATUM_N}층 홀짝 각각 평균`;
}

/** stored: a value this browser saved — its n: null is a choice (the default 20), not "unset" (a URL
 *  without ?n= is unset). */
export function parse(raw: { ref?: string | null; n?: string | number | null; ma?: string | number | null }, stored = false): Partial<ViewSettings> {
  const out: Partial<ViewSettings> = {};
  const old = !!raw.ref && LEGACY.includes(raw.ref);
  if (raw.ref === 'datum' || old) out.ref = 'datum';
  if (stored && !old && 'n' in raw && raw.n === null) out.n = null;
  if (!old && raw.n != null && raw.n !== '' && Number.isFinite(Number(raw.n))) out.n = datumN(Number(raw.n));
  if (raw.ma != null && raw.ma !== '' && Number.isFinite(Number(raw.ma))) out.ma = oddWindow(Number(raw.ma));
  return out;
}

/** URL > browser > dataset default > built-in, key by key. */
export function decide(url: Partial<ViewSettings>, browser: Partial<ViewSettings>, dataset: Partial<ViewSettings> | null): ViewSettings {
  const pick = <K extends keyof ViewSettings>(k: K): ViewSettings[K] =>
    (url[k] !== undefined ? url[k] : browser[k] !== undefined ? browser[k] : dataset?.[k] !== undefined ? dataset[k] : BUILTIN[k]) as ViewSettings[K];
  const ref = pick('ref');
  // an explicit URL ref without n (an rc3 link) starts from the default N
  const n = url.ref !== undefined && url.n === undefined ? null : datumN(pick('n'));
  return { ref, n, ma: oddWindow(pick('ma')) };
}
