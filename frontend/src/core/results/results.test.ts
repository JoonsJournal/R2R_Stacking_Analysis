// The result store over a fake server (docs/v070/arch/ARCH_04 6.3 – 6.7 · V070_S3 K5): late answers, one ask for
// many windows, the seven cell states, stale data, failures and retry, leaving and stopping, a server restart,
// hidden windows, another root's answer, and the storage bound.
import { describe, expect, it } from 'vitest';
import { fakeServer } from '../testkit/server';
import { openResults, qkey, RETRY_AFTER, WAIT_AFTER } from './store';
import { AskError, type Cell, type Question } from './types';

const Q = (target: string, extra: Partial<Question> = {}): Question => ({ what: 'trend', root: 'st1', target, ...extra });
const flush = () => new Promise((r) => setTimeout(r, 0));

function world(o: { maxBytes?: number } = {}) {
  const fs = fakeServer();
  let t = 0;
  const timers: { at: number; fn: () => void }[] = [];
  const said: string[] = [];
  const res = openResults({
    server: fs.server, waiter: 'w1', now: () => t, after: (ms, fn) => timers.push({ at: t + ms, fn }), maxBytes: o.maxBytes,
    onWrongRoot: () => said.push('wrongRoot'), onRestart: () => said.push('restart'), onDataChanged: (r) => said.push(`data:${r}`),
    onSettingsChanged: (what) => said.push(`set:${what}`), onConnection: (ok) => said.push(ok ? 'back' : 'lost'),
  });
  const seen: Record<string, Cell[]> = {};
  const watch = (win: string, q: Question | null, opt?: { visible?: boolean; start?: 'auto' | 'ask' }) =>
    res.watch(win, q, 'sum', (c) => (seen[win] ??= []).push(c), opt);
  const at = async (x: number) => { t = x; for (const tm of timers.splice(0).filter((y) => y.at <= x)) tm.fn(); await res.tick(); await flush(); };
  return { fs, res, watch, seen, said, at, state: (w: string) => res.cell(w)?.state };
}

describe('the question key', () => {
  it('the order of object keys does not make another question; the piece does', () => {
    expect(qkey(Q('t', { opt: { a: 1, b: 2 } }), 'sum')).toBe(qkey(Q('t', { opt: { b: 2, a: 1 } }), 'sum'));
    expect(qkey(Q('t'), 'sum')).not.toBe(qkey(Q('t'), 'brief'));
  });
});

describe('asking (ARCH_04 6.3)', () => {
  it('no question: none, and nothing asked', () => {
    const w = world();
    w.watch('a', null);
    expect(w.state('a')).toBe('none');
    expect(w.fs.calls.ask).toBe(0);
  });

  it('two windows with the same question: one ask, both ready', async () => {
    const w = world();
    w.watch('a', Q('t1'));
    w.watch('b', Q('t1'));
    expect(w.fs.calls.ask).toBe(1);
    w.fs.give({ v: 1 });
    await flush();
    expect([w.state('a'), w.state('b')]).toEqual(['ready', 'ready']);
  });

  it('S7-75 §2 (가): one key, one watch — the later takes it; a tagged key (a part beside the window) keeps both, asked once', async () => {
    const w = world();
    w.watch('a', Q('t1'));
    w.watch('a', Q('t1')); // (the same key again — the body's watch is replaced: what happened before the frame tagged the parts)
    w.watch('a#picked', Q('t1'));
    expect(w.fs.calls.ask).toBe(1);
    w.fs.give({ v: 1 });
    await flush();
    expect([w.state('a'), w.state('a#picked')]).toEqual(['ready', 'ready']);
  });
  it('a hidden window does not ask; shown, it asks', () => {
    const w = world();
    w.watch('a', Q('t1'), { visible: false });
    expect(w.fs.calls.ask).toBe(0);
    w.res.visible('a', true);
    expect(w.fs.calls.ask).toBe(1);
  });

  it('a long analysis (start: ask) waits for [계산]', () => {
    const w = world();
    w.watch('a', Q('t1'), { start: 'ask' });
    expect(w.res.cell('a')).toMatchObject({ state: 'none', offer: true });
    expect(w.fs.calls.ask).toBe(0);
    w.res.start('a');
    expect(w.fs.calls.ask).toBe(1);
  });
});

