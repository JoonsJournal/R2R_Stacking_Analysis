// The explorer's source for the process (UI_07 12장 "baro 가 줄 것" — step 2 ②-a): the data set in use first (its
// tree), the other data sets below as rows that switch to them (UI_07 Q8 — the set empties, windows stay). Names,
// counts with their unit words, the grade mark with its colour name; the name filter reaches down to rolls (1판 — bar
// names are not filtered, UI_07 E-26). ②-b: the grade and bar-count filters (E-27 · E-28 — a roll's lowest grade ·
// its bars), hiding models and equipment left without rolls while filtering (E-29), rolls by time (E-30 — the roll's
// first bar), the path to a name match opened for the view (E-26), the icon colour of a unit (E-3).
import type { Load, RowInfo, TreeSource } from '../core/frame';
import { keyOf, type TargetRef } from '../core/targets/types';
import { t } from '../core/terms';
import { askRep, REP, repAnswer } from './rep';
import { BaroTree, fenced } from './tree';
import type { Fence } from '../core/targets/types';
import './marks.css'; // (review S5-11 §5 (가): the grade letters' colour on the light theme)

const ICON: Record<string, string> = { dataset: 'o-db', eq: 'o-eq', product: 'o-pm', roll: 'o-ro', bar: 'o-ba' };
/** Grade letters → the one grade scale (UI_01 9.3 — rank-1 best). */
const RANK: Record<string, string> = { A: 'rank-1', B: 'rank-2', C: 'rank-3', D: 'rank-4', E: 'rank-5' };
const GRADE: Record<string, number> = { A: 1, B: 2, C: 3, D: 4, E: 5 };
/** E-3: equipment and rolls carry their unit's colour; data sets · models · bars stay plain (UI_03 168 — bars plain). */
const UNIT: Record<string, string> = { eq: 'baro-unit-equipment', roll: 'baro-unit-roll' };
const byName = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' }).compare;

/** The kinds of filter and the sorts, as the frame shows them (UI_07 E-27 · E-28 · E-30). */
export const FILTERS = [
  { id: 'grade', term: 'baro.f.grade', options: ['B', 'C', 'D'].map((g) => ({ id: g, term: `baro.f.grade.${g}` })) },
  { id: 'bars', term: 'baro.f.bars', options: ['8', '20', '50'].map((n) => ({ id: n, term: `baro.f.bars.${n}` })) },
];
export const SORTS = [{ id: 'name', term: 'baro.sort.name' }, { id: 'time', term: 'baro.sort.time', chip: 'baro.sort.timeChip' }];

export type Others = { id: string; name: string; n: number }[];

