// 7단계 차례 0 걸음 3-6 (S7_차례0_걸음3_걸음0 §7 · S7-12 §3 물음 4): the level of what is picked, read inside the filter — one
// helper for the five places that asked levelOf (the gate · the menu's head · the ribbon's off words · 넘기기). With the filter
// on and nothing (or the data set) picked: level F with the counts inside it — one equipment inside: E1 · one × one model: EP.
import type { CmdCtx } from '../core/commands/types';
import type { TargetRef } from '../core/targets/types';
import { levelOf, type LevelTree, type Picked } from './levels';
import type { Fence } from '../core/targets/types';
import { fenced } from './tree';

type FenceTree = LevelTree & { rootRef?: (root: string) => TargetRef; children(ref: TargetRef, fence: Fence): TargetRef[] | undefined };

export function pickedLevel(refs: TargetRef[], tree: FenceTree | null, c: Pick<CmdCtx, 'fence' | 'root'>): Picked {
  if (!tree?.rootRef || !c.fence || !fenced(c.fence) || !c.root) return levelOf(refs, tree);
  const f = c.fence, eqs = tree.children(tree.rootRef(c.root), f) ?? [];
  const n = { eq: 0, model: 0, ep: 0, roll: 0 }, models: string[] = [];
  for (const e of eqs) {
    const ps = (tree.children(e, f) ?? []).filter((p) => (tree.children(p, f) ?? []).length > 0);
    if (ps.length) n.eq += 1;
    for (const p of ps) { n.ep += 1; n.roll += (tree.children(p, f) ?? []).length; const m = p.id.split('|')[1]; if (!models.includes(m)) models.push(m); }
  }
  n.model = models.length;
  return levelOf(refs, tree, { filtered: n });
}
