// Load cancel on screen (PLAN E4): the click shows "취소 중…(경과 n초) — 무엇을 기다리는지" at once with the
// button locked; a cancelled load says how long it took and, when the socket had to be shut, that the DB may
// still run the statement. The server side (≤ 3 s on both drivers, nothing left on the server, the dataset
// untouched) is backend/tests/test_cancel_db.py; here the job's events are given.
import { expect, type Page, test } from '@playwright/test';

const snap = (status: string, extra: Record<string, unknown> = {}) => ({
  job_id: 'fake', status, stage: 'fetch', source: 'db', site: 'test',
  stages: [{ key: 'connect', title: 'DB 연결', state: 'done', n: null, total: null },
    { key: 'fetch', title: '조회·다운로드', state: status === 'cancelled' ? 'warn' : 'running', n: 0, total: 1 }],
  progress: 0.2, stage_progress: 0, current: '', n: 0, total: 1, elapsed_s: 4, eta_s: null, logs: [], log_count: 0,
  error: null, summary: status === 'cancelled' ? { cancelled: true } : null, uploaded_at: '2026-11-11T23:00:00', queue_position: 0,
  ...extra,
});

async function startFake(page: Page, events: object[]) {
  await page.route('**/api/load', (r) => r.fulfill({ json: { job_id: 'fake' } }));
  await page.route('**/api/load/fake/events', (r) => r.fulfill({
    status: 200, headers: { 'content-type': 'text/event-stream' }, body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''),
  }));
  await page.goto('/data');
  await page.getByTestId('file-load').locator('summary').click();
  await page.locator('input[type=file]').first().setInputFiles({ name: 'EQ01_BAR0001.csv', mimeType: 'text/csv', buffer: Buffer.from('x') });
  await page.getByRole('button', { name: '로드 시작' }).click();
}

test('the click shows 취소 중… at once and locks the button', async ({ page }) => {
  let asked = 0;
  await page.route('**/api/load/fake/cancel', async (r) => { asked++; await new Promise((ok) => setTimeout(ok, 1500)); await r.fulfill({ json: { status: 'cancelling' } }); });
  await startFake(page, [snap('running')]);
  const btn = page.getByTestId('load-cancel');
  await expect(btn).toBeEnabled();
  const t0 = Date.now();
  await btn.click();
  await expect(page.getByTestId('cancelling')).toContainText(/^취소 중…\(경과 \d+초\) — DB 조회를 멈추는 중$/);
  expect(Date.now() - t0).toBeLessThan(400); // the click itself, not the server's answer (held 1.5 s here)
  await expect(btn).toBeDisabled();
  await btn.click({ force: true });
  expect(asked).toBe(1);
});

test('a cancelled load: the time it took, and the note when the socket was shut', async ({ page }) => {
  await startFake(page, [snap('cancelling', { cancel: { elapsed_s: 1.2, waiting_for: 'DB 조회를 멈추는 중', cancel_s: null, forced: false } }),
    snap('cancelled', { cancel: { elapsed_s: 2.1, waiting_for: null, cancel_s: 2.1, forced: true } })]);
  await expect(page.getByText('데이터 로드 — 취소됨')).toBeVisible();
  await expect(page.getByTestId('cancelled-note')).toHaveText('취소됨 — 기존 데이터셋은 그대로입니다 · 취소에 2.1초 · DB 쪽 조회가 잠시 더 돌 수 있음(결과는 쓰지 않음)');
});
