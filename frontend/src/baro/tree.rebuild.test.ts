// Review S4-24: a data set made again for this version — the root's rows say it and how far (stage · n / N · the time left)
// with [기다리지 않기]; no tree before it is done (no grades of the old key); leaving tells the server (the work goes on)
// and [다시 기다리기] follows again; done → the tree is read; failed → said. (The server faked: fetch replaced.)
import { afterEach, describe, expect, it, vi } from 'vitest';
import './terms';
import type { Job } from '../core/results/types';
import { BaroTree, rebuildLeft, rebuildSay } from './tree';

type Reply = { status?: number; body: unknown };
function fakeServer(script: (url: string, init?: RequestInit) => Reply) {
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    const r = script(url, init);
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body } as Response;
  }));
  return calls;
}
const TREE = { n_rolls: 1, equipments: [{ equip: 'EQ001', n_bars: 3, products: [{ product: 'CM03', n_bars: 3, rolls: [{ roll: 'R1@x', n_bars: 3, n_all: 3, worst: 'B', start: null }] }] }] };
const job = (o: Record<string, unknown>) => ({ id: 'j1', status: 'running', stage: '지수 계산', n: 312, total: 874, etaS: 380, ...o }) as unknown as Job;
const root = (t: BaroTree) => t.loadOf(t.rootRef('ds1'));

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('a root made again for this version (S4-24)', () => {
  it('the words: stage · n / N · the time left', () => {
    expect(rebuildSay(job({}))).toBe('지수 계산 · 312 / 874');
    expect(rebuildLeft(job({}))).toBe('남은 약 6분');
    expect(rebuildSay(job({ stage: '읽기', total: 0, etaS: 40 }))).toBe('읽기');
    expect(rebuildLeft(job({ etaS: 40 }))).toBe('남은 40초');
    expect(rebuildLeft(job({ etaS: null }))).toBeUndefined();
    expect(rebuildSay(job({ stage: null, total: 0, etaS: null }))).toBe('');
  });

  it('busy with how far — no tree until done, then the tree is read', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let state = job({});
    const calls = fakeServer((url) => {
      if (url.includes('/q/roots/')) return { body: state.status === 'done' ? { state: 'ready' } : { state: 'rebuilding', job: state } };
      if (url.includes('/q/jobs/')) return { body: state };
      if (url.includes('/explorer?')) return { body: TREE };
      return { status: 404, body: null };
    });
    const t = new BaroTree('/api', () => 'w1', 1000);
    root(t);
    await vi.waitFor(() => expect(root(t).state).toBe('busy'));
    const l = root(t) as { state: 'busy'; say: string; detail?: string; share?: number; note?: string; action?: { text: string } };
    expect(l.say).toBe('이 판으로 다시 만드는 중');
    expect(l.detail).toBe('지수 계산 · 312 / 874');
    expect(l.note).toBe('남은 약 6분');
    expect(l.share).toBeCloseTo(312 / 874);
    expect(l.action?.text).toBe('기다리지 않기');
    expect(calls.some((c) => c.includes('/explorer?'))).toBe(false); // (no tree of the old key's values)
    expect(calls[0]).toBe('GET /api/q/roots/ds1/open?waiter=w1');
    state = job({ n: 700, etaS: 60 });
    await vi.advanceTimersByTimeAsync(1000);
    expect((root(t) as { detail: string }).detail).toContain('700 / 874');
    state = job({ status: 'done' });
    await vi.advanceTimersByTimeAsync(1000);
    await vi.waitFor(() => expect(root(t).state).toBe('ready'));
    expect(t.children(t.rootRef('ds1'), {})?.map((r) => r.id)).toEqual(['EQ001']);
  });

  it('[기다리지 않기] tells the server and stops looking; [다시 기다리기] follows again', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const calls = fakeServer((url) => url.includes('/leave') ? { body: job({}) } : url.includes('/q/roots/') ? { body: { state: 'rebuilding', job: job({}) } } : { body: job({}) });
    const t = new BaroTree('/api', () => 'w1', 1000);
    root(t);
    await vi.waitFor(() => expect(root(t).state).toBe('busy'));
    (root(t) as { action: { run: () => void } }).action.run();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toContain('POST /api/q/jobs/j1/leave?waiter=w1');
    const l = root(t) as { say: string; action: { text: string; run: () => void } };
    expect(l.say).toBe('다시 만드는 중 — 기다리지 않음');
    expect((l as { detail?: string }).detail).toBe('일은 서버에서 계속됩니다');
    const n = calls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls.length).toBe(n); // (not looking any more)
    expect(l.action.text).toBe('다시 기다리기');
    l.action.run();
    await vi.advanceTimersByTimeAsync(0);
    expect(calls.slice(n)).toContain('GET /api/q/roots/ds1/open?waiter=w1');
  });

  it('a failed rebuild is said · an older server (no such address) reads the tree as before', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fakeServer((url) => url.includes('/q/roots/') ? { body: { state: 'rebuilding', job: job({}) } } : { body: job({ status: 'failed', error: 'MemoryError: x' }) });
    const t = new BaroTree('/api', () => 'w1', 1000);
    root(t);
    await vi.waitFor(() => expect(root(t).state).toBe('busy'));
    await vi.advanceTimersByTimeAsync(1000);
    await vi.waitFor(() => expect(root(t)).toEqual({ state: 'failed', why: '다시 만들지 못함 — MemoryError: x' }));
    vi.unstubAllGlobals();
    fakeServer((url) => url.includes('/q/roots/') ? { status: 404, body: null } : { body: TREE });
    const old = new BaroTree('/api', () => 'w1');
    root(old);
    await vi.waitFor(() => expect(root(old).state).toBe('ready'));
  });

  it('S4-33 ①: a failure without a reason and a stop are said in words — never the status itself', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    for (const [st, words] of [['failed', '다시 만들지 못함 — 서버가 까닭을 알리지 않음 · 다시 열면 다시 만듦'], ['cancelled', '다시 만드는 일이 멈춤(서버가 다시 켜졌을 수 있음) — 다시 열면 다시 만듦']]) {
      vi.unstubAllGlobals();
      fakeServer((url) => url.includes('/q/roots/') ? { body: { state: 'rebuilding', job: job({}) } } : { body: job({ status: st, error: null }) });
      const t = new BaroTree('/api', () => 'w1', 1000);
      root(t);
      await vi.waitFor(() => expect(root(t).state).toBe('busy'));
      await vi.advanceTimersByTimeAsync(1000);
      await vi.waitFor(() => expect(root(t)).toEqual({ state: 'failed', why: words }));
    }
  });

  it('S4-33 ②: another data set shown → this window stops waiting for the rebuild (the server is told) and stops looking', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const calls = fakeServer((url) => url.includes('/q/roots/') ? { body: { state: 'rebuilding', job: job({}) } } : { body: job({}) });
    const t = new BaroTree('/api', () => 'w1', 1000);
    t.showing('ds1');
    root(t);
    await vi.waitFor(() => expect(root(t).state).toBe('busy'));
    t.showing('ds2');
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toContain('POST /api/q/jobs/j1/leave?waiter=w1');
    const n = calls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(calls.length).toBe(n); // (no more looks)
    t.showing('ds1');
    root(t); // (shown again: asked again)
    await vi.advanceTimersByTimeAsync(0);
    expect(calls.slice(n)).toContain('GET /api/q/roots/ds1/open?waiter=w1');
  });
});
