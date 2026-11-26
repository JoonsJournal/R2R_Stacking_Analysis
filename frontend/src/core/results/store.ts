// The result store of one browser window (docs/v070/arch/ARCH_04 6.3 – 6.7). Windows never fetch: they watch a
// question and read their cell. One ask per question however many windows watch it; an answer is filed under its
// own question, so a late one can never land in the wrong window; the old picture stays only for the same
// question (stale), never for another one beyond the veil.
import { AskError, type Answer, type Cell, type CellState, type Job, type Piece, type Question, type Server, type Stamp } from './types';

/** After this the cell says "waiting (n s)" with its queue and stages (ARCH_04 6.4). */
export const WAIT_AFTER = 3000;
/** A 5xx or network failure is asked once more after this (rc8 `api.ts`). */
export const RETRY_AFTER = 1000;
/** Storage bound (an estimate — ARCH_04 6.3): entries no window reads go first. */
export const MAX_BYTES = 64 * 1024 * 1024;

/** The key of a question: its fields in a fixed order (object keys sorted), the piece last. */
export function qkey(q: Question, piece: Piece): string {
  const norm = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === 'object') {
      const o: Record<string, unknown> = {};
      for (const k of Object.keys(v as object).sort()) o[k] = norm((v as Record<string, unknown>)[k]);
      return o;
    }
    return v;
  };
  return JSON.stringify([norm(q), piece]);
}

type Entry = { key: string; q: Question; piece: Piece; stamp?: Stamp; data?: unknown; at: number; bytes: number; stale: boolean };
/** `waits`: false after [기다리지 않기] — the question is kept so [다시 계산] can ask it again (review S3-45). */
type Watch = { win: string; q: Question | null; piece: Piece; key: string | null; visible: boolean; start: 'auto' | 'ask'; started: boolean; waits: boolean; cell: Cell; tell: (c: Cell) => void };
type Flight = { key: string; job?: Job; tries: number; cancelled?: 'mine' | 'stopped'; since: number };

export type ResultsOpt = {
  server: Server;
  /** This browser window's waiter id (time + Math.random — never a secure-only API). */
  waiter: string;
  now?: () => number;
  after?: (ms: number, fn: () => void) => void;
  maxBytes?: number;
  /** An answer for another root was dropped (said once — lessons 4 · 33). */
  onWrongRoot?: (q: Question, stamp: Stamp) => void;
  /** The server restarted (said once by the frame). */
  onRestart?: () => void;
  /** The data of a root changed: "자료가 바뀌어 다시 계산합니다" (said once). */
  onDataChanged?: (root: string) => void;
  /** The settings an analysis reads changed (said once: "다른 곳에서 바꿈 — …"). */
  onSettingsChanged?: (what: string) => void;
  /** The server could not be reached / is reached again — for the status line ("서버와 끊겼습니다 (n초)"). Cells stay
   *  waiting meanwhile (ARCH_04 6.7 ②). */
  onConnection?: (ok: boolean, since: number) => void;
  /** The jobs list of each poll (the status line's count and list read this one list — review S4-44). */
  onJobs?: (jobs: Job[]) => void;
};

export type Results = {
  /** Watch a question for a window (null = no question: the resolve was not ok). Returns the stop function. */
  watch(win: string, q: Question | null, piece: Piece, tell: (c: Cell) => void, o?: { visible?: boolean; start?: 'auto' | 'ask' }): () => void;
  /** The window was shown or hidden — hidden windows do not ask. */
  visible(win: string, v: boolean): void;
  /** [계산] / [다시 계산] for a window. */
  start(win: string): void;
  /** [기다리지 않기]: this place stops waiting; the job runs on if others wait. */
  leave(win: string): Promise<void>;
  /** [계산 중지…] after the confirmation: the job stops for everyone. */
  stop(jobId: string): Promise<void>;
  /** The page goes (pagehide): every job this page waits for is told — let go after the server's grace (a reload asks
   *  again within it; a closed window is let go then — review S5-17). */
  pageGone(): void;
  /** The timer step: changing → waiting after 3 s; polls the jobs this window waits for. */
  tick(): Promise<void>;
  /** The status line's read of the jobs list: stamps and restarts. */
  poll(): Promise<void>;
  /** The settings of an analysis changed (this window saved them, or the list said so): its results go stale — only
   *  those whose stamp is not `digest` (all of that analysis when no digest is known). */
  settingsChanged(what: string, digest?: string): void;
  cell(win: string): Cell | undefined;
  /** For tests and the status line: the bytes kept. */
  readonly bytes: number;
};

