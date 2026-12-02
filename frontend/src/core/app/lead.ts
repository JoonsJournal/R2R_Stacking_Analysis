// rc5 #2 따르는 창 (rc5 #2 걸음 0 §2 · 검토 S7-67): the frame's '지금 묶음' — the last thing pressed in one of its windows,
// kept on the frame (host — above the sync groups: windows opened side by side keep their own sets, rc5 #2 걸음 0 §7-2). A
// following window whose kind reads a level (`WindowKind.follows`) draws that level of it — the lead filled upward by the
// tree (each node's parent, up to the root); a lead above that level leaves the window as it is (never down). A new
// pick in the explorer makes the lead stale (it carries the stamp of the set it was pressed under).
import type { TreeView } from '../targets/tree';
import type { TargetRef, TargetSet } from '../targets/types';
import { K, type Change } from '../ws/model';
import type { Workspace } from '../ws/view';

export type Lead = { ref: TargetRef; win: string; set: number };

const isLead = (v: unknown): v is Lead => !!v && typeof v === 'object' && !!(v as Lead).ref && typeof (v as Lead).win === 'string';
/** The frame's lead while it is fresh (pressed under the set in use now). */
export function leadOf(w: Workspace, host: string, set: TargetSet | null): Lead | null {
  const v = w.hosts[host]?.lead;
  return isLead(v) && (!set || v.set === set.at) ? v : null;
}
/** The lead at a tree kind: the ref itself or one above it (null: the lead is above that level, or there is none). */
export function leadAt(tree: Pick<TreeView, 'parent'>, lead: Lead | null, kind: string): TargetRef | null {
  let r: TargetRef | null | undefined = lead?.ref;
  for (let i = 0; r && i < 16; i++) { if (r.kind === kind) return r; r = tree.parent(r); }
  return null;
}
export const putLead = (host: string, lead: Lead | null): Change => (lead ? { key: K.hostLead(host), value: lead } : { key: K.hostLead(host), gone: true });
