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

test('the status line follows the chosen site; a dead site shows a classified error that a switch clears', async ({ page }) => {
  test.skip(!(await dbOn(page)), 'test SQL Server not running');
  test.setTimeout(90_000);
  await page.goto('/data');
  await page.locator('#db-site').selectOption('test');
  await expect(page.getByTestId('sb-db')).toContainText('DB test 연결됨', { timeout: 20_000 });
  // nothing listens: the chip says 연결 실패 — the site · 연결 끊김, its tooltip the error number — never the driver's text, nor the
  // server's address (review S5-12 §2)
  await page.locator('#db-site').selectOption('closed');
  await expect(page.getByTestId('sb-db')).toContainText('DB closed', { timeout: 20_000 });
  await expect(page.getByTestId('sb-db')).not.toContainText('DB test');
  const chip = page.getByTestId('db-status');
  await expect(chip).toContainText(/연결 실패 — .+ · 연결 끊김/, { timeout: 20_000 });
  await expect(chip).toHaveAttribute('title', /오류 번호 \d+/);
  await expect(chip).not.toContainText(/pymssql|OperationalError|DB-Lib/);
  // a preview on the dead site (its status answer is replaced so the button is enabled): fails at its first stage, DB 연결
  await page.route('**/api/sites/closed/status*', (route) => route.fulfill({ json: { ok: true, driver: 'pymssql', latency_ms: 1,
    server_version: '16.0 x', encrypted: null, error: null, site: 'closed', checked_at: '2026-11-07T00:00:00', cached: false } }));
  await page.getByRole('button', { name: '연결 테스트' }).click();
  await page.getByLabel('조회 시작').fill('2026-11-03 08:00');
  await page.getByLabel('조회 끝').fill('2026-11-03 08:59');
  await page.getByRole('button', { name: '조회 미리보기' }).click();
  const err = page.getByTestId('db-error');
  await expect(err).toContainText('연결 끊김 · DB 연결', { timeout: 20_000 });
  // back to the working site: the old site's error is gone
  await page.unroute('**/api/sites/closed/status*');
  await page.locator('#db-site').selectOption('test');
  await expect(err).toHaveCount(0);
  await expect(page.getByTestId('sb-db')).toContainText('DB test 연결됨', { timeout: 20_000 });
});

test('a site no longer in sites.yaml (an old name in this browser) is never pinged: the default site instead, the old values dropped', async ({ page }) => {
  const sites = (await (await page.request.get('/api/sites')).json()) as { default: string | null; sites: { id: string }[] };
  test.skip(!sites.sites.length, 'no DB site configured');
  const want = sites.default ?? sites.sites[0].id;
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('r2r.db.site', 'gone-site');
    localStorage.setItem('r2r.db.form.gone-site', '{}');
    localStorage.setItem('r2r.db.last.gone-site', 'x');
  });
  const bad: string[] = [];
  page.on('response', (r) => { if (r.url().includes('/sites/gone-site')) bad.push(`${r.status()} ${r.url()}`); });
  await page.goto('/data');
  await expect(page.getByTestId('sb-db')).toContainText(`DB ${want}`, { timeout: 15_000 });
  await page.waitForTimeout(500);
  expect(bad).toEqual([]);
  const left = await page.evaluate(() => ['r2r.db.site', 'r2r.db.form.gone-site', 'r2r.db.last.gone-site'].map((k) => localStorage.getItem(k)));
  expect(left[1]).toBeNull();
  expect(left[2]).toBeNull();
  expect(left[0]).not.toBe('gone-site');
});

test('the status line says when the automatic collection last finished, or that it failed', async ({ page }) => {
  test.skip(!(await dbOn(page)), 'test SQL Server not running');
  const ping = { ok: true, rtt_ms: 1, at: '2026-11-09T10:00:00', error: null, logins: 1, last_sql: null, login_ms: 70 };
  let collect: object = { enabled: true, every_minutes: 10, last_ok: '2026-11-09T09:57:00', ago_min: 3, last_result: '조각 1개 · DB 5,400행', error: null };
  await page.route('**/api/sites/*/ping', (route) => route.fulfill({ json: { ...ping, collect } }));
  await page.goto('/data');
  await expect(page.getByTestId('sb-collect')).toHaveText('자동 수집 3분 전 완료');
  collect = { enabled: true, every_minutes: 10, last_result: '실패 — 다음 회차에 다시 시도', error: { category: '연결 끊김', kind: 'connection', stage: '자동 수집', elapsed_s: 2, detail: '…' } };
  await page.reload();
  await expect(page.getByTestId('sb-collect')).toHaveText('자동 수집 실패 — 연결 끊김 · 다음 회차에 재시도');
  collect = { enabled: false, every_minutes: 10 };
  await page.reload();
  await expect(page.getByTestId('sb-db')).toBeVisible();
  await expect(page.getByTestId('sb-collect')).toHaveCount(0); // off (the default): nothing shown
});
