// What a process registers to have the frame (review S4-4 · C-17 — another process writes only this): its id and
// storage shape, its window kinds, its tree (for the resolve and the explorer), its roots, and its own commands.
// Everything else — the window id, storage, the bus, boards, the explorer's handling, the frame's words — is core's.
import type { Command } from '../commands/types';
import type { TreeSource } from '../frame/TreePane';
import type { Build } from '../sync/types';
import type { TreeView } from '../targets/tree';
import type { TargetRef } from '../targets/types';
import type { Kinds } from '../windows/kind';

/** A root the explorer shows (a data set in this app, a store in the invented one). */
export type Root = { id: string; name: string; n?: number; isDefault?: boolean };

export type AppTree = TreeView & {
  readonly version: number;
  subscribe(fn: () => void): () => void;
  rootRef(root: string): TargetRef;
};

export type AppDef = {
  /** The app id: storage `anda.<id>.ws<shape>.*`, the bus `anda.<id>.bus`, the tab's id `anda.<id>.win`. */
  id: string;
  shape: number;
  /** Term key of the app's name (the title line). */
  title: string;
  build?: Build;
  kinds: Kinds;
  tree: AppTree;
  roots(): Promise<Root[]>;
  /** The explorer's rows for the root in use (the other roots below — `go` switches). */
  explorer(o: { root: string; rootName: string; roots: Root[]; filter: string; filters: Record<string, string>; sort: string; go: (root: string) => void }): TreeSource;
  /** Term key of the explorer tree's name for assistive tech (UI_07 E-86). */
  explorerLabel?: string;
  /** The process's own commands (ARCH_05 6.4) — in the list after the frame's window commands; `place.ribbon` puts
   *  them on a tab (review S4-5 — no hand-made ribbon groups). */
  commands?: Command[];
  /** The explorer's kinds of filter (one choice each, '' = none) and sort keys (the first = the usual one) — their
   *  meaning is the process's, the panel · chips · memory are the frame's (UI_07 E-27 ~ E-33). Texts are term keys. */
  filters?: { id: string; term: string; options: { id: string; term: string }[] }[];
  sorts?: { id: string; term: string; chip?: string }[];
  /** The explorer's foot: what the set holds, in the process's words (UI_07 E-78). */
  summary?(members: TargetRef[]): { left: string; right?: string };
  /** A window head's target: the name of what it draws, in the process's words (review S4-12 — not the root's name). */
  targetName?(units: TargetRef[]): string;
  /** No root at all (nothing received yet): the words and the ways (UI_07 E-18). */
  emptyRoots?: { term: string; actions: { term: string; run: () => void }[] };
};
