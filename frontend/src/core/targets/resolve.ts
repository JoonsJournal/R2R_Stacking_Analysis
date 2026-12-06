// resolve(set, takes, binding) → what a window draws and what the frame says (docs/v070/arch/ARCH_02 6.6).
// Pure: the tree comes in as a synchronous view (tree.ts), other sets through `setOf` (for bound slots).
import { ancestorOf, descend, kindChain, type TreeView } from './tree';
import { keyOf, parseKey, type Binding, type Fence, type Left, type Resolved, type State, type TargetRef, type TargetSet, type Takes, type Unit } from './types';

export type Slots = { main: Takes; more?: Record<string, Takes> };
export type ResolveOpt = { part?: 'marks' | 'whole'; setOf?: (id: string) => TargetSet | undefined; /** the data set in use (`takes.empty`) */ root?: TargetRef;
  /** 물음 ④ (검토 S7-93): a member the kind does not take → the app's one unit for it (what it has read · never waits) — none: unfit as before */ fill?: (member: TargetRef, unit: string) => TargetRef | null };

const emptyLeft = (): Left => ({ outside: [], renamed: [], widened: [], gone: [], unfit: [] });



/** Does this slot take a member of that kind (as it is, by going up, or by going down)? */
export function accepts(tree: TreeView, t: Takes, kind: string): boolean {
  if (kind === t.unit) return true;
  const up = kindChain(tree, kind); // kind is below the unit
  if (up.includes(t.unit)) return t.fit === 'up' || t.fit === 'both';
  const down = kindChain(tree, t.unit); // kind is above the unit
  if (down.includes(kind)) return (t.fit === 'down' || t.fit === 'both') && (!t.downFrom || t.downFrom.includes(kind));
  return false;
}

/** Find moved names again (kinds whose names can move); the tree answers by the anchors. */
function refind(tree: TreeView, members: TargetRef[], left: Left): TargetRef[] {
  const out: TargetRef[] = [];
  for (const m of members) {
    const f = tree.find(m);
    if (f.k === 'same') out.push(m);
    else if (f.k === 'renamed') { left.renamed.push({ from: m, to: f.to }); out.push(f.to); }
    else if (f.k === 'widened') { left.widened.push({ from: m, to: [f.to] }); out.push(f.to); }
    else if (f.k === 'split') { left.widened.push({ from: m, to: f.to }); for (const x of f.to) out.push(x); }
    else left.gone.push(m);
  }
  return out;
}

