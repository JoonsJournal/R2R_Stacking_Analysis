// The window kinds (docs/v070/arch/ARCH_05 6.1): what a kind declares, and the one fixed list an app registers — not
// loaded on demand, so a build carries every kind and a test can walk them all. Step 2 ① of stage 4 uses the fields
// the frame reads now; the others are typed places the first model window fills (ARCH_05 6.9 steps).
import type { CmdCtx, CommandDef, RibbonPlace } from '../commands/types';
import type { ReactNode } from 'react';
import type { Mods } from '../targets/act';
import type { Fence, Resolved, Takes, TargetRef } from '../targets/types';
import { hasTerm } from '../terms';

/** What a window body is given (ARCH_05 6.3): the resolve's answer and its own options — nothing else. */
export type BodyProps = { resolved: Resolved; opt: Record<string, unknown>; setOpt: (key: string, value: unknown) => void; win: string;
  fence: Fence; setFence: (f: Fence) => void; // (걸음 3-5: the set's filter — the window reads its period there)
  /** The sync group's view values that are not options (the zoom — UI_05 2.2): read and set, the group's windows together. */
  view: { get: (key: string) => unknown; set: (key: string, value: unknown) => void;
    /** While it changes (a wheel, a drag): shown in the group's windows and sent, not kept — `set` the last one (S4-36).
     *  `ptr`: the pointer (many a second — told to `sub` only, the frame is not drawn again). */
    live: (key: string, value: unknown, t?: 'live' | 'ptr') => void;
    sub: (key: string, fn: () => void) => () => void };
  /** The one click rule (ARCH_02 6.7 — the frame decides what a click does, not the window). */
  pick: (ref: TargetRef, mods: Mods) => void;
  /** Several at once — one act, one step back (검토 S7-164 §6 ②: a program's pick, e.g. a card's 'these' — not a press). */
  pickMany?: (refs: TargetRef[]) => void;
  /** The frame's quick menu for this target at the point (step 6 — never a menu of the window's own). */
  menu: (at: TargetRef | MenuAt, x: number, y: number) => void;
  /** A double click (U-43): the detail pane looks at this target (step 8) · 검토 S8-9a Q-1: on that tab (none: 대상). */
  look: (ref: TargetRef, tab?: 'target' | 'picked' | 'result' | 'option') => void;
  /** 5단계 (review S5-11 (다)): open a window of another kind for what is chosen — as its ribbon command `open.<kind>`. */
  open?: (kind: string, at?: Record<string, unknown>) => void; // (at: the group's view values the window opens on — review S7-57b #6)
  /** F2 ④: the window is bound to its own set (opened side by side with others of its group) — what only such windows share. */
  bound?: boolean;
  /** rc5 #2 (rc5 #2 걸음 0 §2): what was pressed here becomes the frame's '지금 묶음' — the following windows read their level of
   *  it (null: let it go). The window's own pick is not changed by it. */
  lead?: (ref: TargetRef | null) => void;
  /** U-178: the frame's '지금 묶음' itself (not its level) while this window follows it — to read only (null: none). */
  leadRef?: TargetRef | null;
  /** The frame's tooltip for what is under the pointer in the drawing (step 8 — `hit` · `tip`): lines, or null. */
  tip: (lines: string[] | null, x: number, y: number) => void;
  /** What the frame shows for the window (step 11 — ARCH_05 6.5): the head's conclusion · the notes at the tool row's right
   *  (the point · the span · the condition …). Told again when it changes. */
  report?: (r: WinReport) => void;
  /** The frame's one line (what just happened — a file given, a long job started: 12-나). */
  say?: (text: string) => void;
  /** S9a §5-2: the WebGL windows drawn beside this one are at `AppDef.glMax` — that number (0: room for one more). */
  glFull?: number };

/** A window's words for its frame (step 11): the head's one line and the tool row's notes. */
/** A place's quick menu (NOTE_1125 8.5): where (`place`), the target under the pointer (`ref`), the place's targets (`refs` —
 *  a region's · a column's), its head's words (`head` — the window's). */
export type MenuAt = { place: string; ref?: TargetRef | null; refs?: TargetRef[]; head?: string };
export type WinReport = { line?: string | null;
  /** A × after the head's line (review S5-4 ④ — e.g. the group's period: let go from any window that asks in it): its
   *  tooltip's term and the window's handler it runs (by id — the report is compared as text). */
  lineClear?: { term: string; cmd: string } | null;
  notes?: { id: string; text: string; short?: { name: string; one?: string; text?: string }; late?: boolean }[];
  /** It draws on a WebGL canvas now (a kind without `gl` that shows 3D only at times) — counted as one of `glMax`. */ gl?: boolean };