describe('the cell states while waiting (ARCH_04 6.4)', () => {
  it('changing keeps the old picture veiled (old: true); after 3 s: waiting with the job', async () => {
    const w = world();
    w.watch('a', Q('t1'));
    w.fs.give({ v: 1 });
    await flush();
    w.watch('a', Q('t2'));
    expect(w.res.cell('a')).toMatchObject({ state: 'changing', data: { v: 1 }, old: true });
    w.fs.queue({ id: 'j1', status: 'running', stage: 'fit', n: 1, total: 3 });
    await w.at(WAIT_AFTER);
    expect(w.res.cell('a')).toMatchObject({ state: 'waiting', old: true, job: { id: 'j1', n: 1 } });
    w.fs.jobs.set('j1', { id: 'j1', status: 'done' });
    await w.at(WAIT_AFTER + 1000); // the job is done → asked again → the data
    w.fs.give({ v: 2 });
    await flush();
    expect(w.res.cell('a')).toMatchObject({ state: 'ready', data: { v: 2 } });
    expect(w.res.cell('a')?.old).toBeUndefined();
  });
});

describe('late answers (ARCH_04 6.7)', () => {
  it("an old question's answer never lands in the window; going back to it is at once", async () => {
    const w = world();
    w.watch('a', Q('t1'));
    w.watch('a', Q('t2'));
    w.fs.give({ v: 2 }, (p) => p.q.target === 't2');
    await flush();
    w.fs.give({ v: 1 }, (p) => p.q.target === 't1'); // late
    await flush();
    expect(w.res.cell('a')).toMatchObject({ state: 'ready', data: { v: 2 } });
    const asks = w.fs.calls.ask;
    w.watch('a', Q('t1')); // back: kept
    expect(w.res.cell('a')).toMatchObject({ state: 'ready', data: { v: 1 } });
    expect(w.fs.calls.ask).toBe(asks);
  });

  it("an answer stamped for another root is dropped and said once (lessons 4 · 33)", async () => {
    const w = world();
    w.watch('a', Q('t1'));
    w.fs.give({ v: 'other' }, undefined, { data: { st2: 'd1' }, boot: 'b1' });
    await flush();
    expect(w.state('a')).toBe('failed');
    expect(w.said).toEqual(['wrongRoot']);
  });
});

describe('stale (ARCH_04 6.7)', () => {
  it('the data of the root changes: the same picture stays as stale, a visible window asks again', async () => {
    const w = world();
    w.fs.setData('st1', 'd1');
    await w.res.poll();
    w.watch('a', Q('t1'));
    w.fs.give({ v: 1 });
    await flush();
    w.fs.setData('st1', 'd2');
    await w.res.poll();
    expect(w.said).toEqual(['data:st1']);
    expect(w.res.cell('a')).toMatchObject({ state: 'stale', data: { v: 1 } });
    expect(w.fs.waiting).toBe(1); // asked again
    w.fs.give({ v: 2 }, undefined, { data: { st1: 'd2' }, boot: 'b1' });
    await flush();
    expect(w.res.cell('a')).toMatchObject({ state: 'ready', data: { v: 2 } });
  });

  it('a long analysis is not asked again by itself: stale with [다시 계산]', async () => {
    const w = world();
    w.fs.setData('st1', 'd1');
    await w.res.poll();
    w.watch('a', Q('t1'), { start: 'ask' });
    w.res.start('a');
    w.fs.give({ v: 1 });
    await flush();
    w.fs.setData('st1', 'd2');
    await w.res.poll();
    expect(w.res.cell('a')).toMatchObject({ state: 'stale', offer: true, data: { v: 1 } });
    expect(w.fs.waiting).toBe(0);
  });
});

describe('failures (ARCH_04 6.4)', () => {
  it('a 5xx is asked once more after 1 s; a second failure is said', async () => {
    const w = world();
    w.watch('a', Q('t1'));
    w.fs.fail(new AskError('502', true));
    await flush();
    expect(w.state('a')).toBe('changing'); // not yet said
    await w.at(RETRY_AFTER);
    w.fs.fail(new AskError('502', true));
    await flush();
    expect(w.res.cell('a')).toMatchObject({ state: 'failed', why: '502' });
  });

  it('a failure while stale keeps the old picture and says the failure', async () => {
    const w = world();
    w.fs.setData('st1', 'd1');
    await w.res.poll();
    w.watch('a', Q('t1'));
    w.fs.give({ v: 1 });
    await flush();
    w.fs.setData('st1', 'd2');
    await w.res.poll();
    w.fs.fail(new AskError('bad request', false));
    await flush();
    expect(w.res.cell('a')).toMatchObject({ state: 'failed', data: { v: 1 } });
  });
});

describe('leaving and stopping (ARCH_04 6.6)', () => {
  it('[기다리지 않기]: my cell is cancelled; the server is told only when no window here waits', async () => {
    const w = world();
    w.watch('a', Q('t1'));
    w.watch('b', Q('t1'));
    w.fs.queue({ id: 'j1', status: 'running' });
    await flush();
    await w.res.leave('a');
    expect(w.res.cell('a')).toMatchObject({ state: 'cancelled', why: 'mine' });
    expect(w.fs.calls.leave).toEqual([]); // b still waits
    await w.res.leave('b');
    expect(w.fs.calls.leave).toEqual(['j1']);
  });

  it('[계산 중지…]: every cell waiting for it says it was stopped, with [다시 계산]', async () => {
    const w = world();
    w.watch('a', Q('t1'));
    w.fs.queue({ id: 'j1', status: 'running', waiters: 3 });
    await flush();
    await w.res.stop('j1');
    expect(w.res.cell('a')).toMatchObject({ state: 'cancelled', why: 'stopped' });
    w.res.start('a'); // [다시 계산]
    expect(w.fs.waiting).toBe(1);
  });
});