function one(set: TargetSet, members: TargetRef[], t: Takes, pick: Binding['pick'], tree: TreeView, opt: ResolveOpt): Resolved {
  const left = emptyLeft();
  const fence: Fence = set.fence;
  const base = (state: State, units: Unit[] = []): Resolved => ({
    units, part: 'whole', left, cur: { index: null, ref: set.cur }, n: { picked: members.length, units: units.length }, state,
    key: `${state.k}|${units.map((u) => keyOf(u.ref)).join(',')}`,
  });
  if (!members.length && t.empty === 'root' && opt.root) members = [opt.root]; // (S7-29 §3: nothing picked — the data set whole)
  if (!members.length) return base({ k: 'empty' });
  if (new Set(members.map((m) => m.root)).size > 1) return base({ k: 'otherRoot' });

  const found = refind(tree, members, left);
  if (!found.length) return base({ k: 'gone', refs: left.gone });

  // each member → the units it gives (as it is · up to its ancestor, the member a mark · down to the units below)
  const byKey = new Map<string, Unit>();
  const order: string[] = [];
  const add = (ref: TargetRef, from: TargetRef, mark: TargetRef | null) => {
    const k = keyOf(ref);
    let u = byKey.get(k);
    if (!u) { u = { ref, marks: [], from: [] }; byKey.set(k, u); order.push(k); }
    if (!u.from.some((f) => keyOf(f) === keyOf(from))) u.from.push(from);
    if (mark && !u.marks.some((x) => keyOf(x) === keyOf(mark))) u.marks.push(mark);
  };
  const wholeUnits = new Set<string>(); // units asked whole by some member (a mark from another member does not narrow them)
  for (const m of found) {
    // (검토 S7-97a 동기화 나 · 대조표 X2 · S06b: the set's current one inside this member — a unit: itself · above the unit: the fill of it)
    if (!accepts(tree, t, m.kind)) { const c0 = set.cur && set.cur.kind !== m.kind ? ancestorOf(tree, set.cur, m.kind) : null, u = c0 && keyOf(c0) === keyOf(m) ? set.cur : null;
      const f = u ? (u.kind === t.unit ? u : opt.fill?.(u, t.unit) ?? opt.fill?.(m, t.unit)) : opt.fill?.(m, t.unit); if (f && f.kind === t.unit) { add(f, m, null); wholeUnits.add(keyOf(f)); } else left.unfit.push(m); continue; }
    if (m.kind === t.unit) {
      const inside = tree.inFence(m, fence);
      if (inside === undefined) return base({ k: 'loading' });
      if (!inside) { left.outside.push(m); continue; }
      add(m, m, null); wholeUnits.add(keyOf(m));
      continue;
    }
    if (kindChain(tree, m.kind).includes(t.unit)) { // the member is below the unit: up, the member stays a mark
      const a = ancestorOf(tree, m, t.unit);
      if (a === undefined) return base({ k: 'loading' });
      if (!a) { left.unfit.push(m); continue; }
      const inside = tree.inFence(m, fence);
      if (inside === undefined) return base({ k: 'loading' });
      if (!inside) { left.outside.push(m); continue; }
      const keepMark = !t.mark || t.mark.includes(m.kind);
      add(a, m, keepMark ? m : null);
      if (!keepMark) wholeUnits.add(keyOf(a));
      continue;
    }
    const d = descend(tree, m, t.unit, fence); // the member is above the unit: down, inside the fence
    if (d === undefined) return base({ k: 'loading' });
    for (const u of d) { add(u, m, null); wholeUnits.add(keyOf(u)); }
  }
  if (!byKey.size) return left.unfit.length && !left.outside.length ? base({ k: 'unfit', refs: left.unfit }) : base({ k: 'empty' });

  let units = order.map((k) => byKey.get(k)!);
  for (const u of units) if (wholeUnits.has(keyOf(u.ref))) u.marks = [];
  if ((t.order ?? 'picked') === 'tree') {
    const rank = (u: Unit) => tree.rank(u.ref) ?? Number.MAX_SAFE_INTEGER;
    units = [...units].sort((a, b) => rank(a) - rank(b));
  }

  // the current unit: the unit that is the current node, or holds it
  let curIndex: number | null = null;
  if (set.cur) {
    const ck = keyOf(set.cur);
    curIndex = units.findIndex((u) => keyOf(u.ref) === ck || u.marks.some((x) => keyOf(x) === ck));
    if (curIndex < 0) {
      const a = ancestorOf(tree, set.cur, t.unit);
      curIndex = a ? units.findIndex((u) => keyOf(u.ref) === keyOf(a)) : -1;
    }
    if (curIndex < 0) curIndex = null;
  }

  // the same ancestors (e.g. one group above) — split by it, or refuse
  let state: State = { k: 'ok' };
  // NOTE (review S3-7): when mixed groups are shown split, the upper end is not checked per group yet — each group
  // could draw past `max`. Filled in at stage 5 with the first window that splits (the matrix); see the skipped test.
  for (const by of t.same ?? []) {
    const groups = new Map<string, Unit[]>();
    for (const u of units) {
      const a = ancestorOf(tree, u.ref, by);
      if (a === undefined) return base({ k: 'loading' });
      const g = a ? keyOf(a) : '';
      groups.set(g, [...(groups.get(g) ?? []), u]);
    }
    if (groups.size > 1) {
      state = { k: 'mixed', by, groups: [...groups.keys()], ...(t.mixed === 'split' ? { split: true as const } : {}) };
      if ((t.mixed ?? 'refuse') === 'refuse') units = [];
      break;
    }
  }

  const total = units.length;
  let pages: TargetRef[] | undefined; // (paged: every unit — PageUp · PageDown step through them, UI_02 B-21)
  if (state.k === 'ok' && t.min != null && total < t.min) state = { k: 'few', min: t.min };
  // over the upper end: page (the current one only) or refuse — never a silent first n (rule 1, REQ-본-18)
  if (state.k === 'ok' && t.over === 'page' && t.pageMax != null && total > t.pageMax) { // (F3: paged, but not past this)
    state = { k: 'over', n: total, max: t.pageMax };
    units = [];
  } else if (state.k === 'ok' && t.max != null && total > t.max) {
    state = { k: 'over', n: total, max: t.max };
    pages = t.over === 'page' ? units.map((u) => u.ref) : undefined;
    units = t.over === 'page' ? [units[curIndex ?? 0]] : [];
  }
  // the window's binding: all · the current one · one fixed member
  let shown: number | null = curIndex; // the unit drawn when one is drawn — the frame writes "i / n" (review S3-6)
  if (state.k === 'ok' || state.k === 'over') {
    if (pick === 'cur' && units.length > 1) { shown = curIndex ?? 0; units = [units[shown]]; }
    else if (typeof pick === 'object') {
      const all = order.map((k) => byKey.get(k)!);
      const i = units.findIndex((u) => keyOf(u.ref) === pick.fixed || u.from.some((x) => keyOf(x) === pick.fixed));
      if (i < 0) {
        // the fixed member is no longer in the set: say so, never an empty picture with ok (review S3-5)
        const gone = all.find((u) => keyOf(u.ref) === pick.fixed)?.ref ?? parseKey(pick.fixed);
        return { ...base({ k: 'gone', refs: gone ? [gone] : [] }), n: { picked: members.length, units: total } };
      }
      shown = i;
      units = [units[i]];
    }
  }
  if (state.k === 'over' && t.over === 'page' && shown === null) shown = 0;

  const hasMarks = units.some((u) => u.marks.length);
  const want = opt.part ?? (t.part === 'whole' ? 'whole' : 'marks');
  const part: 'marks' | 'whole' = hasMarks && want === 'marks' && t.part !== 'whole' ? 'marks' : 'whole';
  const keyParts = units.map((u) => `${keyOf(u.ref)}[${u.marks.map(keyOf).join('+')}]`).join(',');
  const withFence = part === 'whole' ? `|f:${JSON.stringify(set.fence)}` : '';
  const withCur = t.way === 'page' || t.way === 'one' ? `|c:${set.cur ? keyOf(set.cur) : ''}` : '';
  return {
    units, part, left, cur: { index: shown, ref: set.cur }, n: { picked: members.length, units: total }, state, ...(pages ? { pages } : {}),
    key: `${state.k}|${part}|${keyParts}${withFence}${withCur}`,
  };
}

