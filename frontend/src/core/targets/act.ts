// The one write path for targets: act(op) and pickAt (docs/v070/arch/ARCH_02 6.3 · 6.7). Pure reducers over the
// part of the workspace model that holds sets and sync groups; the caller stores the result and sends it on the bus.
import { ancestorOf, type TreeView } from './tree';
import { keyOf, sameRef, type Fence, type Origin, type TargetRef, type TargetSet } from './types';

/** A sync group's target: one set id, and one step back (ARCH_02 6.3 — the first implementation keeps one). */
export type Group = { target: string; back: TargetSet[] };
export type TargetsModel = { sets: Record<string, TargetSet>; groups: Record<string, Group> };
export type Ctx = { at: number; by: string; newId: () => string; tree: TreeView };

export type Op =
  | { op: 'replace'; refs: TargetRef[] }
  | { op: 'toggle'; ref: TargetRef }
  /** `add`: keep what is chosen and add the range (Ctrl + Shift — UI_07 Q4). */
  | { op: 'range'; a: TargetRef; b: TargetRef; add?: boolean }
  | { op: 'remove'; ref: TargetRef }
  | { op: 'clear' }
  | { op: 'cur'; ref: TargetRef | null }
  /** Move the current one among the window's units (from its resolve); stops at the ends. */
  | { op: 'step'; d: 1 | -1; units: TargetRef[] }
  | { op: 'span'; a: TargetRef; b: TargetRef }
  | { op: 'unspan' }
  | { op: 'make'; origin: Origin; members: TargetRef[]; name?: string; kept?: boolean; show?: boolean }
  | { op: 'fence'; fence: Fence }
  | { op: 'back' }
  | { op: 'keep'; id: string; name?: string }
  | { op: 'drop'; id: string }
  | { op: 'show'; id: string };

/** What the frame says after an act (never silently — REQ-본-21 · lesson 12). */
export type Said =
  | { k: 'replaced'; n: number } // n ≥ 2 members were overwritten: one line + [되돌리기]
  | { k: 'already-in'; of: TargetRef } // Ctrl+click on a node inside a member: the member stays
  | { k: 'end'; d: 1 | -1 } // stepping stopped at an end
  | { k: 'no-back' }
  | { k: 'unknown' }; // the tree did not know yet (a range across nodes not loaded)

export type Result = { model: TargetsModel; said?: Said; made?: string };

const uniq = (refs: TargetRef[]): TargetRef[] => {
  const seen = new Set<string>();
  return refs.filter((r) => (seen.has(keyOf(r)) ? false : (seen.add(keyOf(r)), true)));
};

/** Is `ref` a member, or below a member? Returns that member. */
export function memberOf(set: TargetSet, ref: TargetRef, tree: TreeView): TargetRef | null {
  for (const m of set.members) {
    if (sameRef(m, ref)) return m;
    const a = ancestorOf(tree, ref, m.kind);
    if (a && sameRef(a, m)) return m;
  }
  return null;
}

const COVERS = new Set(['replace', 'range', 'clear']);
const CHANGES = new Set(['replace', 'toggle', 'range', 'remove', 'clear']);

