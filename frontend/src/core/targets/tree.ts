// What core asks of the tree (docs/v070/arch/ARCH_02 6.1 TreeProvider). The process side registers
// it. `resolve` is pure, so it reads a synchronous view of what is already known; `undefined` = not known yet
// (the window shows "loading" and the provider fetches). Core never cuts names apart to find ancestors.
import type { Fence, Kind, KindId, TargetRef } from './types';

export type Found =
  | { k: 'same' }
  | { k: 'renamed'; to: TargetRef }
  | { k: 'widened'; to: TargetRef } // merged: the node now is wider than what was picked
  | { k: 'split'; to: TargetRef[] } // split: every node the anchors span, in tree order
  | { k: 'gone' };

export type TreeView = {
  kind(id: KindId): Kind | undefined;
  /** The node above (null at a root), or undefined when not known yet. */
  parent(ref: TargetRef): TargetRef | null | undefined;
  /** Children inside the fence, in tree order, or undefined when not loaded yet. */
  children(ref: TargetRef, fence: Fence): TargetRef[] | undefined;
  /** Position in tree order among nodes of its kind (for `order: tree` and ranges). */
  rank(ref: TargetRef): number | undefined;
  /** Is this node inside the fence? undefined = not known yet. */
  inFence(ref: TargetRef, fence: Fence): boolean | undefined;
  /** Nodes of one kind from a to b in tree order (both ends), or undefined when not known yet. */
  between(a: TargetRef, b: TargetRef, fence: Fence): TargetRef[] | undefined;
  /** For kinds whose names can move: find the node again by its anchor. Stable kinds are always 'same'. */
  find(ref: TargetRef): Found;
};

/** The kinds from `from` up to its root, `from` first. */
export function kindChain(tree: TreeView, from: KindId): KindId[] {
  const out: KindId[] = [];
  for (let k: KindId | null = from; k; k = tree.kind(k)?.parent ?? null) {
    if (out.includes(k)) break; // a loop in the registry: stop rather than spin
    out.push(k);
  }
  return out;
}

/** The ancestor of `ref` of kind `kind` (ref itself when it is that kind); null if none; undefined if not known. */
export function ancestorOf(tree: TreeView, ref: TargetRef, kind: KindId): TargetRef | null | undefined {
  let r: TargetRef | null | undefined = ref;
  for (let i = 0; r && i < 64; i++) {
    if (r.kind === kind) return r;
    r = tree.parent(r);
  }
  return r === undefined ? undefined : null;
}

/** All nodes of `kind` under `ref`, inside the fence, in tree order; undefined if a level is not loaded. */
export function descend(tree: TreeView, ref: TargetRef, kind: KindId, fence: Fence): TargetRef[] | undefined {
  if (ref.kind === kind) return [ref];
  const kids = tree.children(ref, fence);
  if (kids === undefined) return undefined;
  const out: TargetRef[] = [];
  for (const c of kids) {
    const d = descend(tree, c, kind, fence);
    if (d === undefined) return undefined;
    for (const x of d) out.push(x);
  }
  return out;
}