/** The main slot's answer (with `more` for named slots — shape; a window with one slot is unchanged). */
export function resolve(set: TargetSet, takes: Takes | Slots, binding: Binding, tree: TreeView, opt: ResolveOpt = {}): Resolved {
  const slots: Slots = 'main' in takes ? takes : { main: takes };
  if (!slots.more) return one(set, set.members, slots.main, binding.pick, tree, opt);
  // members are dealt to the slot whose kind takes them; the main slot first (ARCH_02 6.6 rule 6)
  const dealt: Record<string, TargetRef[]> = { '': [] };
  const names = Object.keys(slots.more);
  for (const n of names) dealt[n] = [];
  for (const m of set.members) {
    if (accepts(tree, slots.main, m.kind)) { dealt[''].push(m); continue; }
    const n = names.find((x) => accepts(tree, slots.more![x], m.kind));
    dealt[n ?? ''].push(m); // nobody takes it: the main slot reports it as unfit
  }
  const main = one(set, dealt[''], slots.main, binding.pick, tree, opt);
  const more: Record<string, Resolved> = {};
  for (const n of names) {
    const b = binding.more?.[n];
    const bound = b && b.set !== 'follow' ? opt.setOf?.(b.set) : undefined;
    more[n] = bound ? one(bound, bound.members, slots.more[n], b!.pick, tree, opt) : one(set, dealt[n], slots.more[n], b?.pick ?? 'all', tree, opt);
  }
  return { ...main, more, key: [main.key, ...names.map((n) => `${n}=${more[n].key}`)].join('#') };
}

/** The units of a fingerprint (`Resolved.key` — the question's `target`), for an adapter that turns a question into an
 *  address (ARCH_04 7 — the first implementation): the unit and its marks, in order. Ids may hold `|` (a process's own
 *  ids), so the state and part are taken from the front and the fence and the current one from the back. */
export function unitsOfKey(key: string): { ref: TargetRef; marks: TargetRef[] }[] {
  const main = key.split('#')[0];
  const a = main.indexOf('|');
  const b = a < 0 ? -1 : main.indexOf('|', a + 1);
  if (b < 0) return [];
  let body = main.slice(b + 1);
  for (const tail of ['|c:', '|f:']) { const i = body.lastIndexOf(tail); if (i >= 0) body = body.slice(0, i); }
  if (!body) return [];
  return body.split(/\],(?=[^,\]]*\/[^,]*:)/).map((x) => (x.endsWith(']') ? x : `${x}]`)).flatMap((x) => {
    const m = /^(.*)\[(.*)\]$/.exec(x);
    const ref = m ? parseKey(m[1]) : null;
    return ref ? [{ ref, marks: m![2] ? m![2].split('+').flatMap((k) => { const r = parseKey(k); return r ? [r] : []; }) : [] }] : [];
  });
}

/** F2 ⑤: the members split by their ancestor of kind `by` (the kind's `same`), in the order first met — null while an
 *  ancestor is not known yet (the tree is still reading). A member with no such ancestor goes alone. */
export function splitBy(tree: TreeView, members: TargetRef[], by: string): { key: string; members: TargetRef[] }[] | null {
  const out = new Map<string, TargetRef[]>();
  for (const m of members) {
    const a = ancestorOf(tree, m, by);
    if (a === undefined) return null;
    const k = a ? keyOf(a) : keyOf(m);
    out.set(k, [...(out.get(k) ?? []), m]);
  }
  return [...out].map(([key, ms]) => ({ key, members: ms }));
}

