// Review S4-32: the jobs' list — each job's stage · how far · the time left; [계산 중지…] for one that can be stopped,
// off with its reason for one that cannot (a root made again — U-46: no button that does nothing).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { JobList } from './Panels';
import type { Job } from '../results/types';

const jobs: Job[] = [
  { id: 'a', status: 'running', kind: 'rebuild', root: 'ds1', steady: true, stage: '지수 계산', n: 52, total: 4788, etaS: 120 },
  { id: 'b', status: 'queued', kind: 'prepare', root: 'ds1', ahead: 1, waiters: 2 },
];

describe('the jobs\' list (S4-32)', () => {
  it('a job that cannot be stopped: [계산 중지…] off with why · another: on · how far and the queue said', () => {
    const html = renderToStaticMarkup(<JobList jobs={jobs} name={(j) => `일 ${j.id}`} stop={() => {}} />);
    const rows = html.split('<li').slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('일 a');
    // (S4-47: digit groups — the core's one formatter)
    expect(rows[0]).toContain('지수 계산 · 52 / 4,788 · 남은 약 2분');
    expect(rows[0]).toMatch(/aria-disabled="true"/);
    expect(rows[0]).toContain('멈출 수 없는 일 — 기다리지 않아도 서버에서 계속됩니다');
    expect(rows[1]).not.toMatch(/aria-disabled="true"/);
    expect(rows[1]).toContain('기다리는 중 — 앞에 1개');
  });
  it('none: said', () => {
    expect(renderToStaticMarkup(<JobList jobs={[]} name={() => ''} stop={() => {}} />)).toContain('지금 도는 계산이 없습니다');
  });
  it('S4-25: the app\'s own buttons on a row (before [계산 중지…]) · a done row (the app\'s — a file to take) has no stop', () => {
    const done: Job = { id: 'x', status: 'done', kind: 'xlsx', stage: '다 됨' };
    const html = renderToStaticMarkup(<JobList jobs={[jobs[0], done]} name={(j) => `일 ${j.id}`} stop={() => {}}
      actions={(j) => (j.id === 'x' ? [{ id: 'jobs.get', term: 'core.jobs.stop', run: () => {} }] : [])} />);
    const rows = html.split('<li').slice(1);
    expect(rows[1]).toContain('data-cmd="jobs.get"');
    expect(rows[1]).not.toContain('data-cmd="jobs.stop"');
    expect(rows[0]).toContain('data-cmd="jobs.stop"');
  });
});
