// The bus envelope (docs/v070/arch/ARCH_03 6.3). One channel per app; same-window views read the model directly.

/** The envelope's own shape version — an unknown one is dropped. The app's build goes in `here`. */
export const V = 1;

/** Kinds: the model's four (`set · grp · win · ws` — ARCH_01 6.3), signals (`ptr · live`), catching up
 *  (`hello · have · need`), presence (`here · bye · focus`), `reload`, and asking another browser window (`ask · ans`). */
export type Kind = 'set' | 'grp' | 'win' | 'ws' | 'ptr' | 'live' | 'hello' | 'have' | 'need' | 'here' | 'bye' | 'focus' | 'reload' | 'ask' | 'ans';
export const MODEL_KINDS: ReadonlySet<Kind> = new Set<Kind>(['set', 'grp', 'win', 'ws']);

export type Msg = {
  v: number;
  t: Kind;
  /** The sending browser window. */
  from: string;
  /** The sender's running number (every message) — signals keep only the newest per sender. */
  seq: number;
  /** The act time (model messages and `reload`). */
  at?: number;
  /** What the message is about: the model key, or the signal's key. */
  key?: string;
  // No `root` here (review S3-43): a target is a set of pointers, and every pointer carries its root (core/targets
  // `TargetRef.root`). The same fact in two places could disagree. Lesson 4 (a window drawing another data set's
  // set as its own) is held by resolve: two roots in one set → `otherRoot`; one other root → its units keep that
  // root (core/targets/resolve.test.ts "lesson 4").
  /** Only for this browser window (`have · need · ans` and the bodies sent for a `need`). */
  to?: string;
  body?: unknown;
};

/** A model message's body: who acted, and the value or the tombstone. */
export type ModelBody = { by: string; value?: unknown; gone?: true };

/** This app's build: windows of another build do not talk (ARCH_03 6.3 S2-8). `made` = when the build was made. */
export type Build = { name: string; made: number; shape: number };

/** What `here` carries. */
/** `page`: made anew each time a page starts — a duplicated tab copies the id (sessionStorage) but never the page;
 *  the later-born one takes a new id (review S4-6). */
export type Here = { build: Build; frame: boolean; owner?: string; page?: { token: string; born: number } };

/** One other browser window as this one sees it. `absent`: no news for 7 s — only marked, nothing is removed
 *  (sleeping tabs freeze their timers — review S2-12 ③). `other`: another build — nothing is taken from it. */
export type Peer = Here & { seen: number; absent: boolean; other: boolean };

/** The channel: posting reaches every other browser window of the app, never the sender. */
export type Channel = { post(m: Msg): void; listen(fn: (m: Msg) => void): void; close(): void };
