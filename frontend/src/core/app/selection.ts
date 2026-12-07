// What is chosen (review S4-14 — FrameApp split): the group's set, picking, Esc's target steps, emptying, the root in
// use and switching it. The model work is pure (`ensureSet` · `emptiedModel` · `offForState`) — unit tested.
import { newId } from '../platform';
import { act as targetAct, escape, pickAt, type Mods, type State, type TargetRef, type TargetsModel, type TargetSet } from '../targets';
import { keyOf, sameRef, type Fence } from '../targets/types';
import { t } from '../terms';
import type { Off } from '../commands';
import { K, value, type Change } from '../ws/model';
import { targetChanges, targetsOf, view, type Workspace } from '../ws/view';
import type { AppDef, Root } from './def';
import type { World } from './world';

export const GROUP = 'g1';

/** The group's set, made empty when there is none yet (a fresh workspace). */
export function ensureSet(tm: TargetsModel, group: string, id: () => string): TargetsModel {
  if (tm.groups[group]?.target && tm.sets[tm.groups[group].target]) return tm;
  const sid = id();
  const set: TargetSet = { id: sid, origin: { how: 'explorer' }, members: [], cur: null, span: null, fence: {}, kept: false, at: 0, by: '' };
  return { sets: { ...tm.sets, [sid]: set }, groups: { ...tm.groups, [group]: { target: sid, back: [] } } };
}

/** The set made empty; what it held goes one step back (#29 — 20 kept). */
export function emptiedModel(tm: TargetsModel, group: string, id: () => string): { model: TargetsModel; n: number } {
  const before = ensureSet(tm, group, id);
  const sid = before.groups[group].target;
  const n = before.sets[sid].members.length;
  return { n, model: { ...before, sets: { ...before.sets, [sid]: { ...before.sets[sid], members: [], cur: null, span: null } },
    groups: { ...before.groups, [group]: { ...before.groups[group], back: n ? [before.sets[sid], ...before.groups[group].back].slice(0, 20) : before.groups[group].back } } } };
}

/** A resolve's state as a command's reason (ARCH_05 6.4): null = it can be drawn (empty · loading too). */
export function offForState(st: State, words: Partial<Record<string, string>> = {}, kindName?: (kind: string) => string): Off | null {
  if (st.k === 'ok' || st.k === 'empty' || st.k === 'loading' || (st.k === 'mixed' && st.split)) return null; // (rc5 #4: groups drawn on one sheet)
  const own = words[st.k];
  if (own) return { term: own, slots: 'n' in st ? { n: st.n as number } : {} };
  if (st.k === 'over') return { term: 'core.state.over', slots: { n: st.n, max: st.max } };
  if (st.k === 'few') return { term: 'core.state.few', slots: { min: st.min } };
  if (st.k === 'unfit') return { term: 'core.state.unfit', slots: { n: st.refs.length } };
  if (st.k === 'mixed') return { term: 'core.state.mixed', slots: { kind: kindName?.(st.by) ?? st.by, n: st.groups.length } }; // (S7-57b §1-5: the kind's word, not its id)
  if (st.k === 'gone') return { term: 'core.state.gone', slots: { n: st.refs.length } };
  return `core.state.${st.k}`;
}

export type Selection = {
  tm: TargetsModel; set: TargetSet | undefined; members: TargetRef[]; membersKey: string;
  root: string | null; rootName: string;
  pick(ref: TargetRef, mods: Mods): void;
  pickAll(refs: TargetRef[]): void;
  /** Esc's target steps (ARCH_05 6.7 ③ ④ — the span, then the current one): true when something was let go. */
  escapeStep(): boolean;
  /** [✕ 선택 해제] (UI_07 E-79) — 2+: said, one step back (#29). */
  unpick(): void;
  /** UI_07 Q8: the tree to that root · the set empties (said · one step back) · windows stay. */
  switchRoot(to: string): void;
  isMember(r: TargetRef): boolean;
  /** 걸음 3-1 (U-152): the set's fence — the filter every window and the explorer read; set: said, with one step back. */
  fence: Fence; setFence(f: Fence): void;
  /** PageUp · PageDown (UI_02 B-21): the one ± 1 from index `at` among `units` (the one a paged window draws — the
   *  current one may be above them: a node drawn unit by unit) becomes the current one — false at an end. */
  step(units: TargetRef[], at: number, d: 1 | -1): boolean;
};

