// 7-나 걸음 1 (S7_rc6_걸음0_7나 §8 걸음 1 받는 값): useCtx's pieces — one question per window (a Bar window with its bar) · the
// seven slots from the answer (missing → what makes it) · and through the results store: a new stamp of `eqview.ctx` (a new
// cause verdict — the ledger's version) makes the open window ask again (동기화 라).
import { describe, expect, it } from 'vitest';
import { fakeServer } from '../core/testkit/server';
import { openResults } from '../core/results/store';
import { ACT_WORD, CTX_NAMES, ctxOf, ctxQuestion, EQVIEW_CTX, NO_EQ } from './ctx';

const T = { root: 'ds1', key: 'k1', eq: 'EQ017', product: 'CM31', rolls: ['R1', 'R2'], bar: 'u9' };
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('useCtx — the question', () => {
  it('a roll window asks without its bar · a Bar window with it · no equipment → none asked', () => {
    expect(ctxQuestion('roll', T)).toEqual({ what: 'eqview.ctx', root: 'ds1', target: 'k1', cond: { eq: 'EQ017', product: 'CM31', rolls: ['R1', 'R2'] } });
    expect(ctxQuestion('bar', T)?.cond).toMatchObject({ bar: 'u9' });
    expect(ctxQuestion('roll', { ...T, eq: null })).toBeNull();
    expect(EQVIEW_CTX.url(ctxQuestion('bar', T)!, 'sum')).toBe('/eqview/ctx?eq=EQ017&product=CM31&rolls=R1%2CR2&bar=u9');
  });
});

describe('useCtx — the seven slots', () => {
  it('no answer yet: loading · a slot the answer lacks: later · missing keeps what makes it', () => {
    expect(Object.keys(ctxOf(null))).toEqual([...CTX_NAMES]);
    expect(Object.values(ctxOf(null)).every((s) => s.state === 'loading')).toBe(true);
    const c = ctxOf({ eq: { state: 'missing', why: '원인 분석 전', act: 'cause' }, bar: { state: 'ready', data: { found: true } } });
    expect(c.eq).toEqual({ state: 'missing', why: '원인 분석 전', act: 'cause' });
    expect(ACT_WORD[c.eq.act!]).toBe('원인 분석 ▸');
    expect(c.bar.state).toBe('ready');
    expect(c.model.state).toBe('later');
    expect(Object.values(NO_EQ).every((s) => s.state === 'none')).toBe(true);
  });

  it('동기화 라: a new cause verdict (the stamp of eqview.ctx) → the open window asks again', async () => {
    const fs = fakeServer();
    let t = 0;
    const res = openResults({ server: fs.server, waiter: 'w1', now: () => t, after: () => {} });
    fs.setSettings('eqview.ctx', 'v1');
    await res.poll();
    const q = ctxQuestion('roll', T)!;
    res.watch('win1~ctx', q, 'sum', () => {});
    fs.give({ eq: { state: 'missing', why: '원인 분석 전', act: 'cause' } });
    await flush();
    expect(ctxOf(res.cell('win1~ctx')?.data).eq.state).toBe('missing');
    fs.setSettings('eqview.ctx', 'v2'); // (a cause answer was made — the ledger's version moved)
    t = 1;
    await res.poll();
    expect(res.cell('win1~ctx')?.state).toBe('stale');
    expect(fs.waiting).toBe(1); // (asked again)
    fs.give({ eq: { state: 'ready', data: { verdict: '사행 문제' } } });
    await flush();
    expect(ctxOf(res.cell('win1~ctx')?.data).eq.state).toBe('ready');
  });
});
