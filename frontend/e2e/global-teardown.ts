// S4-58: stop the e2e API server gently before Playwright stops its web servers. Playwright 1.49 ends a web server with
// SIGKILL to its whole process group (`gracefulShutdown` in the config is not read by this version), which also kills the
// server's multiprocessing `resource_tracker` — the named semaphores of the DB loads' processes and pools are then never
// unlinked and stay until the Mac restarts (measured: 90 for one run of db_load.spec.ts — 4 loads). Here the server gets
// SIGTERM and is waited for, with its children (the tracker unlinks what is left when the server goes); Playwright's
// kill then finds nothing. Windows (no named-semaphore limit · no lsof) and an already stopped server: nothing to do.
import { execFileSync } from 'node:child_process';
import ports from '../../ports.json' with { type: 'json' };

const sh = (cmd: string, args: string[]): string => { try { return execFileSync(cmd, args, { encoding: 'utf8' }).trim(); } catch { return ''; } };
const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };
const sleep = (ms: number) => new Promise((f) => setTimeout(f, ms));

export default async function globalTeardown(): Promise<void> {
  if (process.platform === 'win32') return;
  const pids = sh('lsof', ['-t', `-iTCP:${ports.e2e_api}`, '-sTCP:LISTEN']).split('\n').map(Number).filter((x) => x > 0);
  if (!pids.length) return;
  // the server's children too (the load processes · the pool's workers · the resource tracker): waited for as well
  const kids = pids.flatMap((p) => sh('pgrep', ['-P', String(p)]).split('\n').map(Number).filter((x) => x > 0));
  for (const p of pids) { try { process.kill(p, 'SIGTERM'); } catch { /* gone */ } }
  const until = Date.now() + 20_000;
  while (Date.now() < until && [...pids, ...kids].some(alive)) await sleep(200);
  const left = [...pids, ...kids].filter(alive);
  if (left.length) console.warn(`[e2e teardown] the API server did not stop within 20 s (pids ${left.join(', ')}) — Playwright will kill it`);
}
