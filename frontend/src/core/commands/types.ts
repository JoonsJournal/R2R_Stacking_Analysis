// A command (docs/v070/arch/ARCH_05 6.4 — review S4-5): one list the ribbon, the keys, the menus and the search read.
// A command is found in the list when it runs — nothing keeps the function a button was drawn with (lesson 7).
import type { ReactNode } from 'react';
import type { Fence, TargetRef } from '../targets/types';

export type RibbonPlace = { tab: string; group: string; big?: boolean };

/** Where a command is shown — data, not code (ARCH_05 6.4 `place`). */
export type Place = {
  /** The explorer's rows only (걸음 2-5 · review S7-10 §1 1): a line that works on the tree (pick what is below · hide · delete)
   *  — not in a window's menu of the same thing. */
  treeOnly?: boolean;
  /** The ribbon: its tab and group (term keys); `big` = the large button. Groups come in the order first registered.
   *  A list: the same command in more than one place (DB 연결 on 파일 and 홈 — UI_08 R-17 · R-18). */
  ribbon?: RibbonPlace | RibbonPlace[];
  /** The key, written `Ctrl+.` · `F2` · `Shift+F10` (Ctrl also means ⌘ on a Mac). */
  key?: string;
  /** The window's tool row (step 11): its order, left first (UI_05 3장 — at most ten are drawn). */
  tools?: number;
  /** Kept in the window's tool row when the row is too long — it stays before the ⋯ list, never inside it (걸음 2-6 · review
   *  S6-22 §3: the button that opens the window's options). */
  toolsFixed?: boolean;
  /** The quick menu's group: `open` → `pick` → `edit` → `other` (UI_07 E-72 — the frame's order). */
  /** `pass`: the lines that carry what is picked to another analysis — one line with them under it, after the open lines
   *  (7단계 차례 0 걸음 2-3). */
  menu?: 'open' | 'pass' | 'pick' | 'edit' | 'other';
  /** The places of a window's quick menu this line shows at (a grid's `cell` · `row` · `col` · `region` · `empty`); none:
   *  the menu of a target (as before). */
  at?: string[];
  /** Only in a place's menu (a line with no meaning on a target alone — e.g. a region's). */
  placeOnly?: boolean;
  /** Found by the search (slice ③). */
  search?: boolean;
};

/** What a command is run with (ARCH_05 6.4 — the context). */
export type CmdCtx = {
  /** The window in use (none when no window). */
  win: string | null;
  /** The members of the set in use. */
  members: TargetRef[];
  fence?: Fence; setFence?: (f: Fence) => void; // (걸음 3-1: the set's fence — the filter: read · set, said with one step back)
  /** The set's current one, read only (검토 S7-156 §2: the app's gate lets a following window go to it before it refuses the pick). */
  cur?: TargetRef | null;
  /** What was pressed (a quick menu's row — ARCH_05 6.4 `hit`). */
  hit?: TargetRef;
  /** A place's menu (NOTE_1125 8.5 · 5단계 차례 3-가): the place (a grid's cell · row · col · region · empty) and its targets
   *  (a region's · a column's members — `hit` is the one under the pointer, if any). */
  place?: string;
  hits?: TargetRef[];
  /** The root in use (a process's command that goes elsewhere carries it — ARCH_07 6.1). */
  root?: string | null;
  /** Say one line on the board (the frame's said line). */
  say?(text: string): void;
  /** Show a dialog over the board (바뀐 것 · 정보 — UI_08 R-17 · R-27). */
  show?(title: string, body: ReactNode): void;
  /** Every command with a key (S7-174a — the key help reads the frame's own list, never a copy): id · term · key · scope. */
  keys?(): { id: string; term: string; key: string; scope: string }[];
  /** The kind of the window in use · its options (read · set where its scope keeps them) · its body's handlers (step 9). */
  kind?: string;
  opt?(key: string): unknown;
  setOpt?(key: string, value: unknown): void;
  /** Ask the window in use to do a command that needs its drawing: false when it cannot now. */
  view?(id: string): boolean;
  /** Whether the window can do a command that needs its drawing now (S4-50 — e.g. a span is chosen). */
  can?(id: string): boolean;
  /** 걸음 2-3 — a command that carries what is picked elsewhere: make these the set · open a window of a kind (on the
   *  set) · the kinds of the windows there are now (to open one only when none of its sort is there). */
  /** The menu is a window's (opened from its body — not the explorer's row): the tree's own lines are left out. */
  inWindow?: boolean;
  pickAll?(refs: TargetRef[]): void;
  /** What is picked *now* (the context's `members` are of the moment it was made) — for a command that finishes later:
   *  it looks before it acts, and drops what came late (review S7-7 §1 1). */
  picked?(): TargetRef[];
  /** Open a row of the explorer so what is under it shows (the new pick is seen there). */
  reveal?(ref: TargetRef): void;
  open?(kind: string): void;
  kinds?(): string[];
  /** Open the detail pane at a tab (표시 옵션 → its option tab — UI_05 3장 #8). */
  detail?(tab: 'target' | 'picked' | 'result' | 'option'): void;
};

/** A command as an app or a window kind writes it (S4-60 (ㄴ)): one that needs the window's drawing (`needs: 'view'`) may
 *  leave out `run` — it asks the window's handler of its own id (the name is written once: the command's id). */
export type CommandDef = Omit<Command, 'run'> & { run?(c: CmdCtx): void };

/** Why a command is off: a term key, or a term with its numbers. */
export type Off = string | { term: string; slots?: Record<string, string | number> };

export type Command = {
  id: string;
  /** Term key of the name; term key of the one-line meaning. */
  term: string;
  one?: string;
  icon?: string;
  scope: 'app' | 'kind' | 'window';
  /** Off now: the reason, or null when it can run. */
  when?(c: CmdCtx): Off | null;
  /** Pressed (a toggle · one of several). */
  on?(c: CmdCtx): boolean;
  run(c: CmdCtx): void;
  /** Changes the model only, or needs the window's drawing (a window in another browser window is asked — later). */
  needs?: 'model' | 'view';
  place?: Place;
  /** The window kind it belongs to (its options · its own commands): a quick menu shows it only for a window of that
   *  kind — another kind's rows are not listed off (5단계 차례 1 — they grew with each kind and pushed the frame's lines
   *  off the screen). */
  of?: string;
  /** In a quick menu only for these kinds of what was pressed (none = all). */
  targets?: string[];
  /** In a quick menu only while it can run (an offer for a case — F2 ⑤ "나란히 열기" when what is picked is mixed); the
   *  ribbon and the search still list it, off with its reason. */
  menuWhenOn?: boolean;
  /** Left out of a quick menu now (true) — the ribbon and the search still list it, off with its reason (7단계 차례 0
   *  걸음 2-1: a line that cannot be had from what is picked is not listed off in a menu). */
  hide?(c: CmdCtx): boolean;
  /** Its name in words when it depends on what was pressed ("선택에 더하기" / "선택에서 빼기"). */
  label?(c: CmdCtx): string;
  /** Words beside it in a menu when it has no key ("두 번 클릭") — a term key. */
  hint?: string;
  /** Kept off in this build, its place kept (U-46): the reason's term key. */
  later?: string;
  /** A small mark beside the name (a term key the app registers). */
  badge?: string;
  /** One of several values of one thing (a pick option's value — review S4-52): in a menu the values sit under its
   *  name ("Colour ▸ red · green · blue"). */
  parent?: { id: string; term: string };
};
