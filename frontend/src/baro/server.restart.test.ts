// @vitest-environment node
// Review S4-20: what the real server could not show without stopping it — the store (core/results) with the real adapter
// against a server this run starts and stops itself: the server stops → the status line is told "disconnected" and the
// waiting cell stays waiting · it starts again (a new boot) → the cell that waited for a job fails "restarted" and is not
// asked again by itself · a data set recomputed (its version changes) → a ready result of it goes stale and the frame
// is told once. Skipped unless R2R_RESTART is the backend folder (it runs `uv run uvicorn` there on R2R_RESTART_PORT,
// with this process's R2R_* environment). The data set recomputed is the 10-bar synthetic one (R2R_RESTART_DS).
import { describe, expect, it } from 'vitest';
import { openResults } from '../core/results/store';
import type { Question } from '../core/results/types';
import { keyOf } from '../core/targets/types';
import { realServer } from './server';

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DIR = ENV.R2R_RESTART ?? '';
const PORT = ENV.R2R_RESTART_PORT ?? '8062';
const BASE = `http://127.0.0.1:${PORT}/api`;
const SMALL = ENV.R2R_RESTART_DS ?? 'e33212074a'; // (rc7-edge-rolls — 10 bars)
const LONG = ENV.R2R_REAL_DS ?? 'bfa8ac8386'; // (rc7-presynth — a diagnosis job lasts seconds)
const sleep = (ms: number) => new Promise((f) => setTimeout(f, ms));

// (node's child process — loaded at run time: the app's type set has no node types)
type ChildProcess = { kill(sig: string): void };
type Spawn = (cmd: string, args: string[], o: { cwd: string; env: Record<string, string>; stdio: string }) => ChildProcess;
let spawn: Spawn;

function up(): ChildProcess {
  return spawn('uv', ['run', 'uvicorn', 'app.web:app', '--host', '127.0.0.1', '--port', PORT], { cwd: DIR, env: ENV as Record<string, string>, stdio: 'ignore' });
}
async function ready(s = 60) {
  const t0 = Date.now();
  while (Date.now() - t0 < s * 1000) { try { if ((await fetch(`${BASE}/health`)).ok) return true; } catch { /* not yet */ } await sleep(300); }
  return false;
}
async function down(p: ChildProcess) {
  p.kill('SIGINT');
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) { try { await fetch(`${BASE}/health`); } catch { return; } await sleep(200); }
  p.kill('SIGKILL');
}
type Tree = { equipments: { equip: string; products: { product: string; rolls: { roll: string }[] }[] }[] };
const q = (ds: string, what: string, eq: string, product: string, rolls: string[]): Question =>
  ({ what, root: ds, target: `ok|whole|${rolls.map((r) => `${keyOf({ root: ds, kind: 'roll', id: `${eq}|${product}|${r}` })}[]`).join(',')}` });

describe.skipIf(!DIR)('the store against a server stopped and started (S4-20)', () => {
  it('stopped → disconnected, the cell waits · started again → "restarted" · data recomputed → stale', async () => {
    spawn = ((await import(/* @vite-ignore */ 'node:child_process' as string)) as { spawn: Spawn }).spawn;
    let server = up();
    expect(await ready()).toBe(true);
    const said: string[] = [];
    const conn: boolean[] = [];
    const res = openResults({ server: realServer({ base: BASE }), waiter: `w-rs-${Date.now()}`, after: (ms, fn) => { setTimeout(fn, ms); },
      onRestart: () => said.push('restart'), onDataChanged: (root) => said.push(`data:${root}`), onConnection: (ok) => conn.push(ok) });
    try {
      // a long job (a model of the bigger set not prepared yet) and a light answer of the small set
      const big = (await (await fetch(`${BASE}/explorer?dataset=${LONG}`)).json()) as Tree;
      const small = (await (await fetch(`${BASE}/explorer?dataset=${SMALL}`)).json()) as Tree;
      let long: Question | null = null;
      for (const e of big.equipments) for (const p of e.products) {
        if (long || p.rolls.length < 2) continue;
        const cand = q(LONG, 'diagnosis', e.equip, p.product, p.rolls.map((r) => r.roll));
        if ((await realServer({ base: BASE }).ask(cand, 'sum', `w-find-${Date.now()}`)).kind === 'job') long = cand;
      }
      expect(long, 'a model not prepared on this server').not.toBeNull();
      const e0 = small.equipments[0], p0 = e0.products[0];
      res.watch('light', q(SMALL, 'fprun', e0.equip, p0.product, [p0.rolls[0].roll]), 'sum', () => {});
      res.watch('long', long!, 'sum', () => {});
      await res.poll();
      for (let i = 0; i < 40 && res.cell('light')?.state !== 'ready'; i++) { await res.tick(); await sleep(250); }
      expect(res.cell('light')?.state).toBe('ready');
      // the server stops: the list cannot be read — the status line is told; the waiting cell stays waiting
      await down(server);
      await res.poll();
      await res.tick();
      expect(conn[conn.length - 1]).toBe(false);
      expect(['changing', 'waiting']).toContain(res.cell('long')?.state);
      // it starts again: a new boot — the cell that waited for a job fails "restarted", not asked again by itself
      server = up();
      expect(await ready()).toBe(true);
      await res.poll();
      expect(conn[conn.length - 1]).toBe(true);
      expect(said).toContain('restart');
      expect(res.cell('long')).toMatchObject({ state: 'failed', why: 'restarted' });
      // the small data set recomputed (its version changes): the ready answer of it goes stale, said once
      const before = (await realServer({ base: BASE }).jobs()).stamp.data[SMALL];
      expect((await fetch(`${BASE}/datasets/${SMALL}/recompute`, { method: 'POST' })).ok).toBe(true);
      const after = (await realServer({ base: BASE }).jobs()).stamp.data[SMALL];
      expect(after).not.toBe(before);
      await res.poll();
      expect(said).toContain(`data:${SMALL}`);
      const st = res.cell('light')?.state;
      expect(st).toBe('stale'); // (the old picture kept, marked stale — asked again)
      console.info(`[restart] light after the recompute: ${st} · said ${said.join(', ')} · connection ${conn.join(' → ')}`);
    } finally { await down(server); }
  }, 240000);
});
