// Step 7 (ARCH_04 6.4): a window's result cell said by the frame — waiting (how far · [기다리지 않기]) · failed (why ·
// [다시 계산]) · the server restarted · stopped · stale (a band) · changing (veiled) · a long one not asked ([계산]);
// nothing when it is there. The window writes none of these.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CellLine, CellSay, cellWhy } from './CellSay';
import type { Cell } from '../results/types';

const say = (c: Cell | null) => renderToStaticMarkup(<CellSay cell={c} start={() => {}} leave={() => {}} />);
const line = (c: Cell | null) => renderToStaticMarkup(<CellLine cell={c} label="진단" start={() => {}} leave={() => {}} />);
const c = (o: Partial<Cell>): Cell => ({ state: 'none', since: 0, ...o });

describe('a result cell in the frame\'s words (step 7)', () => {
  it('ready · none: nothing', () => {
    expect(say(c({ state: 'ready', data: 1 }))).toBe('');
    expect(say(c({ state: 'none' }))).toBe('');
    expect(line(c({ state: 'ready' }))).toBe('');
  });
  it('waiting: how far and [기다리지 않기] · queued: the line ahead', () => {
    const w = say(c({ state: 'waiting', job: { id: 'j', status: 'running', stage: '단계 하나', n: 2, total: 5, etaS: 40 } }));
    expect(w).toContain('계산 중'); expect(w).toContain('단계 하나 · 2 / 5 · 남은 40초'); expect(w).toContain('기다리지 않기');
    expect(say(c({ state: 'waiting', job: { id: 'j', status: 'queued', ahead: 2 } }))).toContain('기다리는 중 — 앞에 2개');
    expect(line(c({ state: 'waiting', job: { id: 'j', status: 'running', stage: '단계 하나', n: 1, total: 3 } }))).toMatch(/진단.*계산 중 · 단계 하나 · 1 \/ 3.*기다리지 않기/);
  });
  it('failed (why) · restarted · stopped: [다시 계산] · stale: a band · changing: veiled · offer: [계산]', () => {
    expect(say(c({ state: 'failed', why: '500 /x' }))).toMatch(/계산하지 못함 — 500 \/x.*다시 계산/);
    expect(say(c({ state: 'failed', why: 'restarted' }))).toContain('서버가 다시 켜져 계산이 멈췄습니다');
    expect(say(c({ state: 'cancelled' }))).toMatch(/계산을 멈췄습니다.*다시 계산/);
    expect(say(c({ state: 'stale', data: 1 }))).toMatch(/data-cell="stale".*낡음.*다시 계산/);
    expect(say(c({ state: 'changing' }))).toContain('바뀌는 중');
    expect(say(c({ state: 'none', offer: true }))).toMatch(/오래 걸리는 계산.*>계산</);
    expect(line(c({ state: 'failed', why: 'a b' }))).toMatch(/진단.*계산하지 못함 — a b.*다시 계산/);
  });
  it('rc10 S8-27d ④: the reason is words — never the store\'s key (wrongRoot · failed · restarted · an unknown one → —)', () => {
    expect([cellWhy('wrongRoot'), cellWhy('failed'), cellWhy('restarted'), cellWhy('stopped')])
      .toEqual(['답이 다른 자료의 것', '서버의 계산이 실패함', '서버가 다시 켜져 계산이 멈췄습니다', '계산을 멈췄습니다']);
    expect([cellWhy('some_new_key'), cellWhy(''), cellWhy(null), cellWhy('500 /api/x')]).toEqual(['—', '—', '—', '500 /api/x']);
    expect(say(c({ state: 'failed', why: 'wrongRoot' }))).toContain('계산하지 못함 — 답이 다른 자료의 것');
    expect(line(c({ state: 'failed', why: 'failed' }))).toContain('계산하지 못함 — 서버의 계산이 실패함');
    expect(say(c({ state: 'failed', why: 'x' }))).not.toMatch(/— x</);
  });
});

describe('F4: a wait says its seconds and how far (S5_진행_걸음0)', () => {
  const now = Date.now();
  it('over 1 s: the seconds from when the question went out — not before', () => {
    expect(say(c({ state: 'waiting', asked: now - 3200, since: now }))).toContain('계산 중 · 3초');
    expect(say(c({ state: 'waiting', asked: now - 300, since: now }))).not.toMatch(/\d초/);
    expect(say(c({ state: 'changing', asked: now - 2500, since: now }))).toContain('2초');
  });
  it('a job that knows how far: a meter at its fraction (else n / N) · any other wait: a moving meter', () => {
    const j = { id: 'j', status: 'running' as const, stage: '단계 하나', fraction: 0.4 };
    expect(say(c({ state: 'waiting', asked: now - 2000, since: now, job: j }))).toMatch(/core-cell-meter"[^>]*aria-valuenow="40"/);
    expect(say(c({ state: 'waiting', asked: now - 2000, since: now, job: { id: 'j', status: 'running', n: 1, total: 4 } }))).toMatch(/aria-valuenow="25"/);
    expect(say(c({ state: 'waiting', asked: now - 2000, since: now }))).toContain('core-cell-meter moving');
  });
  it('the only waiter: the button stops the job ("멈춤") · else 기다리지 않기 · over 60 s: 오래 걸립니다', () => {
    const j = { id: 'j', status: 'running' as const };
    expect(say(c({ state: 'waiting', since: now, job: j, alone: true }))).toContain('>멈춤<');
    expect(say(c({ state: 'waiting', since: now, job: j, alone: false }))).toContain('>기다리지 않기<');
    expect(say(c({ state: 'waiting', asked: now - 61000, since: now }))).toContain('오래 걸립니다');
  });
});

describe('F4: the time left (review S5-16 §3)', () => {
  it("the server's; else from how far and how long — past a tenth only", () => {
    const j = { id: 'j', status: 'running' as const, stage: 's' };
    expect(say(c({ state: 'waiting', since: 0, job: { ...j, fraction: 0.5, elapsedS: 40 } }))).toContain('남은 40초');
    expect(say(c({ state: 'waiting', since: 0, job: { ...j, fraction: 0.05, elapsedS: 40 } }))).not.toContain('남은');
    expect(line(c({ state: 'waiting', since: 0, job: { ...j, fraction: 0.25, elapsedS: 60 } }))).toContain('남은 약 3분');
  });
});
