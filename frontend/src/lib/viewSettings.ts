// Per-viewer view settings: calculation reference (ref, n) and moving-average window (ma).
// Decided per viewer — URL (?ref= &n= &ma=) → this browser (localStorage) → the dataset's saved
// default (only changed by [이 설정을 데이터셋 기본값으로 저장]) → built-in. Another viewer changing
// theirs never changes this screen.
import type { RefKind, ViewSettings } from '../api';

export const BUILTIN: ViewSettings = { ref: 'median', n: null, ma: 31 };
export const MA_MIN = 5;
export const MA_MAX = 201;
const KINDS: RefKind[] = ['median', 'mean', 'raw', 'early', 'datum'];

/** Moving-average window: an odd number in 5…201 (even → next odd). */
export function oddWindow(v: number): number {
  if (!Number.isFinite(v)) return BUILTIN.ma;
  const n = Math.min(MA_MAX, Math.max(MA_MIN, Math.round(v)));
  return n % 2 === 0 ? Math.min(MA_MAX, n + 1) : n;
}

/** Reference N: mean → 1…N (null = all, more than the bar = all), early → first N (default 20). */
export function refN(kind: RefKind, n: number | null, nLayers?: number): number | null {
  if (kind !== 'mean' && kind !== 'early') return null;
  if (n == null || !Number.isFinite(n)) return kind === 'early' ? 20 : null;
  const v = Math.max(1, Math.round(n));
  return nLayers && v >= nLayers ? (kind === 'mean' ? null : nLayers) : v;
}

export function refLabel(kind: RefKind, n: number | null): string {
  switch (kind) {
    case 'mean': return n == null ? '1~전체층 평균' : `1~${n}층 평균`;
    case 'raw': return '측정값 그대로 (1층 대비)';
    case 'early': return `초반 ${n ?? 20}층 중앙값`;
    case 'datum': return `회사 Datum (홀짝별 1~${n ?? 20}층 평균)`;
    default: return '기존 (bar 중앙값)';
  }
}

export function parse(raw: { ref?: string | null; n?: string | number | null; ma?: string | number | null }): Partial<ViewSettings> {
  const out: Partial<ViewSettings> = {};
  if (raw.ref && KINDS.includes(raw.ref as RefKind)) out.ref = raw.ref as RefKind;
  if (raw.n != null && raw.n !== '' && Number.isFinite(Number(raw.n))) out.n = Math.max(1, Math.round(Number(raw.n)));
  if (raw.ma != null && raw.ma !== '' && Number.isFinite(Number(raw.ma))) out.ma = oddWindow(Number(raw.ma));
  return out;
}

/** URL > browser > dataset default > built-in, key by key. */
export function decide(url: Partial<ViewSettings>, browser: Partial<ViewSettings>, dataset: Partial<ViewSettings> | null): ViewSettings {
  const pick = <K extends keyof ViewSettings>(k: K): ViewSettings[K] =>
    (url[k] !== undefined ? url[k] : browser[k] !== undefined ? browser[k] : dataset?.[k] !== undefined ? dataset[k] : BUILTIN[k]) as ViewSettings[K];
  const ref = pick('ref');
  // n belongs to the reference it was chosen with: an explicit URL ref without n starts from that ref's default
  const n = url.ref !== undefined && url.n === undefined ? null : pick('n');
  return { ref, n, ma: oddWindow(pick('ma')) };
}
