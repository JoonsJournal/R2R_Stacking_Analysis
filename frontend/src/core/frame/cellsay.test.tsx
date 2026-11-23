// Step 7 (ARCH_04 6.4): a window's result cell said by the frame — waiting (how far · [기다리지 않기]) · failed (why ·
// [다시 계산]) · the server restarted · stopped · stale (a band) · changing (veiled) · a long one not asked ([계산]);
// nothing when it is there. The window writes none of these.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CellLine, CellSay } from './CellSay';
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
    expect(line(c({ state: 'failed', why: 'x' }))).toMatch(/진단.*계산하지 못함 — x.*다시 계산/);
  });
});
