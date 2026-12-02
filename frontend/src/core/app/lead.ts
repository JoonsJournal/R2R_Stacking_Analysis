// rc5 #2 따르는 창 (rc5 #2 걸음 0 §2 · 검토 S7-67): the frame's '지금 묶음' — the last thing pressed in one of its windows,
// kept on the frame (host — above the sync groups: windows opened side by side keep their own sets, rc5 #2 걸음 0 §7-2). A
// following window whose kind reads a level (`WindowKind.follows`) draws that level of it — the lead filled upward by the
// tree (each node's parent, up to the root); a lead above that level leaves the window as it is (never down). A pick in
// the explorer lets it go (the frame clears it — ExplorerArea `unlead`).
import type { TreeView } from '../targets/tree';
import type { TargetRef } from '../targets/types';
import { K, type Change } from '../ws/model';
import type { Workspace } from '../ws/view';

export type Lead = { ref: TargetRef; win: string };

const isLead = (v: unknown): v is Lead => !!v && typeof v === 'object' && !!(v as Lead).ref && typeof (v as Lead).win === 'string';
/** The frame's lead (none: the windows follow the pick). */
export function leadOf(w: Workspace, host: string): Lead | null {
  const v = w.hosts[host]?.lead;
  return isLead(v) ? v : null;
}
/** The lead at a tree kind: the ref itself or one above it (null: the lead is above that level, or there is none). */
export function leadAt(tree: Pick<TreeView, 'parent'>, lead: Lead | null, kind: string): TargetRef | null {
  let r: TargetRef | null | undefined = lead?.ref;
  for (let i = 0; r && i < 16; i++) { if (r.kind === kind) return r; r = tree.parent(r); }
  return null;
}
/** U-174 (S7-71a): the app's filler — a lead above a window's level gives one ref of that level (null: none — the window as it
 *  is). Synchronous, from values already read: the frame starts no computation. */
export type LeadFill = (above: TargetRef, kind: string) => TargetRef | null;
/** What a following window reads of the lead at its level: the ref (filled upward by the tree) · else the app's filler from
 *  above (`rep` — said on the head) · else none. */
export function leadFor(tree: Pick<TreeView, 'parent'>, lead: Lead | null, kind: string, fill?: LeadFill): { ref: TargetRef; rep: boolean } | null {
  const at = leadAt(tree, lead, kind);
  if (at) return { ref: at, rep: false };
  const f = lead && fill ? fill(lead.ref, kind) : null;
  return f ? { ref: f, rep: true } : null;
}
export const putLead = (host: string, lead: Lead | null): Change => (lead ? { key: K.hostLead(host), value: lead } : { key: K.hostLead(host), gone: true });
/** Whether a ref is one of the members or below one (the window's pick holds it — its current one moves; else it narrows). */
export function within(tree: Pick<TreeView, 'parent'>, ref: TargetRef, members: TargetRef[]): boolean {
  const key = (r: TargetRef) => `${r.root}|${r.kind}|${r.id}`;
  const ms = new Set(members.map(key));
  let r: TargetRef | null | undefined = ref;
  for (let i = 0; r && i < 16; i++) { if (ms.has(key(r))) return true; r = tree.parent(r); }
  return false;
}
