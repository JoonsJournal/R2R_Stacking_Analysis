// The bus between browser windows (docs/v070/arch/ARCH_03 6.3 – 6.5 · ARCH_01 6.5). No owner: every browser window
// holds a replica of the model (core/ws) and the later (at, by) wins per key. The bus only carries:
//   - model messages, sent only from a person's act (`act`) — what was received is never sent again (6.4);
//   - signals (`ptr · live`) — the newest per sender and key, never kept in the model;
//   - catching up without waiting: `hello` → every holder answers `have` (keys and stamps only) → `need` to one
//     holder per key → that holder sends the bodies. A `have` that comes late is merged by the same rule (6.5);
//   - presence: `here` every 3 s, `bye` on closing, `focus` for the window in use. "Absent" removes nothing;
//   - another build: nothing is taken from it; an older build of the same storage shape stops writing (S2-8);
//   - `reload` (many keys at once — read storage again) and `ask · ans` (a command that needs the other's picture).
import { busKind, needed, type Applied, type Change, type Envelope, type Ws } from '../ws/model';
import { MODEL_KINDS, V, type Channel, type Here, type Kind, type ModelBody, type Msg, type Peer } from './types';

/** Presence timing (ARCH_03 6.5 — the old frame's values). */
export const HERE_EVERY = 3000;
export const ABSENT_AFTER = 7000;
/** An `ask` without an answer in this time is said, not waited for (6.3). */
export const ASK_WAIT = 500;
/** A window not heard of for this long leaves the list (only the list — the model keeps everything; review S3-7). */
export const FORGET_AFTER = 60 * 60 * 1000;

export type SyncOn = {
  /** Model keys another window changed (merged into the replica). While hidden: once, when visible again. */
  model?(keys: string[]): void;
  /** A signal: the newest per sender and key. While hidden: only the last one per key, when visible again. */
  signal?(t: 'ptr' | 'live', key: string, body: unknown, from: string): void;
  /** Another window wrote many keys to storage at once: read it again and merge. */
  reload?(at: number): void;
  /** The list of other browser windows changed (arrived · left · absent · another build). */
  peers?(p: ReadonlyMap<string, Peer>): void;
  /** The window in use changed (null: it went away — no other is chosen by itself). */
  focus?(id: string | null): void;
  /** Another browser window asks this one (a command that needs this window's picture). Return the answer. */
  ask?(body: unknown, from: string): unknown;
  /** A newer build of the same storage shape is open: this window stops writing storage (read only). */
  readOnly?(by: Peer): void;
  /** This page shared its id with an earlier-born page (a duplicated tab): it now acts as `id` (review S4-6). */
  renamed?(id: string): void;
};

export type SyncOpt = {
  /** This browser window's id (the `by` of its acts). */
  me: string;
  here: Here;
  ws: Ws;
  channel: Channel;
  now?: () => number;
  after?: (ms: number, fn: () => void) => () => void;
  /** A new window id (time + Math.random) — for a page that finds its id taken. */
  newId?: () => string;
  on?: SyncOn;
};

export type Sync = {
  /** A person's act: stamp and keep it (core/ws), then send it. The only way model messages leave this window. */
  act(changes: Change[]): Applied;
  /** A signal (pointer · a value while dragging). */
  signal(t: 'ptr' | 'live', key: string, body: unknown): void;
  /** The person touched a window's body or head: it is the window in use, in every browser window. */
  focus(id: string): void;
  /** Many keys were written to storage at `at`: tell the others to read it again. */
  reload(at: number): void;
  /** Ask another browser window; null when it does not answer in time. */
  ask(to: string, body: unknown, ms?: number): Promise<unknown>;
  /** Catch up again (woken · a part of the window's link turned on again). */
  hello(): void;
  /** Every 3 s: `here`, absent marks, and waking up after a frozen timer. */
  tick(): void;
  /** The browser window was hidden or shown. Shown again: catch up. */
  hidden(h: boolean): void;
  /** Closing: `bye`. */
  close(): void;
  readonly peers: ReadonlyMap<string, Peer>;
  readonly focused: string | null;
  /** This window's id now. */
  readonly me: string;
};

