// What a process registers to have the frame (review S4-4 · C-17 — another process writes only this): its id and
// storage shape, its window kinds, its tree (for the resolve and the explorer), its roots, and its own commands.
// Everything else — the window id, storage, the bus, boards, the explorer's handling, the frame's words — is core's.
import type { ReactNode } from 'react';
import type { Up } from '../ws/load';
import type { LeadFill } from './lead';
import type { ComponentType } from 'react';
import type { CmdCtx, CommandDef, Off } from '../commands/types';
import type { HeadPart } from '../frame';
import type { TreeSource } from '../frame/TreePane';
import type { Job, Server } from '../results/types';
import type { Build } from '../sync/types';
import type { TreeView } from '../targets/tree';
import type { Fence, TargetRef } from '../targets/types';
import type { Kinds } from '../windows/kind';

/** A root the explorer shows (a data set in this app, a store in the invented one). */
export type Root = { id: string; name: string; n?: number; isDefault?: boolean;
  /** G9 §3: the root's version as the server says it (when it last changed) — a workspace file keeps it and compares. */ stamp?: string | null };

export type AppTree = TreeView & {
  readonly version: number;
  subscribe(fn: () => void): () => void;
  rootRef(root: string): TargetRef;
};

export type AppDef = {
  /** The app id: storage `anda.<id>.ws<shape>.*`, the bus `anda.<id>.bus`, the tab's id `anda.<id>.win`. */
  id: string;
  shape: number;
  /** The steps up from an older shape (`ups[n]`: n → n + 1 — rc5 #1: 1 → 2, the 작업판 become tabs). */
  ups?: Record<number, Up>;
  /** rc5 #1 (S9a §5-2 · S7-63 Q3): how many windows of a `gl` kind are drawn at once (none: 4). */
  glMax?: number;
  /** U-174 (S7-71a): fills a following window's level below the frame's '지금 묶음' (lead.ts LeadFill) · `term`: the head's
   *  words for it (`{name}` — the app's term). None: the window is left as it is. */
  leadFill?: { fill: LeadFill; term: string };
  /** Term key of the app's name (the title line). */
  title: string;
  build?: Build;
  kinds: Kinds;
  tree: AppTree;
  roots(): Promise<Root[]>;
  /** The results adapter (ARCH_04 6.5): the frame's one result store asks through it (step 7). */
  server?: Server;
  /** The server's jobs (the status line's count and its list — S4-32): read on a period · stopped for everyone · named. */
  jobs?: { list(): Promise<Job[]>; stop(id: string): Promise<void>; name(j: Job): string;
    /** A job's own buttons in the list, before [계산 중지…] (S4-25 §2 (다) — e.g. [기다리지 않기] · [받기]). */
    actions?(j: Job): { id: string; term: string; run: () => void }[];
    /** The app's own rows (done and not yet taken — S4-25: a file let go and made since), after the server's. */
    extra?(): Job[] };
  /** The explorer's rows for the root in use (the other roots below — `go` switches). */
  explorer(o: { root: string; rootName: string; roots: Root[]; filter: string; filters: Record<string, string>; sort: string; go: (root: string) => void; fence: Fence }): TreeSource;
  /** The app's chips on the title line's right, before the theme (8단계 §4 — e.g. where the viewer is · where the data is from). */
  titleChips?(o: { root: string | null }): ReactNode;
  /** Term key of the explorer tree's name for assistive tech (UI_07 E-86). */
  explorerLabel?: string;
  /** 걸음 3-2 (U-152): the app's filter slice — the frame places it (under the explorer's head) and keeps the fence; the app says what it means. */
  Slice?: ComponentType<{ root: string; fence: Fence; setFence: (f: Fence) => void; where: 'explorer' | 'window'; pickRoot?: () => void }>;
  headLine?: /* 걸음 3-3: the parts under a window's head (one line by order — tight when they do not fit) */ (o: { win: string; kind: string; units: TargetRef[]; members: TargetRef[]; root: string | null; fence: Fence; setFence: (f: Fence) => void; pinned: boolean; unpin: () => void; pick?: (ref: TargetRef) => void /* (rc6 걸음 2: a press in the head line = a press in the window — as the body's pick) */ }) => HeadPart[];
  /** The process's own ribbon tabs, between 홈 and 보기 (UI_08 R-1): a unit's colour name (R-2) · not yet: why (R-3). */
  tabs?: { id: string; term: string; unit?: string; soon?: string; /** the groups' order (term keys) — else first registered */ groups?: string[] }[];
  /** 검토 S7-58 §4 (M1): the kinds whose open line sits on 홈 — none: every kind (as before). The others: their own tabs · the search. */
  homeKinds?: string[];
  /** The groups' order on the frame's own tabs (`tab.file` · `tab.home` …), term keys. */
  groupOrder?: Record<string, string[]>;
  /** The process's own commands (ARCH_05 6.4) — in the list after the frame's window commands; `place.ribbon` puts
   *  them on a tab (review S4-5 — no hand-made ribbon groups). */
  commands?: CommandDef[];
  /** The app's say over a kind's open line, before the kind's own resolve (7단계 차례 0 걸음 2-1): off with its reason ·
   *  left out of a quick menu. Null: nothing to say (the resolve decides, as before). */
  gate?(kind: string, c: CmdCtx): { off: Off | null; hide: boolean; /** the table's ↑ — off to open from here, but an open window follows (reads a level up) */ up?: boolean; /** 검토 S7-57d: open these parts side by side (the app decides that and which — the frame only opens them). */ side?: TargetRef[][] } | null;
  /** Words after a quick menu's head for what is picked or pressed (걸음 2-2 — e.g. how a mixed pick is read); null: none. */
  menuHead?(c: CmdCtx): string | null;
  /** A build for the work: the kinds not done open their windows (marked) — else they go to the old frame (ARCH_07 6.2). */
  unfinished?(): boolean;
  /** The term of the old frame's mark on a command that goes there (the same as the app's own such commands). */
  oldBadge?: string;
  /** 별도 창 걸음 0 (switch): a tab let go outside the browser window opens as a separate window · off: as before */ sepWin?: boolean;
  /** G9 (S8 rc9 걸음 0 · 9단계 남은 몫): three switches, each off = as before. `sepTabs` §1 — a separate window holds several
   *  windows as tabs (its menu '별도 창으로 ▸' · a tab dropped on an open separate window) · `layouts` §2 — 창 배치 저장 ·
   *  불러오기 · `wsFile` §3 — 작업 공간 파일. */
  g9?: { sepTabs?: boolean; layouts?: boolean; wsFile?: boolean };
  /** G9 §3: term key of the save window's line on what the file holds (the app's words for the names that go in · none: the
   *  frame's). */
  wsNote?: string;
  /** The explorer's kinds of filter (one choice each, '' = none) and sort keys (the first = the usual one) — their
   *  meaning is the process's, the panel · chips · memory are the frame's (UI_07 E-27 ~ E-33). Texts are term keys. */
  filters?: { id: string; term: string; options: { id: string; term: string }[] }[];
  sorts?: { id: string; term: string; chip?: string }[];
  /** The explorer's foot: what the set holds, in the process's words (UI_07 E-78). */
  summary?(members: TargetRef[]): { left: string; right?: string };
  /** A window head's target: the name of what it draws, in the process's words (review S4-12 — not the root's name). */
  /** `from`: what was picked that these were read from, when it is not the units themselves (a window that reads one level
   *  up — U-153): the app may say so in the name. */
  targetName?(units: TargetRef[], from?: TargetRef[]): string;
  /** A node's whole name for a menu's head and a list (UI_07 E-61 — with its parents' names). */
  who?(ref: TargetRef): string;
  /** The detail pane's target tab: names and values of these (UI_08 D-13 · D-22 · D-23 — one, or a sum and each). */
  detailRows?(refs: TargetRef[]): [string, string][];
  /** Enter · "…에서 열기" (NOTE_1125 8.4 · 5단계 차례 3-가): the first window for a target's kind (none: the list's first). */
  firstOf?: Record<string, string>;
  /** The kinds the detail pane has words for (UI_07 E-71 — others: "다음 판에서"). */
  detailKinds?: string[];
  /** The result tab when no window gives one yet (UI_08 Q4 — e.g. "진단은 옛 틀에서 엽니다" + [진단 열기]). */
  resultSay?(refs: TargetRef[]): { term: string; action?: { term: string; run: () => void };
    /** Said instead of `term` when the window followed already shows its result's line (S4-25 §2 (나)). */ more?: string } | null;
  /** rc9 §5: a line above the detail pane's '결과' — per state the count of the rows a result marks `data-band="<id>"` ·
   *  pressed: only those rows. The ids · term keys · colours are the app's. None: no line. */
  resultBand?: { id: string; term: string; color: string }[];
  /** The search's own groups over the app's tree, within what was received (UI_08 Q-4 ~ Q-9): `cur` is the current
   *  one (Q11 — a line found from the current one's place). A line may be off with its reason. Texts are words. */
  search?(text: string, o: { root: string | null; cur: TargetRef | null }): { id: string; head: string; icon?: string; total: number;
    items: { ref?: TargetRef; text: string; sub?: string; off?: string }[] }[];
  /** The search box's place words (Q-1), a term key. */
  searchPlace?: string;
  /** The start panel's cards (H-5 · H-6): the command each opens (an `open.<kind>` or one to the old frame). */
  start?: { cmd: string; icon: string; unit?: string }[];
  /** No root at all (nothing received yet): the words and the ways (UI_07 E-18). */
  emptyRoots?: { term: string; actions: { term: string; run: () => void }[] };
};
