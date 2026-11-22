// @vitest-environment node
// Step 3's acceptance (START_S4 — "가짜 서버의 시험을 진짜 서버로 한 번"): the result store (core/results) with the real
// adapter (baro/server) against a running server — the behaviours that depend on the server: an answer with its stamp ·
// two windows one ask · a long analysis as a job, waited for, then ready · two places on one job, [기다리지 않기] by one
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

  it('a long analysis: a job, waited for, then ready; two places — one leaves (it runs on), the last leaves (it stops)', async () => {
    const t = await tree();
    const e = t.equipments[t.equipments.length - 1], p = e.products[0];
    const rolls = p.rolls.map((r) => r.roll);
    // (a question this server has not prepared: the last roll alone first, then the rest in one job)
    const qLong: Question = { what: 'diagnosis', root: DS, target: target(e.equip, p.product, rolls), opt: { t: Date.now() } };
    const A = open(`w-a-${Date.now()}`), B = open(`w-b-${Date.now()}`);
    A.res.watch('x', qLong, 'sum', () => {}, { start: 'ask' });
    expect(A.res.cell('x')).toMatchObject({ state: 'none', offer: true }); // (start: ask — waits for [계산])
    A.res.start('x');
    const c = await until([A.res], 'x', (k) => k?.state === 'ready' || !!k?.job, A.res, 20);
    if (c?.state === 'ready') return; // (prepared before on this server: no job to wait for — the rest is not testable here)
    const job = c!.job!;
    B.res.watch('y', qLong, 'sum', () => {}, { start: 'ask' });
    B.res.start('y');
    await until([A.res, B.res], 'y', (k) => !!k?.job, B.res, 10);
    const both = await realServer({ base: BASE }).job(job.id, `w-peek-${Date.now()}`);
    expect(both.waiters).toBeGreaterThanOrEqual(2);
    if (both.status === 'done') return; // (it finished meanwhile — fine, but leave cannot be seen)
    await A.res.leave('x');
    expect(A.res.cell('x')?.state).toBe('cancelled');
    const after = await (await fetch(`${BASE}/q/jobs/${job.id}?waiter=w-peek2`)).json();
    expect(['running', 'queued', 'done']).toContain(after.status); // (B still waits: not stopped)
    await B.res.leave('y');
    const gone = await (await fetch(`${BASE}/q/jobs/${job.id}?waiter=w-peek3`)).json();
    expect(gone.status === 'done' || (gone.status === 'cancelled' && gone.why === 'left')).toBe(true);
  }, 180000);

  it('[계산 중지] is for everyone: the job stops ("stopped")', async () => {
    const t = await tree();
    const e = t.equipments[Math.floor(t.equipments.length / 2)], p = e.products[0];
    const q: Question = { what: 'diagnosis', root: DS, target: target(e.equip, p.product, p.rolls.map((r) => r.roll)), opt: { s: Date.now() } };
    const A = open(`w-s-${Date.now()}`);
    A.res.watch('x', q, 'sum', () => {});
    const c = await until([A.res], 'x', (k) => k?.state === 'ready' || !!k?.job, A.res, 20);
    if (c?.state === 'ready' || !c?.job) return; // (prepared before)
    await A.res.stop(c.job.id);
    const j = await (await fetch(`${BASE}/q/jobs/${c.job.id}?waiter=w-peek`)).json();
    expect(j.status === 'done' || (j.status === 'cancelled' && j.why === 'stopped')).toBe(true);
  }, 120000);

  it('a job the server does not know: "gone" (the store says restarted); a 4xx is said and not asked again', async () => {
    const s = realServer({ base: BASE });
    await expect(s.job('nosuchjob', 'w-g')).rejects.toMatchObject({ gone: true, retry: false });
    const bad: Question = { what: 'fprun', root: DS, target: target('EQ_NONE', 'P', ['R1']) };
    await expect(s.ask(bad, 'sum', 'w-g')).rejects.toMatchObject({ retry: false });
    await expect(s.ask({ ...bad, what: 'no-such-analysis' }, 'sum', 'w-g')).rejects.toMatchObject({ retry: false });
  }, 60000);
});
