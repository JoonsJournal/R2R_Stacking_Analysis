// RC8 묶음 C (RC8_REVIEW 1.5 · E1 ~ E4 · 회사 A2 · B14): the long calculations are server jobs. The screen shows the stage,
// n of total and the time left; a [더 계산] started before is shown again when the screen comes back; [취소] asks the
// server to stop (POST /jobs/{id}/cancel). The job is faked here (the small fixture finishes before it can be seen).
import { expect, test } from '@playwright/test';

const snap = (status: string, n: number, extra: object = {}) => ({
  job_id: 'j1', kind: 'more', status, stage: 'rolls', n, total: 100, note: 'R1', fraction: n / 100, elapsed_s: 4, eta_s: 30,
  error: null, has_file: false, result: { made: n, failed: 0 },
  stages: [{ key: 'list', label: '남은 롤 찾기', state: 'done', n: null, total: null, s: 0.1 },
    { key: 'rolls', label: '롤마다 큰 계산', state: status === 'running' ? 'running' : 'done', n, total: 100, s: 4 }], ...extra,
});

test('① [더 계산]: a running server job is shown again on coming back, [취소] stops it on the server (회사 A2 · E4)', async ({ page }) => {
  let n = 7; let cancelled = false;
  await page.route('**/api/jobs?kind=more**', (r) => r.fulfill({ json: cancelled ? [] : [snap('running', n)] }));
  await page.route('**/api/jobs/j1?**', (r) => r.fulfill({ json: cancelled ? snap('cancelled', n) : snap('running', ++n) }));
  await page.route('**/api/jobs/j1/cancel**', (r) => { cancelled = true; return r.fulfill({ json: snap('running', n) }); });
  await page.goto('/data');
  await page.getByTestId('rolltrend-summary').locator('summary').click();
  const prog = page.getByTestId('rolltrend-progress');
  await expect(prog).toContainText(/롤 \d+ \/ 100 계산 중/, { timeout: 10_000 });
  await expect(prog).toContainText('남은 약');
  await page.getByTestId('rolltrend-cancel').click();
  await expect(page.getByTestId('rolltrend-more-msg')).toContainText('취소함', { timeout: 10_000 });
  expect(cancelled).toBe(true);
});

test('⑤ while the server job runs: its stages and n of total in the wait (E1 · E2)', async ({ page }) => {
  await page.route('**/api/jobs/prepare**', (r) => r.fulfill({ json: { ...snap('running', 1), job_id: 'p1', kind: 'prepare', stage: 'heavy', total: 3,
    stages: [{ key: 'heavy', label: '롤마다 큰 계산', state: 'running', n: 1, total: 3, s: 1 }, { key: 'final', label: '원인 분석 계산', state: 'waiting', n: null, total: null, s: 0 }] } }));
  await page.route('**/api/jobs/p1?**', () => { /* never answered: the screen keeps the first state */ });
  await page.goto('/cause?eq=E2E');
  await page.getByTestId('cause-norolls-recent').click();
  const p = page.getByTestId('job-progress').first();
  await expect(p).toContainText('롤마다 큰 계산', { timeout: 10_000 });
  await expect(p).toHaveAttribute('data-total', '3');
});