/** F2 ① (review S5-17 — the Fable read: `binding.set` was read by nobody): the set a window resolves against — the
 *  group's (the explorer's) when it follows, else its own bound set (null while that set is not there). */
export function setOfWindow(groupSet: TargetSet | null | undefined, sets: Record<string, TargetSet>, binding: { set: string } | undefined): TargetSet | null {
  return !binding || binding.set === 'follow' ? groupSet ?? null : sets[binding.set] ?? null;
}

/** F2 ②: a click in a window bound to its own set moves only that set's current one (the explorer's set and the other
 *  windows are not touched) — the change, or null when the window follows the group (the frame's one click rule). */
export function pickInOwnSet(w: Workspace, win: string, ref: TargetRef): Change[] | null {
  const b = w.windows[win]?.binding;
  if (!b || b.set === 'follow') return null;
  const set = w.sets[b.set];
  return set ? [{ key: K.set(b.set), value: { ...set, cur: ref } }] : null;
}

export function useSelection(def: AppDef, W: World, roots: Root[]): Selection {
  const tm = targetsOf(W.w);
  const sid = tm.groups[GROUP]?.target;
  const set = sid ? tm.sets[sid] : undefined;
  const members = set?.members ?? [];
  // the root in use: the model's (every tab the same), else the registered default, else the first
  const root = value<string>(W.ws.model, K.root()) ?? roots.find((d) => d.isDefault)?.id ?? roots[0]?.id ?? null;
  const ctx = () => ({ at: Date.now(), by: W.ws.by, newId, tree: def.tree });
  const said = (r: { said?: { k: string; n?: number } }) => { if (r.said?.k === 'replaced') W.setSay({ text: t('core.say.replaced', { n: r.said.n ?? 0 }), // (U-195: [되돌리기] — the group's one step back)
    act: { term: 'core.say.undo', run: () => { const now = targetsOf(view(W.ws.model)); W.act(targetChanges(now, targetAct(now, GROUP, { op: 'back' }, ctx()).model)); } } }); };
  return {
    tm, set, members, membersKey: members.map(keyOf).join('|'),
    root, rootName: roots.find((d) => d.id === root)?.name ?? root ?? '',
    pick: (ref, mods) => { const r = pickAt(ensureSet(tm, GROUP, newId), GROUP, ref, mods, ctx()); W.act(targetChanges(tm, r.model)); said(r); },
    pickAll: (refs) => { const r = targetAct(ensureSet(tm, GROUP, newId), GROUP, { op: 'replace', refs }, ctx()); W.act(targetChanges(tm, r.model)); said(r); },
    escapeStep: () => {
      if (!set) return false;
      const ch = targetChanges(tm, escape(tm, GROUP, ctx()).model);
      if (!ch.length) return false;
      W.act(ch);
      return true;
    },
    unpick: () => {
      const { model, n } = emptiedModel(tm, GROUP, newId);
      if (!n) return;
      W.act(targetChanges(tm, model));
      if (n > 1) W.setSay({ text: t('core.say.replaced', { n }) });
    },
    switchRoot: (to) => {
      const { model, n } = emptiedModel(tm, GROUP, newId); const sid2 = model.groups[GROUP].target;
      W.act([{ key: K.root(), value: to }, ...targetChanges(tm, { ...model, sets: { ...model.sets, [sid2]: { ...model.sets[sid2], fence: {} } } })]); // (the ids are that data set's)
      if (n) W.setSay({ text: t('core.say.switchedRoot', { n }) });
    },
    isMember: (r) => members.some((m) => sameRef(m, r)),
    fence: set?.fence ?? {},
    setFence: function setFence(f) { const was = set?.fence ?? {}; const r = targetAct(ensureSet(tm, GROUP, newId), GROUP, { op: 'fence', fence: f }, ctx());
      const side = Object.values(W.w.sets).filter((x) => x.origin.how === 'side').map((x) => ({ key: K.set(x.id), value: { ...x, fence: f } })); // (대조표 X6: the compare parts follow the filter)
      W.act([...targetChanges(tm, r.model), ...side]);
      W.setSay({ text: t('core.say.fenced'), undo: () => { W.setSay(undefined); setFence(was); } }); },
    step: (units, at, d) => { const to = units[at + d]; if (!to) return false; const r = targetAct(ensureSet(tm, GROUP, newId), GROUP, { op: 'cur', ref: to }, ctx()); W.act(targetChanges(tm, r.model)); return true; },
  };
}
