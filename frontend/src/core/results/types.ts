// Questions, stamps, results and the server adapter (docs/v070/arch/ARCH_04 6.1 – 6.7). core knows no
// analysis: `what` is a registered id, `opt` holds only the options that change the computation.

/** A question. `root` comes from the target's pointers (never a value the window holds — lesson 4). */
export type Question = {
  what: string;
  root: string;
  /** The resolve fingerprint of the target (core/targets `Resolved.key`) — the units, marks and part. */
  target: string;
  cond?: Record<string, unknown>;
  opt?: Record<string, unknown>;
};

/** Which piece of a result a window reads: the summed body, the brief, per unit, or a named view. */
export type Piece = string;

/** The version stamp of an answer. `data` per root; `set` = the settings this analysis reads; `boot` = when the
 *  server started (a different boot = the server restarted — its running jobs are gone). */
export type Stamp = { data: Record<string, string>; set?: string; tree?: string; boot: string };

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
export type Job = {
  id: string;
  status: JobStatus;
  /** How many wait ahead in the queue. */
  ahead?: number;
  stage?: string;
  n?: number;
  total?: number;
  etaS?: number;
  /** How many places wait for it (the server counts — ARCH_04 6.6). */
  waiters?: number;
  error?: string;
  /** What kind of work (the app names it) · its root · why it ended (left · stopped · yielded · restarted). */
  kind?: string; root?: string; why?: string;
  /** A job that goes on with nobody waiting and cannot be stopped (a root made again — review S4-24 · S4-32). */
  steady?: boolean;
  /** F4: its stages (done · now · to come — the server's words), how far (0 … 1) and the seconds since it began. */
  stages?: { label: string; state: 'done' | 'running' | 'waiting'; n?: number | null; total?: number | null }[];
  fraction?: number;
  elapsedS?: number;
};

/** What the server answers to a question: the piece now, or a job to wait for. */
export type Answer =
  | { kind: 'data'; qid: string; stamp: Stamp; data: unknown }
  | { kind: 'job'; job: Job };

/** A failure the adapter reports. `retry`: a 5xx or the network (asked once more after 1 s); `gone`: no such job. */
export class AskError extends Error {
  constructor(message: string, readonly retry: boolean, readonly gone = false) { super(message); }
}

/** The adapter to the server (the process side gives the real one — ARCH_04 6.5). */
export type Server = {
  ask(q: Question, piece: Piece, waiter: string): Promise<Answer>;
  job(id: string, waiter: string): Promise<Job>;
  /** The jobs list and the stamps now (the status line reads it on its period). */
  /** `set`: per analysis (`what`), the fingerprint of the settings it reads — so a change made by anyone makes only
   *  those results stale (review S3-47 · ARCH_04 6.7 "모든 사람의 설정이 바뀜"). `tree`: per root. */
  jobs(): Promise<{ jobs: Job[]; stamp: { data: Record<string, string>; tree?: Record<string, string>; set?: Record<string, string>; boot: string } }>;
  /** I stop waiting (the job runs on if others wait). */
  leave(jobId: string, waiter: string): Promise<void>;
  /** Stop the job for everyone (after the confirmation). */
  stop(jobId: string): Promise<void>;
  /** The page goes (pagehide — a reload too): I leave after the server's grace unless I ask again within it; sent so it
   *  outlives the page (review S5-17). None: nothing is said — the server lets a silent place go after its own time. */
  beacon?(jobId: string, waiter: string): void;
};

/** The seven states of a window's result cell (ARCH_04 6.4). */
export type CellState = 'none' | 'changing' | 'waiting' | 'ready' | 'stale' | 'failed' | 'cancelled';

export type Cell = {
  state: CellState;
  /** The data of this question (ready · stale), or the old picture of another question while changing. */
  data?: unknown;
  /** True when `data` belongs to the question before (drawn veiled). */
  old?: boolean;
  job?: Job;
  /** failed: the reason. 'restarted' = the server restarted; cancelled: 'mine' | 'stopped'. */
  why?: string;
  /** When this state began (for "n s"). */
  since: number;
  /** F4: when its question went out (changing · waiting — the frame counts the seconds from it; a job: from its start). */
  asked?: number;
  /** F4: this browser window is the job's only waiter (its [기다리지 않기] stops the job — said "멈춤"). */
  alone?: boolean;
  /** A long analysis (`start: 'ask'`) waiting for the person to press [계산] — or stale and offering [다시 계산]. */
  offer?: boolean;
};
