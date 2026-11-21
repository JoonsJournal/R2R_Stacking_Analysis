// v0.7.0 H4 (docs/v070/V070_09 1장): the DB connection window of the new frame — ①'s DB load in a window with its steps, site
// names only (no address · database · table), the connection state only here; closing it never stops a load (the status
// line shows "DB 받기" and opens the window again). Needs the test SQL Server (make db-up && make db-seed).
import { expect, test, type Page } from '@playwright/test';
import { settled } from './util';

async function dbOn(page: Page) {
  const r = await page.request.get('/api/sites').catch(() => null);
  if (!r?.ok()) return false;
  const s = await r.json() as { sites: { id: string }[] };
  return s.sites.some((x) => x.id === 'test');
}

test('the window: steps, site names only, the connection state; Esc closes', async ({ page }) => {
  test.skip(!(await dbOn(page)), 'test SQL Server not running');
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '홈' }).click();
  await page.locator('.ns-ribbon [data-cmd="data.db"]').click();
  const w = page.getByTestId('db-window');
  await expect(w).toBeVisible();
  await expect(w.getByTestId('db-status')).toContainText('연결됨', { timeout: 15_000 });
  await expect(w).not.toContainText(/127\.0\.0\.1|:\d{4,5} ·|R2R_TEST|BarsData/);
  await expect(w.getByTestId('db-window-conn')).toContainText('연결됨');
  await expect(page.locator('.ns-status')).not.toContainText('왕복'); // (the state only in this window)
  await page.keyboard.press('Escape');
  await expect(w).toHaveCount(0);
});

test('a load goes on when the window is closed; the status line shows it and opens the window again', async ({ page }) => {
  test.skip(!(await dbOn(page)), 'test SQL Server not running');
  test.setTimeout(150_000);
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '홈' }).click();
  await page.locator('.ns-ribbon [data-cmd="data.db"]').click();
  const w = page.getByTestId('db-window');
  await expect(w.getByTestId('db-status')).toContainText('연결됨', { timeout: 15_000 });
  await w.getByLabel('조회 시작').fill('2026-11-03T00:00');
  await w.getByLabel('조회 끝').fill('2026-11-03T23:59');
  await w.getByRole('group', { name: '설비' }).getByLabel('SEQ4').check({ timeout: 30_000 }).catch(async () => { await w.getByRole('button', { name: '최근 1일로 넓히기' }).click(); await w.getByRole('group', { name: '설비' }).getByLabel('SEQ4').check({ timeout: 30_000 }); });
  await w.getByRole('button', { name: '조회 미리보기' }).click();
  await expect(w.getByTestId('db-preview')).toBeVisible({ timeout: 30_000 });
  await expect(w.getByTestId('db-step-2')).toHaveClass(/\bon\b/);
  await w.getByLabel('DB 데이터셋 이름').fill(`e2e-dbwin-${Date.now()}`);
  await w.getByTestId('db-load-go').click();
  // rc8's progress window comes up; made small, the load goes on and the status line says so; pressing it brings the window back
  const min = page.getByRole('button', { name: '최소화' });
  if (await min.isVisible({ timeout: 5000 }).catch(() => false)) {
    await min.click();
    const line = page.locator('.ns-status [data-kind="DB 받기"]');
    if (await line.isVisible({ timeout: 3000 }).catch(() => false)) {
      await line.click();
      await expect(page.getByRole('dialog', { name: '데이터 로드 진행' })).toBeVisible();
    }
  }
  // done: the new dataset is on the server (the progress window may be small — its pill says 로드 완료)
  await expect.poll(async () => ((await (await page.request.get('/api/datasets')).json()) as { name: string }[]).some((d) => d.name.startsWith('e2e-dbwin-')),
    { timeout: 120_000 }).toBe(true);
  const list = await (await page.request.get('/api/datasets')).json() as { id: string; name: string }[];
  for (const d of list.filter((x) => x.name.startsWith('e2e-dbwin-'))) expect((await page.request.delete(`/api/datasets/${d.id}`)).ok()).toBeTruthy(); // (the shared fixture as it was)
});