/** An option of a kind (ARCH_05 6.2 — the scope decides where its value lives: ARCH_01 6.1). */
/** A window kind's option (ARCH_05 6.2 — stage 4 step 3): whose it is (`scope` — where it lives, ARCH_01 6.1), its form
 *  and first value, whether the computation reads it (`calc` — changing it asks again), whether it stays when the window
 *  goes to another target (`onTarget`), and where it is placed (`place` — data; the rule is UI_05). */
export type OptionDef = {
  key: string; term: string; scope: 'window' | 'kind' | 'group' | 'app'; initial: unknown; calc?: boolean;
  /** The first value as the app's settings say it (read when it is needed — step 7: rc8 took three from the server's
   *  settings); `initial` is the value until they are known, and what the registration checks. */
  firstFrom?: () => unknown;
  /** pick = one of `values` · flag = on / off · number (`min` ~ `max`, `step`) · list = a list (null = all) · range = a span or none */
  type?: 'pick' | 'flag' | 'number' | 'list' | 'range';
  /** A pick's values; `icon` · `short` (a term key — the word on the window's tool row, e.g. 홀) for the tool row. */
  values?: { id: string; term: string; icon?: string; short?: string }[];
  /** On the window's tool row as one button that shows the value now and goes to the next (UI_05 3장 #1 — 값 종류). */
  toolsOne?: boolean;
  /** A range written as text (review S4-50 — the detail pane's field): its reading (undefined: not a value it takes,
   *  with why as a term key in `why`), its words, presets (term · value). */
  parse?: (s: string) => { v: unknown } | { why: string };
  text?: (v: unknown) => string;
  presets?: { term: string; value: unknown }[];
  /** A list's choices (review S4-50 — check boxes in the detail pane; null = all). */
  choices?: { id: string; term: string }[];
  min?: number; max?: number; step?: number;
  onTarget?: 'keep' | 'reset';
  /** `tools`: on the window's tool row — a number is its order (left first — UI_05 3장; true = after the numbered). */
  place?: { tools?: boolean | number; ribbon?: boolean; detail?: boolean; menu?: boolean };
};

export type WindowKind = {
  id: string;
  /** Term key of the name (its icon and one-line meaning live with the term · `icon`). */
  term: string;
  icon: string;
  /** The analysis unit (a registered colour band name), or none. */
  unit?: string;
  takes: Takes;
  options: OptionDef[];
  Body: (p: BodyProps) => ReactNode;
  /** The smallest size — below it the box scrolls (REQ-본-8). */
  min: { w: number; h: number };
  /** rc5 #1 (S9a §5-2): it draws on a WebGL canvas — the frame draws at most `AppDef.glMax` of these at once. */
  gl?: true;
  /** rc5 #2 (rc5 #2 걸음 0 §2-1): the tree kind this window reads of the frame's '지금 묶음' — a following window draws that
   *  level of it (filled upward by the tree) instead of the pick; the lead without that level (above it) leaves the window
   *  as it is. None: the window does not follow the lead. */
  follows?: string;
  /** S8-24b §2 ①: nothing picked — its body is drawn with no unit (it shows its own way in) instead of the frame's 'pick' line. */
  bodyWhenEmpty?: boolean;
  /** Term keys: a kind not in this build stays in its place, off with its reason (U-46); its one-line meaning. */
  off?: string; one?: string;
  /** Window options a new window of this kind takes from the window it is opened from (the same key — a window option of
   *  both · a value this kind allows): what the user looked at goes on (U-27 — e.g. the value kind). */
  carry?: string[];
  /** Only from these kinds (none: from any kind that has the key) — a key two kinds share with other meanings is not carried. */
  carryFrom?: string[];
  /** The places of its quick menu where its options' lines show (NOTE_1125 8.5 — 12 lines; none: every place). */
  optionsAt?: string[];
  /** Its window is done — the seven steps (ARCH_05 6.9 · ARCH_07 6.2 — "켬", step 15). A kind not done opens the old
   *  frame's screen (`toOld`) in a build given out, with the old frame's mark; a build for the work (`AppDef.unfinished`)
   *  opens its window, marked as being made. */
  done?: boolean;
  toOld?: (c: CmdCtx) => void;
  /** Its own words for a resolve state, instead of the frame's (term keys — e.g. why units from two groups are refused,
   *  in the process's words: U-49). */
  words?: Partial<Record<'over' | 'few' | 'mixed' | 'unfit' | 'otherRoot' | 'gone', string>>;
  /** A command offered as a button under its refusal words while that command can run (걸음 2-4 — its id · the button's
   *  name, a term key): the way on from what it does not take. */
  offer?: { cmd: string; term: string };
  /** More places on the ribbon for its open command, beside the frame's windows group (the analysis tab where the
   *  hand looks for it — review S4-22). */
  ribbon?: RibbonPlace[];
  /** The window's own commands (step 9 — its buttons and its quick menu rows; `scope: 'window'`). Its options are
   *  commands by themselves (core/windows/optionCommands). */
  commands?: CommandDef[];
  /** The operations of this window that the frame's map does not have or does otherwise (ARCH_05 6.1 `map` · 6.6 —
   *  step 12): the keys (as written: `Ctrl` is ⌘ on a Mac) and a term key of what they do. Shown by the window's [?]. */
  map?: { keys: string; does: string }[];
  /** What the window's view values (the group's zoom …) are tied to (ARCH_05 6.1 `keep` · ARCH_01 6.1 `for` · UI_05 Q5 —
   *  step 12): a value kept for another fingerprint is not used (the window looks at the whole again). None: not tied. */
  keep?: (r: Resolved) => string;
  /** The view keys `keep` ties (none named: every one). A value that names its own target (the group's choice — a target
   *  and its part) is not tied: the other kinds of the group read it too (차례 5 걸음 6). */
  keepKeys?: string[];
  /** F2 ③: the group's keys (view values · group options) a window of this kind keeps to itself when it is bound to its
   *  own set (opened side by side for another group of what was picked — its current one is not the others'). */
  ownWhenBound?: string[];
  /** NOTE_1201b §2 (ARCH_05 6.1's place for 'detail'): what a kind puts in the detail pane's tabs while the pane follows a
   *  window of it — drawn with that window's own props (the same questions · the group's values), so the tab and the body
   *  agree. target: under the app's rows · picked: instead of the frame's list · result: under the window's line. None: the
   *  frame's as before. */
  detail?: DetailParts;
  /** Later steps (ARCH_05 6.1): Marks · exports. */
};

