// rc5 #4 (검토 S7-81 §3 ①): a group (equipment × model) → its colour, in one place. The groups come in the pick's order
// (the tree's — the order a mixed pick arrives in and split windows open in), so the same group is the same colour in every
// window that draws groups (성분 비교 · 프로파일 비교 · 롤 비교 · 겹쳐 보기 · a split window's band).
import type { TargetRef } from '../core/targets/types';

/** The most groups one sheet draws (프로파일 비교 · 롤 비교 · 성분 비교 — 검토 S7-81 Q1). */
export const GROUP_MAX = 6;

/** The colour name of the i-th group (0 …) — the app's series colours. */
export const seriesOf = (i: number): string => `series-${(i % 8) + 1}`;

/** A unit's group key: a roll `EQ|P|R@t` or a bar's roll → `EQ|P`; a model `EQ|P` as it is. */
export function groupKeyOf(ref: TargetRef): string {
  const [eq, p] = ref.id.split('|');
  return `${eq}|${p}`;
}

/** The groups of the units in the order they come (the tree's), each with its units — and its colour. */
export function groupsOf<U extends { ref: TargetRef }>(units: U[]): { key: string; eq: string; product: string; color: string; units: U[] }[] {
  const at = new Map<string, U[]>();
  for (const u of units) { const k = groupKeyOf(u.ref); at.set(k, [...(at.get(k) ?? []), u]); }
  return [...at.entries()].map(([key, us], i) => { const [eq, product] = key.split('|'); return { key, eq, product, color: seriesOf(i), units: us }; });
}
