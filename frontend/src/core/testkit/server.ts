// A fake server for the result store tests (ARCH_04 · V070_S3 K5): every ask waits until the test answers it, so
// late answers, stale stamps, failures and a restart can be made on purpose. Test code only (L-4).
import { AskError, type Answer, type Job, type Question, type Server, type Stamp } from '../results/types';

type Pending = { q: Question; piece: string; resolve: (a: Answer) => void; reject: (e: unknown) => void };

export function fakeServer() {
  const pending: Pending[] = [];
  const jobs = new Map<string, Job>();
  const calls = { ask: 0, job: 0, leave: [] as string[], stop: [] as string[] };
  let boot = 'b1';
  let data: Record<string, string> = {};
  let sets: Record<string, string> = {};
  let down = false;
  const server: Server = {
    ask: (q, piece) => { calls.ask++; return new Promise((resolve, reject) => pending.push({ q, piece, resolve, reject })); },
    job: async (id) => { calls.job++; if (down) throw new AskError('network', true); const j = jobs.get(id); if (!j) throw new AskError('no such job', false, true); return { ...j }; },
    jobs: async () => { if (down) throw new AskError('network', true); return { jobs: [...jobs.values()], stamp: { data: { ...data }, set: { ...sets }, boot } }; },
    leave: async (id) => { calls.leave.push(id); },
    stop: async (id) => { calls.stop.push(id); const j = jobs.get(id); if (j) j.status = 'cancelled'; },
  };
  const take = (pick?: (p: Pending) => boolean) => {
    const i = pick ? pending.findIndex(pick) : 0;
    if (i < 0) throw new Error('no such ask waiting');
    return pending.splice(i, 1)[0];
  };
  const stamp = (root: string, what?: string): Stamp => ({ data: { [root]: data[root] ?? 'd1' }, ...(what && sets[what] ? { set: sets[what] } : {}), boot });
  return {
    server, calls, jobs,
    get waiting() { return pending.length; },
    /** Answer the first waiting ask (or the one picked) with data. */
    give(data_: unknown, pick?: (p: Pending) => boolean, st?: Stamp) { const p = take(pick); p.resolve({ kind: 'data', qid: 'q', stamp: st ?? stamp(p.q.root, p.q.what), data: data_ }); },
    /** Answer with a job to wait for. */
    queue(job: Job, pick?: (p: Pending) => boolean) { jobs.set(job.id, job); take(pick).resolve({ kind: 'job', job }); },
    fail(e: unknown, pick?: (p: Pending) => boolean) { take(pick).reject(e); },
    setData(root: string, v: string) { data = { ...data, [root]: v }; },
    /** The settings an analysis reads were changed (by anyone). */
    setSettings(what: string, v: string) { sets = { ...sets, [what]: v }; },
    /** The server cannot be reached (or again can). */
    setDown(v: boolean) { down = v; },
    restart() { boot = `b${Number(boot.slice(1)) + 1}`; jobs.clear(); },
  };
}
