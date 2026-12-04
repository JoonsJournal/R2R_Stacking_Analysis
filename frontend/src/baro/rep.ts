// rc6 '성분 바탕' 걸음 2 (걸음 0 §4-2 · U-174 · 검토 S7-87b §5-2): the selection → one bar — the app's one function. From the
// already read `parts.rep` answer (GET /eqview/base/rep — nothing reckoned here, no waiting): a model (or an equipment of one
// model) → its representative bar · a roll → its own · a bar → itself. The frame's filler (leadFill) uses it for the following
// Bar windows (core 0); the head line and the marks use it too. `repOn` off: none — the windows as they were.
import type { TargetRef } from '../core/targets/types';
import { dataStampOf, noteStamp } from './dataStamp';

/** U-176 · S7-87b §3-2: the one switch of the 성분 바탕 screens — on in the rc6 branch, merged into rc5 off. */
/** The one switch (repOn — with backend partsbase.ON). rc5: merged off — U-176 · S7-87b §3: on once its steps are accepted. */
export const REP = { on: true }; // (rc5: on — 검토 S7-98 §1 (12/4): the representative bar · roll accepted · with partsbase.ON)

export type RepBar = { uid: string; roll?: string; label: string; r: number; size?: number | null; n_cand: number; weak: boolean };
export type RepGroup = { why: string | null; n_rolls: number; n_bars: number; agree?: number | null; bar?: RepBar; far?: { uid: string; roll?: string; label: string; s: number };
  star?: { roll: string; q: number }; diff?: { roll: string; q: number; times: number | null; mark: '◆' | '◇' }; rank_why?: string;
  rolls: Record<string, { q: number | null; n: number; why?: string; bar?: RepBar; far?: { uid: string; label: string; s: number } }>; used?: number; total?: number; est_s?: number | null };
export type RepAnswer = { groups: Record<string, RepGroup>; version: number };
export type RepOf = { ref: TargetRef; info: RepBar; of: 'model' | 'roll'; group: string } | { why: string; group?: string };

/** The selection's one bar (pure). */
export function repOf(ans: RepAnswer | null | undefined, ref: TargetRef): RepOf {
  if (ref.kind === 'bar') return { why: 'bar' };
  if (!ans) return { why: 'missing' };
  const bar = (info: RepBar, of: 'model' | 'roll', group: string): RepOf => ({ ref: { root: ref.root, kind: 'bar', id: info.uid }, info, of, group });
  if (ref.kind === 'roll') {
    const [eq, model, ...rest] = ref.id.split('|');
    const g = ans.groups[`${eq}|${model}`];
    const r = g?.rolls?.[rest.join('|')];
    return r?.bar ? bar(r.bar, 'roll', `${eq}|${model}`) : { why: r?.why ?? g?.why ?? 'missing', group: `${eq}|${model}` };
  }
  const groups = ref.kind === 'product' ? [ref.id] : ref.kind === 'eq' ? Object.keys(ans.groups).filter((k) => k.split('|')[0] === ref.id) : [];
  if (groups.length !== 1) return { why: groups.length ? 'many' : 'none' }; // (an equipment of several models: no one bar)
  const g = ans.groups[groups[0]];
  return g?.bar ? bar(g.bar, 'model', groups[0]) : { why: g?.why ?? 'missing', group: groups[0] };
}

/** 걸음 2 뒤 절반 (걸음 0 §4-3): a bar → what it is the representative of (its equipment × model, or one roll of it) — none: null.
 *  The head line reads it (the window holds one bar; whether the bar came by the filler or was picked, it is the same bar). */
export function repWhose(ans: RepAnswer | null | undefined, uid: string): { group: string; g: RepGroup; info: RepBar; of: 'model' | 'roll'; roll?: string } | null {
  if (!ans) return null;
  for (const [group, g] of Object.entries(ans.groups)) {
    if (g.bar?.uid === uid) return { group, g, info: g.bar, of: 'model' };
    for (const [roll, r] of Object.entries(g.rolls ?? {})) if (r.bar?.uid === uid) return { group, g, info: r.bar, of: 'roll', roll };
  }
  return null;
}

// the answers already read — per data set (the frame's filler is synchronous: it reads what is here, never waits)
const kept = new Map<string, RepAnswer>();
const keptStamp = new Map<string, string | null>(); // (검토 S7-98 라: the data stamp the answer came with)
const asking = new Set<string>();
let poke: (() => void) | null = null;
/** The app's tree tells the windows to read again when an answer comes (baro/tree poke). */
export const onRepCame = (f: () => void) => { poke = f; };
/** The kept answer — none when the data set was loaded again since (another stamp seen): asked again, the old one never shown. */
export function repAnswer(root: string): RepAnswer | null {
  const a = kept.get(root);
  if (!a) return null;
  const now = dataStampOf(root), was = keptStamp.get(root) ?? null;
  if (now && was && now !== was) { kept.delete(root); keptStamp.delete(root); askRep(root); return null; }
  return a;
}

/** Ask the data set's answer once (again with `force` — a new base came); the windows read again when it comes. */
export function askRep(root: string, force = false): void {
  if (!REP.on || !root || asking.has(root) || (kept.has(root) && !force)) return;
  asking.add(root);
  let st: string | null = null;
  void fetch(`/api/eqview/base/rep?dataset=${encodeURIComponent(root)}`).then((r) => { st = r.headers?.get?.('X-Anda-Data') ?? null; noteStamp(root, st); return r.ok ? r.json() : null; }).then((a: RepAnswer | null) => {
    asking.delete(root);
    if (a && a.groups) { kept.set(root, a); keptStamp.set(root, st); poke?.(); }
  }).catch(() => { asking.delete(root); });
}

/** The frame's filler (core/app/lead LeadFill): a lead above a Bar window's level → its representative bar (none: as it is). */
export function repFill(above: TargetRef, kind: string): TargetRef | null {
  if (!REP.on || kind !== 'bar') return null;
  const a = repAnswer(above.root);
  if (!a) { askRep(above.root); return null; }
  const r = repOf(a, above);
  return 'ref' in r ? r.ref : null;
}

/** For the tests: forget what was read. */
export const _forget = () => { kept.clear(); keptStamp.clear(); asking.clear(); };
export const _keep = (root: string, a: RepAnswer, stamp: string | null = null) => { kept.set(root, a); keptStamp.set(root, stamp); };