export function act(model: TargetsModel, groupId: string, o: Op, c: Ctx): Result {
  const g = model.groups[groupId];
  if (!g) throw new Error(`no sync group ${groupId}`);
  const sets = { ...model.sets };
  const groups = { ...model.groups };
  let set = sets[g.target];
  let group: Group = { ...g };
  const stamp = (s: TargetSet): TargetSet => ({ ...s, at: c.at, by: c.by });

  if (o.op === 'show') {
    if (!sets[o.id]) return { model };
    groups[groupId] = { target: o.id, back: set ? [set] : [] };
    return { model: { sets, groups } };
  }
  if (o.op === 'make') {
    const id = c.newId();
    sets[id] = { id, name: o.name, origin: o.origin, members: uniq(o.members), cur: null, span: null, fence: set?.fence ?? {}, kept: !!o.kept, at: c.at, by: c.by };
    if (o.show !== false) groups[groupId] = { target: id, back: set ? [set] : [] };
    return { model: { sets, groups }, made: id };
  }
  if (o.op === 'keep') { if (sets[o.id]) sets[o.id] = stamp({ ...sets[o.id], kept: true, name: o.name ?? sets[o.id].name }); return { model: { sets, groups } }; }
  if (o.op === 'drop') {
    if (Object.values(groups).some((x) => x.target === o.id)) return { model }; // a set a group looks at is not dropped
    delete sets[o.id];
    return { model: { sets, groups } };
  }
  if (!set) throw new Error(`no set ${g.target}`);
  if (o.op === 'back') {
    const prev = g.back[0];
    if (!prev) return { model, said: { k: 'no-back' } };
    sets[prev.id] = stamp({ ...prev, fence: set.fence }); // (걸음 3-1: the filter in use stays — a pick undone is not a filter undone)
    groups[groupId] = { target: prev.id, back: [] };
    return { model: { sets, groups } };
  }

  // changing the members of a kept set: a new temporary copy takes the change (the kept one is never overwritten)
  if (CHANGES.has(o.op) && set.kept) {
    const id = c.newId();
    set = { ...set, id, name: undefined, kept: false, origin: { how: set.origin.how, by: c.by, of: set.id } };
    sets[id] = set;
    group = { target: id, back: [] };
  }
  const before = set;
  let said: Said | undefined;
  let next: TargetSet = set;
  switch (o.op) {
    case 'replace': next = { ...set, members: uniq(o.refs), cur: null, span: null }; break;
    case 'toggle': {
      const has = set.members.some((m) => sameRef(m, o.ref));
      const members = has ? set.members.filter((m) => !sameRef(m, o.ref)) : [...set.members, o.ref];
      next = { ...set, members, cur: has && sameRef(set.cur, o.ref) ? null : set.cur };
      break;
    }
    case 'range': {
      const between = c.tree.between(o.a, o.b, set.fence);
      if (!between) return { model, said: { k: 'unknown' } };
      next = { ...set, members: uniq(o.add ? [...set.members, ...between] : between), cur: o.b, span: null };
      break;
    }
    case 'remove': next = { ...set, members: set.members.filter((m) => !sameRef(m, o.ref)), cur: sameRef(set.cur, o.ref) ? null : set.cur }; break;
    case 'clear': next = { ...set, members: [], cur: null, span: null }; break;
    case 'cur': next = { ...set, cur: o.ref }; break;
    case 'step': {
      const i = o.units.findIndex((u) => sameRef(u, set.cur) || (set.cur ? sameRef(ancestorOf(c.tree, set.cur, u.kind) ?? null, u) : false));
      const j = (i < 0 ? 0 : i) + (i < 0 ? 0 : o.d);
      if (j < 0 || j >= o.units.length) return { model, said: { k: 'end', d: o.d } };
      next = { ...set, cur: o.units[j] };
      break;
    }
    case 'span': next = { ...set, span: { a: o.a, b: o.b } }; break;
    case 'unspan': next = { ...set, span: null }; break;
    case 'fence': next = { ...set, fence: o.fence }; break;
  }
  if (COVERS.has(o.op)) {
    group = { ...group, back: [before] };
    if (before.members.length >= 2 && !sameMembers(before, next)) said = { k: 'replaced', n: before.members.length };
  }
  sets[next.id] = stamp(next);
  groups[groupId] = group;
  return { model: { sets, groups }, said };
}

const sameMembers = (a: TargetSet, b: TargetSet) =>
  a.members.length === b.members.length && a.members.every((m, i) => sameRef(m, b.members[i]));

/** `anchor`: where a Shift range starts — the explorer keeps its own (the row pressed last, UI_07 Q4); without it the
 *  current one (charts and tables). */
export type Mods = { ctrl?: boolean; shift?: boolean; anchor?: TargetRef | null; from?: 'explorer' }; // (from: U-195 — the explorer's plain click)

/** The one click rule for every window and the explorer (ARCH_02 6.7, Q15 answer (가) — review S3-1). */
export function pickAt(model: TargetsModel, groupId: string, ref: TargetRef, mods: Mods, c: Ctx): Result {
  const set = model.sets[model.groups[groupId].target];
  const inside = memberOf(set, ref, c.tree);
  if (mods.shift) {
    const a = mods.anchor ?? set.cur ?? ref;
    // the range stays on the anchor's level: a node below it is taken at the anchor's kind (UI_07 E-43)
    const b = a.kind === ref.kind ? ref : ancestorOf(c.tree, ref, a.kind) ?? ref;
    return act(model, groupId, { op: 'range', a, b, add: !!mods.ctrl }, c);
  }
  if (mods.ctrl) {
    if (inside && !sameRef(inside, ref)) { // below a member: the member stays, the node becomes the current one
      const r = act(model, groupId, { op: 'cur', ref }, c);
      return { ...r, said: { k: 'already-in', of: inside } };
    }
    return act(model, groupId, { op: 'toggle', ref }, c);
  }
  if (inside && mods.from !== 'explorer') return act(model, groupId, { op: 'cur', ref }, c); // (U-195: the explorer's plain click is always that one — below a member too · a window's stays 'the current one')
  const r = act(model, groupId, { op: 'replace', refs: [ref] }, c);
  return { ...act(r.model, groupId, { op: 'cur', ref }, c), said: r.said };
}

/** One step of Esc for targets (REQ-본-6): let go of the span, then the current one. Members are never emptied. */
export function escape(model: TargetsModel, groupId: string, c: Ctx): Result & { done: 'span' | 'cur' | null } {
  const set = model.sets[model.groups[groupId].target];
  if (set.span) return { ...act(model, groupId, { op: 'unspan' }, c), done: 'span' };
  if (set.cur) return { ...act(model, groupId, { op: 'cur', ref: null }, c), done: 'cur' };
  return { model, done: null };
}

/** ◀ ▶ in a window bound to one fixed member: changes only that window's binding (ARCH_02 6.6 rule 4). */
export function stepFixed(fixedKey: string, units: TargetRef[], d: 1 | -1): { fixed: string } | { end: 1 | -1 } {
  const i = units.findIndex((u) => keyOf(u) === fixedKey);
  const j = i + d;
  if (i < 0 || j < 0 || j >= units.length) return { end: d };
  return { fixed: keyOf(units[j]) };
}
