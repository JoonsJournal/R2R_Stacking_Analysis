// @vitest-environment node
// Step 3's acceptance (START_S4 — "가짜 서버의 시험을 진짜 서버로 한 번"): the result store (core/results) with the real
// adapter (baro/server) against a running server — the behaviours that depend on the server: an answer with its stamp ·
// two windows one ask · a long analysis as a job · two places on one job, [기다리지 않기] by one
// keeps it for the other, by the last stops it ("left") · [계산 중지] for everyone ("stopped") · a job the server does
// not know = failed "restarted" · a 4xx is said, not asked again · the jobs list's stamps are the answers'.
// Skipped unless R2R_REAL is the server's API base (e.g. http://127.0.0.1:8061/api) — run by hand, said in NOW.
import { describe, expect, it } from 'vitest';
import { openResults, type Results } from '../core/results/store';
import type { Cell, Question, Server } from '../core/results/types';
import { keyOf } from '../core/targets/types';
import { realServer } from './server';

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const BASE = ENV.R2R_REAL ?? '';
const DS = ENV.R2R_REAL_DS ?? '1c2dfd18de'; // (synthetic_v0 — small: a diagnosis job ends in seconds)

type Tree = { equipments: { equip: string; products: { product: string; rolls: { roll: string }[] }[] }[] };
const target = (eq: string, product: string, rolls: string[]) =>
  `ok|whole|${rolls.map((r) => `${keyOf({ root: DS, kind: 'roll', id: `${eq}|${product}|${r}` })}[]`).join(',')}`;

function counted(s: Server) {
  const calls = { ask: 0 };
  return { calls, server: { ...s, ask: (...a: Parameters<Server['ask']>) => { calls.ask++; return s.ask(...a); } } as Server };
}

async function until(res: Results[], win: string, ok: (c: Cell | undefined) => boolean, r: Results, s = 60): Promise<Cell | undefined> {
  const t0 = Date.now();
  while (Date.now() - t0 < s * 1000) {
    for (const x of res) await x.tick();
    if (ok(r.cell(win))) return r.cell(win);
    await new Promise((f) => setTimeout(f, 250));
  }
  return r.cell(win);
}

/** A long question this server has not prepared yet — a whole model's rolls (long enough to watch), the first that
 *  answers with a job (it is then running: the store's ask finds the same job). None left: the test fails and says to
 *  use another dataset. */
async function freshLong(t: Tree, skip: Set<string>): Promise<{ q: Question; job: string; finder: string } | null> {
  const s = realServer({ base: BASE });
  const finder = `w-find-${Date.now()}`;
  for (const e of t.equipments) for (const p of e.products) {
    const id = `${e.equip}|${p.product}`;
    if (skip.has(id) || p.rolls.length < 2) continue;
    skip.add(id);
    const q: Question = { what: 'diagnosis', root: DS, target: target(e.equip, p.product, p.rolls.map((r) => r.roll)) };
    const a = await s.ask(q, 'sum', finder);
    if (a.kind === 'job') return { q, job: a.job.id, finder };
  }
  return null;
}
const used = new Set<string>();
const sleep = (ms: number) => new Promise((f) => setTimeout(f, ms));
type Peek = { status: string; why?: string; waiters: number };
/** A job seen without attaching: from the list while it runs (asking it would attach a place), else asked (an ended job
 *  takes no place). */
const peek = async (id: string): Promise<Peek> => {
  const l = (await (await fetch(`${BASE}/q/jobs`)).json()) as { jobs: (Peek & { id: string })[] };
  return l.jobs.find((x) => x.id === id) ?? (await (await fetch(`${BASE}/q/jobs/${id}?waiter=w-ended`)).json());
};
/** Until the job is no longer running (a stop lands at the next step — between rolls). */
async function settled(id: string, s = 30) {
  const t0 = Date.now();
  let j = await peek(id);
  while ((j.status === 'running' || j.status === 'queued') && Date.now() - t0 < s * 1000) { await sleep(200); j = await peek(id); }
  return j;
}

