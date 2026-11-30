// The adapter's failures (review S4-20 — what the real server cannot be made to do on cue): a 5xx or the network = ask
// again (the store asks once more after 1 s); a job's 404 = gone (the store says "restarted"); another 4xx is said and
// not asked again. The answer's stamp comes from the headers.
import { describe, expect, it } from 'vitest';
import type { Question } from '../core/results/types';
import { keyOf } from '../core/targets/types';
import { realServer } from './server';

const q: Question = { what: 'fprun', root: 'ds1', target: `ok|whole|${keyOf({ root: 'ds1', kind: 'roll', id: 'EQ1|CM3|R1@t' })}[]` };
const answer = (status: number, body: unknown = {}, headers: Record<string, string> = {}) => async () => new Response(JSON.stringify(body), { status, headers });

describe('the real adapter — failures and stamps', () => {
  it('5xx → retry · network → retry · 4xx → not · a job\'s 404 → gone', async () => {
    await expect(realServer({ fetch: answer(503) as typeof fetch }).ask(q, 'sum', 'w')).rejects.toMatchObject({ retry: true, gone: false });
    await expect(realServer({ fetch: (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch }).ask(q, 'sum', 'w')).rejects.toMatchObject({ retry: true });
    await expect(realServer({ fetch: answer(422) as typeof fetch }).ask(q, 'sum', 'w')).rejects.toMatchObject({ retry: false, gone: false });
    await expect(realServer({ fetch: answer(404) as typeof fetch }).job('j1', 'w')).rejects.toMatchObject({ gone: true, retry: false });
  });
  it("a refusal says the server's reason (detail) · without one, the code and path · a server error as before", async () => {
    const why = 'Bar22-미완: 층이 너무 적어 형상 지수를 계산할 수 없음 (3층) — 다른 bar 를 고르세요';
    await expect(realServer({ fetch: answer(409, { detail: why }) as typeof fetch }).ask(q, 'sum', 'w')).rejects.toMatchObject({ message: why, retry: false });
    await expect(realServer({ fetch: answer(409) as typeof fetch }).ask(q, 'sum', 'w')).rejects.toMatchObject({ message: expect.stringMatching(/^409 \//) });
    await expect(realServer({ fetch: answer(500, { detail: 'inside' }) as typeof fetch }).ask(q, 'sum', 'w')).rejects.toMatchObject({ message: expect.stringMatching(/^500 \//), retry: true });
  });
  it('the answer\'s stamp from the headers; the address carries the data set and the rolls', async () => {
    let url = '';
    const f = (async (u: string) => { url = u; return new Response('{"ok":1}', { status: 200, headers: { 'X-Anda-Data': 'v9', 'X-Anda-Boot': 'b7' } }); }) as unknown as typeof fetch;
    const a = await realServer({ fetch: f }).ask(q, 'sum', 'w');
    expect(a).toMatchObject({ kind: 'data', stamp: { data: { ds1: 'v9' }, boot: 'b7' }, data: { ok: 1 } });
    expect(url).toBe('/api/equipments/EQ1/fp-run?product=CM3&rolls=R1%40t&max_points=2000&dataset=ds1'); // (step 7: the points a row draws — 2000 for a piece without them)
  });
});

describe('차례 7 걸음 4 — cause.line (R5 · read only)', () => {
  it('the rolls\' cause answer — the old address, in the data set', async () => {
    let url = '';
    const f = (async (u: string) => { url = u; return new Response('{"ok":1}', { status: 200 }); }) as unknown as typeof fetch;
    await realServer({ fetch: f }).ask({ ...q, what: 'cause.line' }, 'sum', 'w');
    expect(url).toBe('/api/equipments/EQ1/cause?rolls=R1%40t&dataset=ds1');
  });
});

describe('the FP 차트\'s questions (5단계 차례 1 걸음 7)', () => {
  it('the bar · its FP series · its camera segments — the old endpoints, in the question\'s data set', async () => {
    const urls: string[] = [];
    const f = (async (u: string) => { urls.push(u); return new Response('{}', { status: 200 }); }) as unknown as typeof fetch;
    const uid = 'EQ1|CM3|t2|Bar1|S1';
    const target = `ok|whole|${keyOf({ root: 'ds1', kind: 'bar', id: uid })}[]`;
    const srv = realServer({ fetch: f });
    await srv.ask({ what: 'bar', root: 'ds1', target, opt: { mode: 'odd' } }, 'sum', 'w');
    await srv.ask({ what: 'fpseries', root: 'ds1', target, opt: { value: 'actual' } }, 'sum', 'w');
    await srv.ask({ what: 'camsegs', root: 'ds1', target }, 'sum', 'w');
    const e = encodeURIComponent(uid);
    expect(urls).toEqual([`/api/bar?uid=${e}&ref=datum&mode=odd&dataset=ds1`, `/api/bars/u/${e}/fp-series?value=actual&dataset=ds1`, `/api/bars/u/${e}/segments?cams=true&dataset=ds1`]);
  });
});

describe('③ cards\' questions (5단계 차례 2)', () => {
  it('the model\'s matrix (index · columns) · its bars · the rolls\' conclusion — the old endpoints, in the data set', async () => {
    const urls: string[] = [];
    const f = (async (u: string) => { urls.push(u); return new Response('{}', { status: 200 }); }) as unknown as typeof fetch;
    const target = `ok|whole|${keyOf({ root: 'ds1', kind: 'product', id: 'EQ1|CM3' })}[]`;
    const srv = realServer({ fetch: f });
    await srv.ask({ what: 'matrix', root: 'ds1', target, opt: { metric: 'Tilt', col_mode: 'bar' } }, 'sum', 'w');
    await srv.ask({ what: 'bars', root: 'ds1', target }, 'sum', 'w');
    await srv.ask({ what: 'rollconclusion', root: 'ds1', target, opt: { rolls: ['R1@t1', 'R2@t2'] } }, 'sum', 'w');
    expect(urls).toEqual(['/api/equipments/EQ1/matrix?product=CM3&metric=Tilt&col_mode=bar&dataset=ds1', '/api/equipments/EQ1/bars?product=CM3&dataset=ds1',
      `/api/equipments/EQ1/roll-conclusion?product=CM3&rolls=${encodeURIComponent('R1@t1,R2@t2')}&dataset=ds1`]);
  });
});