describe('the server restarts (ARCH_04 6.7 · S2-21)', () => {
  it('cells waiting for a job fail "restarted" and are not asked again by themselves; a light question is', async () => {
    const w = world();
    await w.res.poll(); // boot b1
    w.watch('a', Q('t1'));
    w.fs.queue({ id: 'j1', status: 'running' }, (p) => p.q.target === 't1');
    w.watch('b', Q('t2')); // a light question in flight
    await flush();
    w.fs.restart();
    await w.res.poll();
    expect(w.said).toContain('restart');
    expect(w.res.cell('a')).toMatchObject({ state: 'failed', why: 'restarted' });
    expect(w.fs.waiting).toBe(2); // t2's old ask + asked once more; nothing for t1
    expect(w.fs.calls.ask).toBe(3);
  });

  it('asking a job the server no longer knows: failed "restarted"', async () => {
    const w = world();
    w.watch('a', Q('t1'));
    w.fs.queue({ id: 'j9', status: 'running' });
    await flush();
    w.fs.jobs.clear();
    await w.at(500);
    expect(w.res.cell('a')).toMatchObject({ state: 'failed', why: 'restarted' });
  });
});

describe('the storage bound (ARCH_04 6.3)', () => {
  it('over the bound, entries no window reads go first', async () => {
    const w = world({ maxBytes: 40 });
    w.watch('a', Q('t1'));
    w.fs.give({ s: 'x'.repeat(20) });
    await flush();
    w.watch('a', Q('t2')); // t1 now unread
    w.fs.give({ s: 'y'.repeat(20) });
    await flush();
    expect(w.res.bytes).toBeLessThanOrEqual(40);
    const asks = w.fs.calls.ask;
    w.watch('a', Q('t1')); // evicted → asked again
    expect(w.fs.calls.ask).toBe(asks + 1);
  });
});

describe('REVIEW_S3_8 — S3-45 · S3-46 · S3-47', () => {
  it('S3-45: [기다리지 않기] → cancelled → [다시 계산] asks once and changes', async () => {
    const w = world();
    w.watch('a', Q('t1'));
    w.fs.queue({ id: 'j1', status: 'running' });
    await flush();
    await w.res.leave('a');
    expect(w.res.cell('a')).toMatchObject({ state: 'cancelled', why: 'mine' });
    const asks = w.fs.calls.ask;
    w.res.start('a');
    expect(w.state('a')).toBe('changing');
    expect(w.fs.calls.ask).toBe(asks + 1);
    w.fs.give({ v: 1 });
    await flush();
    expect(w.res.cell('a')).toMatchObject({ state: 'ready', data: { v: 1 } });
  });

  it('S3-46: a long analysis started and watched again (a redraw) stays waiting, not back to [계산]', async () => {
    const w = world();
    w.watch('a', Q('t1'), { start: 'ask' });
    w.res.start('a');
    w.fs.queue({ id: 'j1', status: 'running' });
    await w.at(WAIT_AFTER);
    expect(w.state('a')).toBe('waiting');
    w.watch('a', Q('t1'), { start: 'ask' }); // the same question again
    expect(w.res.cell('a')).toMatchObject({ state: 'waiting' });
    expect(w.res.cell('a')?.offer).toBeUndefined();
    expect(w.fs.calls.ask).toBe(1);
  });

  it('S3-46: the same long question already started by another window — this one waits for it too', async () => {
    const w = world();
    w.watch('a', Q('t1'), { start: 'ask' });
    w.res.start('a');
    w.watch('b', Q('t1'), { start: 'ask' });
    expect(w.state('b')).toBe('changing');
    expect(w.fs.calls.ask).toBe(1);
    w.fs.give({ v: 1 });
    await flush();
    expect([w.state('a'), w.state('b')]).toEqual(['ready', 'ready']);
  });

  it('S3-47: the settings of one analysis change — only its results go stale; another analysis stays', async () => {
    const w = world();
    w.fs.setSettings('trend', 's1');
    w.fs.setSettings('cause', 'c1');
    await w.res.poll();
    w.watch('a', Q('t1'));
    w.watch('b', Q('t1', { what: 'cause' }));
    w.fs.give({ v: 'trend' }, (p) => p.q.what === 'trend');
    w.fs.give({ v: 'cause' }, (p) => p.q.what === 'cause');
    await flush();
    w.fs.setSettings('trend', 's2'); // someone saved the trend settings
    await w.res.poll();
    expect(w.said).toEqual(['set:trend']);
    expect(w.res.cell('a')).toMatchObject({ state: 'stale', data: { v: 'trend' } });
    expect(w.state('b')).toBe('ready');
    expect(w.fs.waiting).toBe(1); // a visible window of the stale analysis asks again
  });

  it('S3-47: the window that saved the settings says so at once (no wait for the list)', async () => {
    const w = world();
    w.watch('a', Q('t1'));
    w.fs.give({ v: 1 });
    await flush();
    w.res.settingsChanged('trend');
    expect(w.state('a')).toBe('stale');
  });

  it('the server cannot be reached: cells stay waiting; the status line is told once, and again when back', async () => {
    const w = world();
    await w.res.poll();
    w.watch('a', Q('t1'));
    w.fs.queue({ id: 'j1', status: 'running' });
    await w.at(WAIT_AFTER);
    w.fs.setDown(true);
    await w.at(WAIT_AFTER + 1000);
    await w.at(WAIT_AFTER + 2000);
    await w.res.poll();
    expect(w.state('a')).toBe('waiting');
    expect(w.said).toEqual(['lost']);
    w.fs.setDown(false);
    await w.at(WAIT_AFTER + 3000);
    expect(w.said).toEqual(['lost', 'back']);
  });
});

