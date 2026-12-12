// 8단계 §2-1 (U-198 ① ② ③): the 2판 frame's DB 연결 — a modal (core Dialog) from the ribbon, not the old ① screen: step 1 the
// site picked only (no address · port · database · table · server make on the screen or in /api/sites) · the state band with the
// site's clock and mine · [연결] only while ● · Esc closes; [연결] → the range · preview · load of that site in the same modal
// (no site picker there) → the load ends with the new data set on the server. Needs the test SQL Server (make db-up && make db-seed).
import { expect, test, type Page } from '@playwright/test';
import { settled } from './util';

async function dbOn(page: Page) {
  const r = await page.request.get('/api/sites').catch(() => null);
  if (!r?.ok()) return false;
  const s = await r.json() as { sites: { id: string }[] };
  return s.sites.some((x) => x.id === 'test');
}
const HIDDEN = /127\.0\.0\.1|localhost|R2R_TEST|BarsData|SQL Server \d|pymssql|mssql/;

async function openModal(page: Page) {
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.home"]').click();
  await page.locator('.core-ribbon [data-cmd="baro.data.db"]').first().click();
  const m = page.getByTestId('dbc');
  await expect(m).toBeVisible();
  return m;
}

test('step 1: the site picked only · the state band · nothing of the server\'s place · Esc closes', async ({ page }) => {
  test.skip(!(await dbOn(page)), 'test SQL Server not running');
  const sites = await (await page.request.get('/api/sites')).text();
  expect(sites).not.toMatch(HIDDEN);
  expect(sites).not.toContain('config_dir');
  const m = await openModal(page);
  await expect(m.getByTestId('dbc-steps')).toHaveAttribute('data-step', 'server');
  await page.getByTestId('dbc-site-test').click();
  await expect(m.getByTestId('dbc-band')).toHaveAttribute('data-ok', '1', { timeout: 20_000 });
  await expect(m.getByTestId('dbc-band')).toContainText(/연결됨 · 왕복 \d+(\.\d+)? ms/);
  await expect(m.getByTestId('dbc-clock')).toContainText(/사이트 현지 \d\d:\d\d\(Asia\/Seoul\) · 내 시각 \d\d:\d\d/);
  await expect(m.getByTestId('dbc-auth')).toBeDisabled();
  await expect(m.getByTestId('dbc-go')).toBeEnabled();
  expect(await page.locator('.core-dialog').innerText()).not.toMatch(HIDDEN);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('dbc')).toHaveCount(0);
});

test('[연결] → the range of that site in the modal → a load ends with the new data set', async ({ page }) => {
  test.skip(!(await dbOn(page)), 'test SQL Server not running');
  test.setTimeout(180_000);
  const m = await openModal(page);
  await page.getByTestId('dbc-site-test').click();
  await expect(m.getByTestId('dbc-band')).toHaveAttribute('data-ok', '1', { timeout: 20_000 });
  await m.getByTestId('dbc-go').click();
  await expect(m.getByTestId('dbc-steps')).toHaveAttribute('data-step', 'range');
  await expect(m.getByTestId('dbs-range')).toBeVisible(); // (the 시안 S8_2 — the site was picked in step 1)
  await expect(m.locator('#db-site')).toHaveCount(0);
  await expect(m.getByLabel('조회 시작')).toHaveValue(/^\d{4}-/); // (the form's own values land first — the site's kept form or today; typed before that is overwritten)
  await m.getByLabel('조회 시작').fill('2026-11-03 00:00');
  await m.getByLabel('조회 끝').fill('2026-11-03 23:59');
  await m.getByRole('group', { name: '설비' }).getByLabel('SEQ4').check({ timeout: 30_000 }).catch(async () => {
    await m.getByRole('button', { name: '최근 1일로 넓히기' }).click();
    await m.getByRole('group', { name: '설비' }).getByLabel('SEQ4').check({ timeout: 60_000 });
  });
  // (S7-187 §3: the flaky of u204m — the button stayed off 3 minutes; when it does again, the failure says why: period · preview)
  const go = m.getByRole('button', { name: '조회 미리보기' });
  await expect.poll(async () => ((await go.isEnabled()) ? 'on' : `off — ${await go.getAttribute('data-why')}`), { timeout: 60_000 }).toBe('on');
  await go.click();
  await expect(m.getByTestId('db-preview')).toBeVisible({ timeout: 30_000 });
  const name = `e2e-dbc-${Date.now()}`;
  await m.getByLabel('DB 데이터셋 이름').fill(name);
  await m.getByTestId('db-load-go').click();
  await expect(m.getByTestId('dbc-steps')).toHaveAttribute('data-step', 'load', { timeout: 15_000 }); // (the 시안 S8_3)
  await expect(m.locator('[data-testid=dbs-progress], [data-testid=dbs-done]')).toBeVisible();
  await expect.poll(async () => ((await (await page.request.get('/api/datasets')).json()) as { name: string }[]).some((d) => d.name === name),
    { timeout: 150_000 }).toBe(true);
  await expect(m.getByTestId('dbs-done')).toHaveAttribute('data-status', 'done', { timeout: 60_000 });
  expect(await page.locator('.core-dialog').innerText()).not.toMatch(HIDDEN);
  // U-204 차례 4: the loaded set made again from its kept rows — from the 데이터 세트 창, the same progress as a load, the same set
  await page.keyboard.press('Escape');
  await page.locator('.core-ribbon-tabs [data-tab="tab.file"]').click();
  await page.locator('.core-ribbon [data-cmd="baro.go.data"]').first().click();
  const made = (await (await page.request.get('/api/datasets')).json() as { id: string; name: string }[]).find((d) => d.name === name)!;
  await page.locator(`[data-testid=dsp-row][data-id="${made.id}"]`).click();
  await page.getByTestId('dsp-rebuild').click();
  await expect(page.getByTestId('loadp')).toBeVisible();
  await expect(page.getByTestId('loadp').getByTestId('dbs-done')).toHaveAttribute('data-status', 'done', { timeout: 120_000 });
  const after = (await (await page.request.get('/api/datasets')).json() as { id: string; name: string }[]).filter((d) => d.name === name);
  expect(after.map((d) => d.id)).toEqual([made.id]); // (the same data set — not a new one)
  const list = await (await page.request.get('/api/datasets')).json() as { id: string; name: string }[];
  for (const d of list.filter((x) => x.name === name)) expect((await page.request.delete(`/api/datasets/${d.id}`)).ok()).toBeTruthy(); // (the shared fixture as it was)
});
