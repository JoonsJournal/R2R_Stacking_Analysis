// 걸음 3-2 (U-152 · S7_차례0_걸음3_걸음0 §3): what the filter slice lists and counts — read from the tree only (it is read
// whole, down to the rolls' bars). Equipment: all of the data set · models: those of the equipment kept (all when none) ·
// the counts: what is inside the fence. Same key: or · keys: and · empty: all (BaroTree.inFence).
import type { Fence, TargetRef } from '../core/targets/types';
import type { BaroTree } from './tree';

export type SliceKey = 'eq' | 'model';
export type SliceItem = { id: string; rolls: number };
export type SliceLists = { eq: SliceItem[]; model: SliceItem[]; rolls: number; bars: number };

/** The lists of the two keys and the counts inside the fence (null while the tree is not read). */
export function sliceLists(tree: BaroTree, root: string, fence: Fence): SliceLists | null {
  const top = tree.children(tree.rootRef(root), {});
  if (!top) return null;
  const eqOnly = fence.only?.eq ?? [];
  const rollsOf = (r: TargetRef) => tree.describe(r).count ?? 0;
  const eq = top.map((e) => ({ id: e.id, rolls: rollsOf(e) }));
  const models = new Map<string, number>();
  for (const e of top) {
    if (eqOnly.length && !eqOnly.includes(e.id)) continue;
    for (const p of tree.children(e, {}) ?? []) { const name = p.id.split('|')[1]; models.set(name, (models.get(name) ?? 0) + rollsOf(p)); }
  }
  const model = [...models.keys()].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true })).map((id) => ({ id, rolls: models.get(id) ?? 0 }));
  let rolls = 0, bars = 0;
  for (const e of tree.children(tree.rootRef(root), fence) ?? []) for (const p of tree.children(e, fence) ?? []) for (const r of tree.children(p, fence) ?? []) { rolls += 1; bars += tree.describe(r).count ?? 0; }
  return { eq, model, rolls, bars };
}

/** The fence with key `k` set to `ids` — every id of the list (or none) is "all" (an empty key). */
export function withOnly(fence: Fence, k: SliceKey, ids: string[], all: string[]): Fence {
  const keep = ids.length === all.length && all.every((x) => ids.includes(x)) ? [] : ids;
  return { ...fence, only: { ...fence.only, [k]: keep } };
}
