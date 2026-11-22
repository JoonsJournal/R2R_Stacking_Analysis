// A command (docs/v070/arch/ARCH_05 6.4 — review S4-5): one list the ribbon, the keys, the menus and the search read.
// A command is found in the list when it runs — nothing keeps the function a button was drawn with (lesson 7).
import type { TargetRef } from '../targets/types';

/** Where a command is shown — data, not code (ARCH_05 6.4 `place`). */
export type Place = {
  /** The ribbon: its tab and group (term keys); `big` = the large button. Groups come in the order first registered. */
  ribbon?: { tab: string; group: string; big?: boolean };
  /** The key, written `Ctrl+.` · `F2` · `Shift+F10` (Ctrl also means ⌘ on a Mac). */
  key?: string;
  /** The quick menu's group (later — slice ③). */
  menu?: string;
  /** Found by the search (slice ③). */
  search?: boolean;
};

/** What a command is run with (ARCH_05 6.4 — the context). */
export type CmdCtx = {
  /** The window in use (none when no window). */
  win: string | null;
  /** The members of the set in use. */
  members: TargetRef[];
};

export type Command = {
  id: string;
  /** Term key of the name; term key of the one-line meaning. */
  term: string;
  one?: string;
  icon?: string;
  scope: 'app' | 'kind' | 'window';
  /** Off now: the reason (a term key), or null when it can run. */
  when?(c: CmdCtx): string | null;
  /** Pressed (a toggle · one of several). */
  on?(c: CmdCtx): boolean;
  run(c: CmdCtx): void;
  /** Changes the model only, or needs the window's drawing (a window in another browser window is asked — later). */
  needs?: 'model' | 'view';
  place?: Place;
  /** Kept off in this build, its place kept (U-46): the reason's term key. */
  later?: string;
  /** A small mark beside the name (a term key the app registers). */
  badge?: string;
};
