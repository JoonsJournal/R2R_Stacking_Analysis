// The explorer's source for the process (UI_07 12장 "baro 가 줄 것" — step 2 ②-a): the data set in use first (its
// tree), the other data sets below as rows that switch to them (UI_07 Q8 — the set empties, windows stay). Names,
// counts with their unit words, the grade mark with its colour name; the name filter reaches down to rolls (1판 — bar
// names are not filtered, UI_07 E-26). Filter panel · chips · sort come in ②-b.
import type { Load, RowInfo, TreeSource } from '../core/frame';
import { keyOf, type TargetRef } from '../core/targets/types';
import { t } from '../core/terms';
import { BaroTree } from './tree';

const ICON: Record<string, string> = { dataset: 'o-db', eq: 'o-eq', product: 'o-pm', roll: 'o-ro', bar: 'o-ba' };
/** Grade letters → the one grade scale (UI_01 9.3 — rank-1 best). */
const RANK: Record<string, string> = { A: 'rank-1', B: 'rank-2', C: 'rank-3', D: 'rank-4', E: 'rank-5' };

export type Others = { id: string; name: string; n: number }[];

export function baroSource(o: { tree: BaroTree; root: string; rootName: string; others: Others; filter: string; go: (root: string) => void }): TreeSource {
  const { tree } = o;
  const f = o.filter.trim().toLowerCase();
  const hit = (r: TargetRef) => tree.describe(r).label.toLowerCase().includes(f) || (tree.describe(r).full ?? '').toLowerCase().includes(f);
  // with a filter: a node stays when it or something below it (down to rolls) matches — its path stays open to it
  const keeps = (r: TargetRef): boolean => {
    if (!f || r.kind === 'bar') return true;
    if (r.kind !== 'dataset' && hit(r)) return true;
    if (r.kind === 'roll') return false;
    const kids = tree.children(r, {});
    return !!kids && kids.some(keeps);
  };
  return {
    get version() { return tree.version; },
    subscribe: (fn) => tree.subscribe(fn),
    roots: () => [tree.rootRef(o.root), ...o.others.filter((d) => d.id !== o.root).map((d) => tree.rootRef(d.id))],
    load: (ref): Load => tree.loadOf(ref),
    children: (ref) => (tree.children(ref, {}) ?? []).filter((c) => !f || keeps(c) || (ref.kind !== 'dataset' && hit(ref))),
    info: (ref): RowInfo => {
      if (ref.kind === 'dataset') {
        const other = ref.root !== o.root;
        const d = o.others.find((x) => x.id === ref.root);
        const name = other ? d?.name ?? ref.root : o.rootName;
        const rolls = tree.describe(ref).count; // the data set in use: its rolls (E-5) · another: its bars (E-8)
        return { label: name, full: other ? t('baro.explorer.switchTo', { name }) : undefined,
          count: !other && rolls != null ? t('baro.unit.roll', { n: rolls }) : d ? t('baro.unit.bar', { n: d.n }) : undefined, pick: false, icon: ICON.dataset, dim: other,
          ...(other ? { go: () => o.go(ref.root) } : {}) };
      }
      const i = tree.describe(ref);
      return {
        label: i.label, full: i.full, icon: ICON[ref.kind], pick: true,
        count: i.count != null ? t(i.unit === 'layer' ? 'baro.unit.layer' : i.unit === 'roll' ? 'baro.unit.roll' : 'baro.unit.bar', { n: i.count }) : undefined,
        // E-6: rolls and bars always show a grade mark — "–" when there is none
        mark: i.mark ? { text: i.mark, color: RANK[i.mark] } : ref.kind === 'roll' || ref.kind === 'bar' ? { text: '–' } : null,
      };
    },
    reread: (ref) => tree.reread(ref),
    path: (ref) => tree.path(ref),
    leaf: (ref) => ref.kind === 'bar' || (ref.kind === 'dataset' && ref.root !== o.root),
  };
}

/** The key of a node, the same as the explorer's (open nodes are kept by it). */
export const nodeKey = (r: TargetRef) => keyOf(r);