describe('the jobs list (review S4-44)', () => {
  it('each poll gives its list — the status line reads this one (no second read of the server)', async () => {
    const fs = fakeServer();
    const got: string[][] = [];
    const res = openResults({ server: fs.server, waiter: 'w1', onJobs: (l) => got.push(l.map((j) => j.id)) });
    fs.jobs.set('j1', { id: 'j1', status: 'running' });
    await res.poll();
    fs.jobs.set('j2', { id: 'j2', status: 'queued', ahead: 0 });
    await res.poll();
    expect(got).toEqual([['j1'], ['j1', 'j2']]);
  });
});

describe('a window with several questions (review S4-46)', () => {
  it('each question is watched by its own name: [다시 계산] of one asks that one only; the others are not asked again', async () => {
    const { fs, res, watch, state, at } = world();
    watch('w1', Q('big'));              // (the window's big question)
    watch('w1:dg', Q('diag', { what: 'diagnosis' })); // (its diagnosis line — watched by its own name)
    await flush();
    fs.give({ rows: 1 }, (p) => p.q.target === 'big');
    fs.fail(new AskError('500 /diag', false), (p) => p.q.target === 'diag');
    await at(10);
    expect([state('w1'), state('w1:dg')]).toEqual(['ready', 'failed']);
    const asked = fs.calls.ask;
    res.start('w1:dg'); // ([다시 계산] on the diagnosis line)
    await flush();
    expect(fs.calls.ask - asked).toBe(1);
    expect(fs.waiting).toBe(1);
    fs.give({ ok: 1 }, (p) => p.q.target === 'diag');
    await at(20);
    expect([state('w1'), state('w1:dg')]).toEqual(['ready', 'ready']);
  });
});

describe('F4: when a wait began · whether this window is the job\'s only waiter (S5_진행_걸음0)', () => {
  it('the question\'s own start (not the 3 s step to waiting) · a job\'s start on the server (its elapsedS) · alone when it is the only waiter', async () => {
    const w = world();
    await w.at(1000);
    w.watch('a', Q('t1'));
    expect(w.res.cell('a')).toMatchObject({ state: 'changing', asked: 1000 });
    w.fs.queue({ id: 'j1', status: 'running', stage: 'fit', elapsedS: 30, waiters: 1 });
    await w.at(1000 + WAIT_AFTER);
    expect(w.res.cell('a')).toMatchObject({ state: 'waiting', asked: 1000 + WAIT_AFTER - 30000, alone: true });
    w.fs.jobs.set('j1', { id: 'j1', status: 'running', elapsedS: 31, waiters: 2 });
    await w.at(2000 + WAIT_AFTER);
    expect(w.res.cell('a')).toMatchObject({ state: 'waiting', alone: false });
  });
});

describe('the page goes (review S5-17)', () => {
  it('pageGone: every job this page waits for is told (the server lets it go after its grace) — not a question without a job', async () => {
    const w = world();
    const said: [string, string][] = [];
    (w.fs.server as { beacon?: (id: string, waiter: string) => void }).beacon = (id, waiter) => { said.push([id, waiter]); };
    w.watch('a', Q('t1'));
    w.fs.queue({ id: 'j1', status: 'running' });
    await flush();
    w.watch('b', Q('t2'));
    w.res.pageGone();
    expect(said).toEqual([['j1', 'w1']]);
  });
});