describe.skipIf(!BASE)('the result store against the real server (step 3)', () => {
  const open = (waiter: string) => {
    const c = counted(realServer({ base: BASE }));
    return { ...c, res: openResults({ server: c.server, waiter, after: (ms, fn) => { setTimeout(fn, ms); } }) };
  };
  const tree = async (): Promise<Tree> => (await fetch(`${BASE}/explorer?dataset=${DS}`)).json();

  it('an answer comes with its stamp — the same as the jobs list says now', async () => {
    const t = await tree();
    const e = t.equipments[0], p = e.products[0];
    const q: Question = { what: 'fprun', root: DS, target: target(e.equip, p.product, [p.rolls[0].roll]) };
    const a = await realServer({ base: BASE }).ask(q, 'sum', 'w-stamp');
    const l = await realServer({ base: BASE }).jobs();
    expect(a.kind).toBe('data');
    if (a.kind === 'data') {
      expect(a.stamp.data[DS]).toBe(l.stamp.data[DS]);
      expect(a.stamp.boot).toBe(l.stamp.boot);
      expect(a.stamp.boot.length).toBeGreaterThan(0);
    }
  }, 120000);

  it('two windows with the same question: one ask, both ready', async () => {
    const t = await tree();
    const e = t.equipments[0], p = e.products[0];
    const q: Question = { what: 'fprun', root: DS, target: target(e.equip, p.product, [p.rolls[0].roll]) };
    const w = open('w-two');
    w.res.watch('a', q, 'sum', () => {});
    w.res.watch('b', q, 'sum', () => {});
    expect(w.calls.ask).toBe(1);
    expect((await until([w.res], 'a', (c) => c?.state === 'ready', w.res))?.state).toBe('ready');
    expect(w.res.cell('b')?.state).toBe('ready');
  }, 120000);

  it('a long analysis (start: ask) is a job; two places on it — one leaves (it runs on), the last leaves (it stops — left)', async () => {
    const t = await tree();
    const f = await freshLong(t, used);
    expect(f, `every model of ${DS} is prepared on this server — run with another R2R_REAL_DS`).not.toBeNull();
    if (!f) return;
    const A = open(`w-a-${Date.now()}`), B = open(`w-b-${Date.now()}`);
    A.res.watch('x', f.q, 'sum', () => {}, { start: 'ask' });
    expect(A.res.cell('x')).toMatchObject({ state: 'none', offer: true }); // (start: ask — waits for [계산])
    A.res.start('x');
    B.res.watch('y', f.q, 'sum', () => {});
    await sleep(300); // (their asks reach the running job — one job: the server found it by the question)
    await realServer({ base: BASE }).leave(f.job, f.finder); // (the finder was a third place)
    const both = await peek(f.job);
    console.info(`[real] long: job ${f.job} · ${both.status} · waiters ${both.waiters}`);
    expect(both.waiters).toBe(2);
    expect(both.status).toBe('running');
    await A.res.leave('x');
    expect(A.res.cell('x')?.state).toBe('cancelled');
    const after = await peek(f.job);
    console.info(`[real] long: A left — ${after.status} · waiters ${after.waiters}`);
    expect(after.status).toBe('running'); // (B still waits: not stopped)
    expect(after.waiters).toBe(1);
    await B.res.leave('y');
    const gone = await settled(f.job);
    console.info(`[real] long: B left too — ${gone.status} ${gone.why ?? ''}`);
    expect([gone.status, gone.why]).toEqual(['cancelled', 'left']);
  }, 180000);

  it('[계산 중지] is for everyone: the job stops ("stopped")', async () => {
    const t = await tree();
    const f = await freshLong(t, used);
    expect(f, `every model of ${DS} is prepared on this server — run with another R2R_REAL_DS`).not.toBeNull();
    if (!f) return;
    const A = open(`w-s-${Date.now()}`), B = open(`w-t-${Date.now()}`);
    A.res.watch('x', f.q, 'sum', () => {});
    B.res.watch('y', f.q, 'sum', () => {});
    await sleep(300);
    await A.res.stop(f.job);
    const j = await settled(f.job);
    console.info(`[real] stop: ${j.status} ${j.why ?? ''}`);
    expect([j.status, j.why]).toEqual(['cancelled', 'stopped']);
    await B.res.tick();
    const cB = await until([B.res], 'y', (k) => k?.state === 'cancelled', B.res, 10);
    console.info(`[real] stop: the other place's cell — ${cB?.state} ${cB?.why ?? ''}`);
    expect(cB).toMatchObject({ state: 'cancelled', why: 'stopped' });
  }, 120000);

  it('a job the server does not know: "gone" (the store says restarted); a 4xx is said and not asked again', async () => {
    const s = realServer({ base: BASE });
    await expect(s.job('nosuchjob', 'w-g')).rejects.toMatchObject({ gone: true, retry: false });
    const bad: Question = { what: 'fprun', root: DS, target: target('EQ_NONE', 'P', ['R1']) };
    await expect(s.ask(bad, 'sum', 'w-g')).rejects.toMatchObject({ retry: false });
    await expect(s.ask({ ...bad, what: 'no-such-analysis' }, 'sum', 'w-g')).rejects.toMatchObject({ retry: false });
  }, 60000);
});