/** A tab's part (NOTE_1201b §2): the window's BodyProps → what the tab shows — drawn as a component (its own hooks). */
export type DetailPart = (p: BodyProps) => ReactNode;
export type DetailTabKey = 'target' | 'picked' | 'result';
export type DetailParts = Partial<Record<DetailTabKey, DetailPart>>;
/** The tabs a kind fills (pure — the frame's own content stays where the kind gives none). */
export const detailTabsOf = (k: Pick<WindowKind, 'detail'> | undefined): DetailTabKey[] =>
  (['target', 'picked', 'result'] as const).filter((x) => !!k?.detail?.[x]);

export type Kinds = { list: WindowKind[]; get(id: string): WindowKind | undefined };

/** The app's one list of kinds — checked at once: ids and option keys unique, every text a registered term. */
export function defineKinds(list: WindowKind[]): Kinds {
  const errors = checkKinds(list);
  if (errors.length) throw new Error(`window kinds: ${errors.join(' · ')}`);
  const byId = new Map(list.map((k) => [k.id, k]));
  return { list, get: (id) => byId.get(id) };
}

export function checkKinds(list: WindowKind[]): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const k of list) {
    if (ids.has(k.id)) out.push(`id ${k.id} twice`);
    ids.add(k.id);
    if (!hasTerm(k.term)) out.push(`${k.id}: term ${k.term} not registered`);
    if (!k.takes?.unit) out.push(`${k.id}: no takes`);
    if (!(k.min?.w > 0 && k.min?.h > 0)) out.push(`${k.id}: no min size`);
    const keys = new Set<string>();
    for (const o of k.options) {
      if (keys.has(o.key)) out.push(`${k.id}: option ${o.key} twice`);
      keys.add(o.key);
      if (!hasTerm(o.term)) out.push(`${k.id}: option term ${o.term} not registered`);
      if (!['window', 'kind', 'group', 'app'].includes(o.scope)) out.push(`${k.id}: option ${o.key} scope ${o.scope}`);
      for (const v of o.values ?? []) if (!hasTerm(v.term)) out.push(`${k.id}: option ${o.key} value term ${v.term} not registered`);
      if (o.type === 'pick' && !(o.values ?? []).some((v) => v.id === o.initial)) out.push(`${k.id}: option ${o.key} first value not among its values`);
    }
  }
  return out;
}
