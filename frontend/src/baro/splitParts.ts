// 검토 S7-57d · U-166 (FEEDBACK_1201_롤 §4a ① · §4b): the groups a mixed pick splits into for a one-group roll window — one
// equipment × model each: the data set (inside its fence) · an equipment → its models · a model → itself · rolls → by their
// model. The level table (baro/levels kindGate) decides that it splits and how many may; the frame opens them (openSide).
import type { Fence, TargetRef } from '../core/targets/types';
import type { TreeView } from '../core/targets/tree';

type Tree = Pick<TreeView, 'parent' | 'children'> & { rootRef?: (root: string) => TargetRef };
const modelOf = (r: TargetRef, tree: Tree): TargetRef | null => {
  if (r.kind === 'product') return r;
  let x: TargetRef | null | undefined = r;
  for (let i = 0; i < 4 && x; i++) { x = tree.parent(x); if (x?.kind === 'product') return x; }
  const parts = r.id.split('|'); return parts.length >= 2 ? { root: r.root, kind: 'product', id: `${parts[0]}|${parts[1]}` } : null;
};
/** The picked refs → one part per equipment × model (rolls kept as picked · a model or what is above: the model itself). */
export function splitParts(refs: TargetRef[], tree: Tree, fence: Fence = {}): TargetRef[][] {
  const out = new Map<string, TargetRef[]>();
  const add = (m: TargetRef, r: TargetRef) => { const k = m.id; const a = out.get(k); if (!a) out.set(k, [r]); else if (r.kind !== 'product' && !a.some((x) => x.id === r.id)) a.push(r); };
  for (const r of refs) {
    if (r.kind === 'dataset' || r.kind === 'eq') {
      const eqs = r.kind === 'dataset' ? tree.children(r, fence) ?? [] : [r];
      for (const e of eqs) for (const m of (tree.children(e, fence) ?? []).filter((x) => x.kind === 'product')) add(m, m);
    } else { const m = modelOf(r, tree); if (m) add(m, r.kind === 'product' ? m : r); }
  }
  return [...out.values()].map((a) => (a.length > 1 ? a.filter((x) => x.kind !== 'product') : a));
}
