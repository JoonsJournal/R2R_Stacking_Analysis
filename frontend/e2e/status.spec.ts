// Always-visible status line (2-7): DB connection and round trip (pooled ping), the last SQL time; a
// running preview whose progress does not move for 10 s says "DB 응답 대기 중 (경과 n초)".
import { expect, type Page, test } from '@playwright/test';

async function dbOn(page: Page) {
  const r = await page.request.get('/api/sites');
  return ((await r.json()) as { sites: unknown[] }).sites.length > 0;
}

test('status line: connection, round trip, last SQL; a stuck preview says DB 응답 대기 중', async ({ page }) => {
  test.skip(!(await dbOn(page)), 'test SQL Server not running');
  test.setTimeout(90_000);
  await page.goto('/data');
  await expect(page.getByTestId('sb-db')).toContainText(/연결됨 · 왕복 [\d.]+ ms/, { timeout: 20_000 });
  await expect(page.getByTestId('db-status')).toContainText('연결됨', { timeout: 15_000 });
  // a preview whose status never moves (the server answer is held at one running snapshot)
  await page.route('**/api/preview_jobs/*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    await route.fulfill({ json: { job_id: 'x', status: 'running', stage: 'count', progress: 0, elapsed_s: 1, result: null, error_info: null,
      long: false, note: null, stages: [{ key: 'count', title: '행 수 집계', state: 'running', elapsed_s: 1 }] } });
  });
  await page.getByLabel('조회 시작').fill('2026-11-03 08:00');
  await page.getByLabel('조회 끝').fill('2026-11-03 08:59');
  await page.getByRole('button', { name: '조회 미리보기' }).click();
  await expect(page.getByTestId('sb-job')).toContainText('미리보기 · 행 수 집계');
  await expect(page.getByTestId('sb-stall')).toContainText(/DB 응답 대기 중 \(경과 1\d초\)/, { timeout: 20_000 });
  await expect(page.getByTestId('sb-sql')).toContainText(/마지막 SQL [\d.]+ ms/, { timeout: 20_000 });
});