export function openResults(o: ResultsOpt): Results {
  const now = o.now ?? Date.now;
  const after = o.after ?? ((ms, fn) => { setTimeout(fn, ms); });
  const maxBytes = o.maxBytes ?? MAX_BYTES;
  const kept = new Map<string, Entry>();
  const flights = new Map<string, Flight>();
  const watches = new Map<string, Watch>();
  let bytes = 0;
  let boot: string | null = null;
  const dataNow: Record<string, string> = {};
  const treeNow: Record<string, string> = {};
  const setNow: Record<string, string> = {};
  let lostSince: number | null = null;
  const reached = (ok: boolean) => {
    if (ok && lostSince !== null) { lostSince = null; o.onConnection?.(true, now()); }
    else if (!ok && lostSince === null) { lostSince = now(); o.onConnection?.(false, lostSince); }
  };
  /** Make kept results stale and show again what windows read of them. */
  const staleWhere = (hit: (e: Entry) => boolean) => {
    let any = false;
    for (const e of kept.values()) if (!e.stale && hit(e)) { e.stale = true; any = true; }
    if (any) for (const w of watches.values()) if (w.waits && w.key && kept.get(w.key)?.stale && w.cell.state === 'ready') show(w);
  };

  const set = (w: Watch, state: CellState, more: Partial<Cell> = {}) => {
    // (F4: a wait says when its question went out — a job from its own start on the server; and whether this browser
    //  window is the job's only waiter — its [기다리지 않기] then stops the job, said "멈춤")
    const f = (state === 'changing' || state === 'waiting') && w.key ? flights.get(w.key) : undefined;
    const job = (more.job ?? w.cell.job) as Job | undefined;
    const waitLike = state === 'changing' || state === 'waiting';
    const asked = f ? (f.job?.elapsedS != null ? Math.min(f.since, now() - f.job.elapsedS * 1000) : f.since)
      : waitLike ? (w.cell.asked ?? now()) : undefined; // (no flight yet — set just before the ask: now)
    const alone = !!(f?.job && !f.job.steady && watchersOf(f.key).length <= 1 && (f.job.waiters ?? 2) <= 1 && job);
    const c: Cell = { state, since: state === w.cell.state && state !== 'ready' ? w.cell.since : now(), ...more,
      ...(asked != null ? { asked } : {}), ...(f ? { alone } : {}) };
    w.cell = c;
    w.tell(c);
  };
  const watchersOf = (key: string) => [...watches.values()].filter((w) => w.key === key && w.waits);
  const evict = () => {
    if (bytes <= maxBytes) return;
    const used = new Set([...watches.values()].map((w) => w.key));
    for (const e of [...kept.values()].sort((a, b) => a.at - b.at)) {
      if (bytes <= maxBytes) break;
      if (used.has(e.key)) continue;
      kept.delete(e.key); bytes -= e.bytes;
    }
  };
  const file = (e: Entry) => {
    const old = kept.get(e.key);
    if (old) bytes -= old.bytes;
    kept.set(e.key, e); bytes += e.bytes;
    evict();
  };

  const settle = (key: string, a: Answer & { kind: 'data' }, q: Question, piece: Piece) => {
    flights.delete(key);
    // an answer for another root is dropped and said once (lesson 4 · 33)
    if (!(q.root in a.stamp.data)) { o.onWrongRoot?.(q, a.stamp); for (const w of watchersOf(key)) set(w, 'failed', { why: 'wrongRoot' }); return; }
    if (boot === null) boot = a.stamp.boot;
    file({ key, q, piece, stamp: a.stamp, data: a.data, at: now(), bytes: JSON.stringify(a.data ?? null).length, stale: false });
    for (const w of watchersOf(key)) set(w, 'ready', { data: a.data });
  };

  const ask = (key: string, q: Question, piece: Piece) => {
    if (flights.has(key)) return; // one ask for every window watching it
    const f: Flight = { key, tries: 0, since: now() };
    flights.set(key, f);
    const go = () => {
      f.tries++;
      o.server.ask(q, piece, o.waiter).then((a) => {
        if (flights.get(key) !== f || f.cancelled) return;
        if (a.kind === 'data') settle(key, a, q, piece);
        else { f.job = a.job; for (const w of watchersOf(key)) if (w.cell.state === 'waiting') set(w, 'waiting', { ...w.cell, job: a.job }); }
      }, (e: unknown) => {
        if (flights.get(key) !== f) return;
        if (e instanceof AskError && e.retry && f.tries < 2) { after(RETRY_AFTER, go); return; }
        flights.delete(key);
        const k = kept.get(key);
        for (const w of watchersOf(key)) set(w, 'failed', { why: e instanceof Error ? e.message : String(e), ...(k?.stale ? { data: k.data } : {}) });
      });
    };
    go();
  };

  // what a window shows for its question now (and whether to ask)
  const show = (w: Watch, prev?: Cell) => {
    if (!w.q || !w.key) { set(w, 'none'); return; }
    const k = kept.get(w.key);
    if (k && !k.stale) { k.at = now(); set(w, 'ready', { data: k.data }); return; }
    if (k && k.stale) {
      set(w, 'stale', { data: k.data, offer: w.start === 'ask' });
      if (w.visible && w.start === 'auto') ask(w.key, w.q, w.piece);
      return;
    }
    // a long analysis waits for [계산] — unless the same question is already being asked (another window started it)
    if (w.start === 'ask' && !w.started && !flights.has(w.key)) { set(w, 'none', { offer: true }); return; }
    // changing: the old picture of the question before stays veiled — never shown as this one's
    const oldData = prev && (prev.state === 'ready' || prev.state === 'stale' || prev.old) ? prev.data : undefined;
    set(w, 'changing', oldData !== undefined ? { data: oldData, old: true } : {});
    if (w.visible) ask(w.key, w.q, w.piece);
  };

  const r: Results = {
    watch(win, q, piece, tell, opt = {}) {
      const before = watches.get(win);
      const prev = before?.cell;
      const key = q ? qkey(q, piece) : null;
      // the same question again (the window drew again): what it started and its cell go on (review S3-46)
      const same = !!before && before.key === key && key !== null;
      const w: Watch = { win, q, piece, key, visible: opt.visible ?? true, start: opt.start ?? 'auto', started: same ? before!.started : false,
        waits: same ? before!.waits : true, cell: prev ?? { state: 'none', since: now() }, tell };
      watches.set(win, w);
      if (same && (w.cell.state !== 'none' || !w.waits)) tell(w.cell);
      else show(w, prev);
      return () => { if (watches.get(win) === w) watches.delete(win); };
    },
    visible(win, v) {
      const w = watches.get(win);
      if (!w) return;
      w.visible = v;
      if (v && w.q && w.key && (w.cell.state === 'changing' || w.cell.state === 'waiting' || (w.cell.state === 'stale' && w.start === 'auto'))) ask(w.key, w.q, w.piece);
    },
    start(win) {
      const w = watches.get(win);
      if (!w || !w.q || !w.key) return;
      w.started = true;
      w.waits = true;
      const k = kept.get(w.key);
      if (k?.stale || w.cell.state === 'failed' || w.cell.state === 'cancelled') {
        set(w, k ? 'stale' : 'changing', k ? { data: k.data } : {});
        ask(w.key, w.q, w.piece);
      } else show(w);
    },
    pageGone() {
      for (const f of flights.values()) if (f.job && f.job.status !== 'done' && !f.cancelled) o.server.beacon?.(f.job.id, o.waiter);
    },
    async leave(win) {
      const w = watches.get(win);
      if (!w || !w.key) return;
      const f = flights.get(w.key);
      const others = watchersOf(w.key).filter((x) => x !== w);
      set(w, 'cancelled', { why: 'mine' });
      w.waits = false; // this window no longer waits — its question stays for [다시 계산] (review S3-45)
      if (f?.job && !others.length) { f.cancelled = 'mine'; flights.delete(f.key); await o.server.leave(f.job.id, o.waiter); }
    },
    async stop(jobId) {
      await o.server.stop(jobId);
      for (const f of [...flights.values()]) {
        if (f.job?.id !== jobId) continue;
        f.cancelled = 'stopped'; flights.delete(f.key);
        for (const w of watchersOf(f.key)) set(w, 'cancelled', { why: 'stopped' });
      }
    },
    async tick() {
      const t = now();
      for (const w of watches.values()) if (w.cell.state === 'changing' && t - w.cell.since >= WAIT_AFTER) {
        const f = w.key ? flights.get(w.key) : undefined;
        set(w, 'waiting', { ...(w.cell.old ? { data: w.cell.data, old: true } : {}), ...(f?.job ? { job: f.job } : {}) });
      }
      for (const f of [...flights.values()]) {
        if (!f.job || f.job.status === 'done') continue;
        let j: Job;
        try { j = await o.server.job(f.job.id, o.waiter); reached(true); } catch (e) {
          if (e instanceof AskError && e.gone) { reached(true); flights.delete(f.key); for (const w of watchersOf(f.key)) set(w, 'failed', { why: 'restarted' }); }
          else reached(false); // the network: the cells stay waiting, the status line says it (ARCH_04 6.7 ②)
          continue;
        }
        if (flights.get(f.key) !== f) continue;
        f.job = j;
        const ws = watchersOf(f.key);
        if (j.status === 'done') { flights.delete(f.key); const w0 = ws[0]; if (w0?.q) ask(f.key, w0.q, w0.piece); }
        else if (j.status === 'failed') { flights.delete(f.key); for (const w of ws) set(w, 'failed', { why: j.error ?? 'failed' }); }
        else if (j.status === 'cancelled') { flights.delete(f.key); for (const w of ws) set(w, 'cancelled', { why: 'stopped' }); }
        else for (const w of ws) if (w.cell.state === 'waiting') set(w, 'waiting', { ...w.cell, job: j });
      }
    },
    async poll() {
      let l: Awaited<ReturnType<Server['jobs']>>;
      try { l = await o.server.jobs(); reached(true); } catch { reached(false); return; }
      o.onJobs?.(l.jobs);
      // the server restarted: the jobs it ran are gone — those cells fail, and are not asked again by themselves
      // (everyone's long jobs would come at once); a light question with no job is asked again
      if (boot !== null && l.stamp.boot !== boot) {
        o.onRestart?.();
        for (const f of [...flights.values()]) {
          flights.delete(f.key);
          for (const w of watchersOf(f.key)) {
            if (f.job) set(w, 'failed', { why: 'restarted' });
            else if (w.q) ask(f.key, w.q, w.piece);
          }
        }
      }
      boot = l.stamp.boot;
      // the data of a root changed: every kept result of that root is stale (the old picture stays — same question)
      for (const [root, v] of Object.entries(l.stamp.data)) {
        const was = dataNow[root];
        dataNow[root] = v;
        if (was === undefined || was === v) continue;
        o.onDataChanged?.(root);
        staleWhere((e) => e.q.root === root && e.stamp?.data[root] !== v);
      }
      // the tree of a root (a renamed node …) — the results of that root that read it
      for (const [root, v] of Object.entries(l.stamp.tree ?? {})) {
        const was = treeNow[root];
        treeNow[root] = v;
        if (was !== undefined && was !== v) staleWhere((e) => e.q.root === root && e.stamp?.tree !== undefined && e.stamp.tree !== v);
      }
      // the settings an analysis reads — anyone may have changed them (review S3-47)
      for (const [what, v] of Object.entries(l.stamp.set ?? {})) {
        const was = setNow[what];
        setNow[what] = v;
        if (was !== undefined && was !== v) r.settingsChanged(what, v);
      }
    },
    settingsChanged(what, digest) {
      if (digest !== undefined) setNow[what] = digest;
      o.onSettingsChanged?.(what);
      staleWhere((e) => e.q.what === what && (digest === undefined || e.stamp?.set !== digest));
    },
    cell: (win) => watches.get(win)?.cell,
    get bytes() { return bytes; },
  };
  return r;
}