export function openSync(o: SyncOpt): Sync {
  const now = o.now ?? Date.now;
  const after = o.after ?? ((ms, fn) => { const t = setTimeout(fn, ms); return () => clearTimeout(t); });
  const on = o.on ?? {};
  const peers = new Map<string, Peer>();
  const lastSeq = new Map<string, number>(); // `${from}|${t}|${key}` → the newest signal number taken
  const asked = new Map<string, { at: number; by: string }>(); // key → the stamp already asked for
  const waiting = new Map<number, (v: unknown) => void>(); // ask number → resolve
  let seq = 0;
  let focused: string | null = null;
  let focusFrom: string | null = null;
  let isHidden = false;
  let lastTick = now();
  const heldModel = new Set<string>();
  const heldSignal = new Map<string, { t: 'ptr' | 'live'; key: string; body: unknown; from: string }>();

  let me = o.me;
  const post = (m: Omit<Msg, 'v' | 'from' | 'seq'>) => o.channel.post({ v: V, from: me, seq: ++seq, ...m });
  const sendModel = (key: string, e: { at: number; by: string; value?: unknown; gone?: true }, to?: string) => {
    const body: ModelBody = e.gone ? { by: e.by, gone: true } : { by: e.by, value: e.value };
    post({ t: busKind(key), key, at: e.at, body, ...(to ? { to } : {}) });
  };
  const tellModel = (keys: string[]) => {
    if (!keys.length) return;
    if (isHidden) { for (const k of keys) heldModel.add(k); return; }
    on.model?.(keys);
  };
  const setFocus = (id: string | null, from: string | null) => {
    if (focused === id && focusFrom === from) return;
    focused = id; focusFrom = from; on.focus?.(id);
  };
  const lostFocusOf = (from: string) => { if (focusFrom === from) setFocus(null, null); };

  const meet = (from: string, h: Here) => {
    const known = peers.get(from);
    const other = h.build.name !== o.here.build.name;
    const p: Peer = { ...h, seen: now(), absent: false, other };
    peers.set(from, p);
    if (!known || known.absent !== p.absent || known.other !== p.other) on.peers?.(peers);
    // an older build stops writing the storage it shares with a newer one (same shape — ARCH_03 6.3 · ARCH_06 6.3)
    if (other && h.build.shape === o.here.build.shape && h.build.made > o.here.build.made && o.ws.writable) {
      o.ws.writable = false;
      on.readOnly?.(p);
    }
  };

  const take = (m: Msg) => {
    if (!m || m.v !== V) return; // an unknown envelope
    if (m.from === me) {
      // my own coming back — unless another page carries my id (a duplicated tab copies sessionStorage): the later-born
      // page takes a new id and says here + hello again; the earlier one keeps it (review S4-6)
      const h = m.t === 'here' ? (m.body as Here).page : undefined;
      const mine = o.here.page;
      if (h && mine && h.token !== mine.token && (mine.born > h.born || (mine.born === h.born && mine.token > h.token))) {
        me = (o.newId ?? (() => `${me}-${mine.token}`))();
        o.ws.by = me;
        on.renamed?.(me);
        post({ t: 'here', body: o.here });
        post({ t: 'hello' });
      } else if (h && mine && h.token !== mine.token) post({ t: 'here', body: o.here }); // the earlier page answers, so the later one learns it
      return;
    }
    if (m.to && m.to !== me) return;
    if (m.t === 'here') { meet(m.from, m.body as Here); return; }
    if (m.t === 'bye') { peers.delete(m.from); lostFocusOf(m.from); on.peers?.(peers); return; }
    // a newcomer learns at once who is here (and which build) — not 3 s later, when it may already have taken messages
    // of another build. Presence crosses builds; nothing else does.
    if (m.t === 'hello') post({ t: 'here', body: o.here });
    const seen = peers.get(m.from);
    if (seen?.other) return; // another build: nothing is taken from it
    // a window not met yet (its build unknown): no model message and no signal is taken from it (review S3-42).
    // Nothing is lost — once its `here` comes, `have` / `need` bring what it holds, and its signals are momentary.
    if (!seen && (MODEL_KINDS.has(m.t) || m.t === 'ptr' || m.t === 'live')) return;
    if (seen) { seen.seen = now(); if (seen.absent) { seen.absent = false; on.peers?.(peers); } }
    if (MODEL_KINDS.has(m.t)) {
      const b = m.body as ModelBody | undefined;
      if (typeof m.key !== 'string' || typeof m.at !== 'number' || !b || typeof b.by !== 'string') return; // malformed
      asked.delete(m.key); // the body came: a later `have` may ask again
      const env: Envelope = b.gone ? { key: m.key!, at: m.at!, by: b.by, gone: true } : { key: m.key!, at: m.at!, by: b.by, value: b.value };
      tellModel(o.ws.receive([env]));
      return;
    }
    switch (m.t as Kind) {
      case 'ptr': case 'live': {
        const id = `${m.from}|${m.t}|${m.key}`;
        if ((lastSeq.get(id) ?? -1) >= m.seq) return; // a late signal
        lastSeq.set(id, m.seq);
        const s = { t: m.t as 'ptr' | 'live', key: m.key!, body: m.body, from: m.from };
        if (isHidden) heldSignal.set(`${m.t}|${m.key}`, s);
        else on.signal?.(s.t, s.key, s.body, s.from);
        return;
      }
      case 'hello': post({ t: 'have', to: m.from, body: o.ws.heads() }); return;
      case 'have': {
        const theirs = m.body as Record<string, { at: number; by: string }>;
        // ask only once per stamp: of many holders answering, one gives each body
        const keys = needed(o.ws.model, theirs).filter((k) => {
          const a = asked.get(k);
          return !a || theirs[k].at > a.at || (theirs[k].at === a.at && theirs[k].by > a.by);
        });
        for (const k of keys) asked.set(k, theirs[k]);
        if (keys.length) post({ t: 'need', to: m.from, body: keys });
        return;
      }
      case 'need': for (const k of m.body as string[]) { const e = o.ws.model.get(k); if (e) sendModel(k, e, m.from); } return;
      case 'focus': setFocus((m.body as { id: string }).id, m.from); return;
      case 'reload': on.reload?.(m.at!); return;
      case 'ask': {
        const q = m.body as { n: number; body: unknown };
        const a = on.ask?.(q.body, m.from);
        if (a !== undefined) post({ t: 'ans', to: m.from, body: { n: q.n, body: a } });
        return;
      }
      case 'ans': { const a = m.body as { n: number; body: unknown }; waiting.get(a.n)?.(a.body); waiting.delete(a.n); return; }
      default: return;
    }
  };
  o.channel.listen(take);

  const sync: Sync = {
    act(changes) {
      const r = o.ws.apply(changes);
      for (const e of r.sent) sendModel(e.key, e);
      return r;
    },
    signal(t, key, body) { post({ t, key, body }); },
    focus(id) { setFocus(id, me); post({ t: 'focus', body: { id } }); },
    reload(at) { post({ t: 'reload', at }); },
    ask(to, body, ms = ASK_WAIT) {
      const n = ++seq;
      return new Promise((resolve) => {
        waiting.set(n, resolve);
        after(ms, () => { if (waiting.delete(n)) resolve(null); });
        post({ t: 'ask', to, body: { n, body } });
      });
    },
    // a new round: what was asked before and never came (its holder closed) is asked again (review S3-41)
    hello() { asked.clear(); post({ t: 'hello' }); },
    tick() {
      const t = now();
      const frozen = t - lastTick > ABSENT_AFTER; // my own timer was frozen (a sleeping tab): catch up
      lastTick = t;
      post({ t: 'here', body: o.here });
      if (frozen) sync.hello();
      let changed = false;
      for (const [id, p] of peers) {
        if (!p.absent && t - p.seen > ABSENT_AFTER && !frozen) { p.absent = true; changed = true; lostFocusOf(id); }
        if (t - p.seen > FORGET_AFTER && !frozen) { peers.delete(id); changed = true; } // closed without bye
      }
      if (changed) on.peers?.(peers);
    },
    hidden(h) {
      isHidden = h;
      if (h) return;
      if (heldModel.size) { const k = [...heldModel]; heldModel.clear(); on.model?.(k); }
      for (const s of heldSignal.values()) on.signal?.(s.t, s.key, s.body, s.from);
      heldSignal.clear();
      post({ t: 'here', body: o.here });
      sync.hello();
    },
    close() { post({ t: 'bye' }); o.channel.close(); },
    get peers() { return peers; },
    get focused() { return focused; },
    get me() { return me; },
  };
  // start: draw at once from storage (done by the caller with core/ws load) — and at the same time say here and hello
  post({ t: 'here', body: o.here });
  sync.hello();
  return sync;
}