export function baroSource(o: { tree: BaroTree; root: string; rootName: string; others: Others; filter: string;
  filters?: Record<string, string>; sort?: string; go: (root: string) => void; fence?: Fence }): TreeSource {
  const { tree } = o;
  tree.showing(o.root); // (S4-33: a rebuild of a data set not shown is let go)
  const f = o.filter.trim().toLowerCase();
  const grade = o.filters?.grade || '', minBars = o.filters?.bars ? Number(o.filters.bars) : 0;
  const fence: Fence = o.fence ?? {}; // (걸음 3-1: the set's filter — the same function narrows the windows' targets)
  const filtering = !!f || !!grade || !!minBars, narrowed = filtering || fenced(fence);
  const hit = (r: TargetRef) => !!f && r.kind !== 'dataset' && (tree.describe(r).label.toLowerCase().includes(f) || (tree.describe(r).full ?? '').toLowerCase().includes(f));
  /** A name above it matches (then all its rolls that pass show — 1판 explorerModel). */
  const above = (r: TargetRef) => (tree.path(r) ?? []).some(hit);
  const passes = (r: TargetRef) => { // E-27 "B 이하" = the roll's lowest grade is B or worse · E-28 bars at least
    const i = tree.describe(r);
    return (!grade || (!!i.mark && (GRADE[i.mark] ?? 0) >= GRADE[grade])) && (!minBars || (i.count ?? 0) >= minBars);
  };
  const keeps = (r: TargetRef, up: boolean): boolean => {
    if (!filtering || r.kind === 'bar') return true;
    if (r.kind === 'roll') return passes(r) && (!f || up || hit(r));
    const kids = tree.children(r, fence);
    return !!kids && kids.some((k) => keeps(k, up || hit(r))); // E-29: nothing left below → hidden
  };
  const rollsKept = (r: TargetRef): number => {
    const up = hit(r) || above(r);
    return (tree.children(r, fence) ?? []).reduce((n, k) => n + (k.kind === 'roll' ? (keeps(k, up) ? 1 : 0) : rollsKept(k)), 0);
  };
  const ordered = (ref: TargetRef, kids: TargetRef[]) => o.sort === 'time' && ref.kind === 'product'
    ? [...kids].sort((a, b) => (tree.describe(a).start ?? '').localeCompare(tree.describe(b).start ?? '') || byName(a.id, b.id)) : kids;
  return {
    // E-26: with a name, the path to what matches opens for the view (equipment · models whose own name does not match)
    autoOpen: () => {
      if (!f) return [];
      const out: string[] = [];
      const walk = (r: TargetRef, up: boolean) => {
        for (const k of tree.children(r, fence) ?? []) {
          if (k.kind === 'roll' || k.kind === 'bar' || !keeps(k, up)) continue;
          if (!up && !hit(k)) out.push(keyOf(k));
          walk(k, up || hit(k));
        }
      };
      walk(tree.rootRef(o.root), false);
      return out;
    },
    get version() { return tree.version; },
    subscribe: (fn) => tree.subscribe(fn),
    roots: () => [tree.rootRef(o.root), ...o.others.filter((d) => d.id !== o.root).map((d) => tree.rootRef(d.id))],
    load: (ref): Load => tree.loadOf(ref),
    children: (ref) => {
      const kids = tree.children(ref, fence);
      if (!kids) return [];
      const up = ref.kind !== 'dataset' && (hit(ref) || above(ref));
      return ordered(ref, kids.filter((c) => keeps(c, up) && (!fenced(fence) || (c.kind !== 'eq' && c.kind !== 'product') || !tree.children(c, fence) || rollsKept(c) > 0))); // (an equipment · a model with no roll left: hidden — not read yet: shown)
    },
    info: (ref): RowInfo => {
      if (ref.kind === 'dataset') {
        const other = ref.root !== o.root;
        const d = o.others.find((x) => x.id === ref.root);
        const name = other ? d?.name ?? ref.root : o.rootName;
        const rolls = !other && fenced(fence) ? rollsKept(ref) : tree.describe(ref).count; // the data set in use: its rolls (E-5 — inside the filter, 걸음 3-2) · another: its bars (E-8)
        return { label: name, full: other ? t('baro.explorer.switchTo', { name }) : undefined,
          count: !other && rolls != null ? t('baro.unit.roll', { n: rolls }) : d ? t('baro.unit.bar', { n: d.n }) : undefined, pick: false, icon: ICON.dataset, dim: other,
          ...(other ? { go: () => o.go(ref.root) } : {}) };
      }
      const i = tree.describe(ref);
      const rm = REP.on && ref.kind === 'roll' ? rollMark(ref) : null; // (rc6 걸음 4: ★ ◆ ◇ — a letter after the name · why in its tooltip)
      return {
        label: rm ? `${i.label} ${rm.sym}` : i.label, full: rm ? `${i.full ?? i.label} — ${rm.tip}` : i.full, icon: ICON[ref.kind], iconColor: UNIT[ref.kind], pick: true,
        // while filtering, equipment and models count the rolls that pass (1판 explorerModel — "롤 nR")
        count: i.count != null ? t(i.unit === 'layer' ? 'baro.unit.layer' : i.unit === 'roll' ? 'baro.unit.roll' : 'baro.unit.bar',
          { n: narrowed && (ref.kind === 'eq' || ref.kind === 'product') ? rollsKept(ref) : i.count }) : undefined,
        // (S4-61 · 검토 S4-30 (나): the roll's line stays "bar 42" — its name first; the NG bars in the count's tooltip)
        ...(i.ng ? { countTip: t('baro.unit.barNgTip', { all: (i.count ?? 0) + i.ng, n: i.count ?? 0, ng: i.ng }) } : {}),
        // E-6: rolls and bars always show a grade mark — "–" when there is none
        mark: i.mark ? { text: i.mark, color: RANK[i.mark] } : ref.kind === 'roll' || ref.kind === 'bar' ? { text: '–' } : null,
      };
    },
    reread: (ref) => tree.reread(ref),
    path: (ref) => tree.path(ref),
    leaf: (ref) => ref.kind === 'bar' || (ref.kind === 'dataset' && ref.root !== o.root),
  };
}

/** rc6 걸음 4 (걸음 0 §4-3): a roll's mark from the kept rep answer — ★ the representative roll (its shape most like the others') ·
 *  ◆ / ◇ the most different (◆ at 2 × the usual or more). None read yet: asked once (the tree is poked when it comes). */
export function rollMark(ref: TargetRef): { sym: string; tip: string } | null {
  const a = repAnswer(ref.root);
  if (!a) { askRep(ref.root); return null; }
  const [eq, model, ...rest] = ref.id.split('|');
  const g = a.groups[`${eq}|${model}`], roll = rest.join('|');
  if (g?.star?.roll === roll) return { sym: '★', tip: t('baro.rep.star', { q: g.star.q.toFixed(2) }) };
  if (g?.diff?.roll === roll) return { sym: g.diff.mark, tip: t(g.diff.mark === '◆' ? 'baro.rep.diffFar' : 'baro.rep.diff', { q: g.diff.q.toFixed(2), times: g.diff.times == null ? '—' : g.diff.times.toFixed(1) }) };
  return null;
}

/** The key of a node, the same as the explorer's (open nodes are kept by it). */
export const nodeKey = (r: TargetRef) => keyOf(r);
