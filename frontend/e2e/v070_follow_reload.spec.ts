// v0.7 2판 · 5단계 차례 3-나 걸음 7 (review S5-5 §2 — the matrix's reload defect b721cb7, found only on data whose roll names
// carry no time: the e2e fixture's R1 · R2 · R3): the other windows that follow the group — FP 연속 차트 · FP 차트 · 롤 요약 —
// with the model picked and a bar made the current one from the run chart, the page reloaded: each draws again (none waits
// for good on "불러오는 중"), the FP chart on that bar.
import { expect, type Page, test } from '@playwright/test';
import { settled, watch } from './util';

const row = (page: Page, level: number, text?: string) =>
  page.locator(`[role=treeitem][aria-level="${level}"]`, text ? { hasText: text } : {}).first();

test('2판: the model picked, a bar current from the run chart, reloaded — FP 연속 차트 · FP 차트 · 롤 요약 draw again', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
  for (const [level, name] of [[2, 'E2E'], [3, 'P1']] as const) {
    const r = row(page, level, name);
    await expect(r).toBeVisible({ timeout: 30_000 });
    if ((await r.getAttribute('aria-expanded')) !== 'true') await r.locator('.core-fold').click();
  }
  await row(page, 3, 'P1').click(); // (the model)
  await page.locator('.core-ribbon-tabs [data-tab="tab.home"]').click();
  await page.locator('[data-cmd="arrange.tile"]').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.roll"]').click();
  for (const id of ['fprun', 'rollsum']) await page.locator(`.core-ribbon [data-cmd="open.${id}"]`).click();
  const run = page.getByTestId('fprun-body').first();
  const canvas = run.locator('[data-testid=fprun-chart] canvas').first();
  await expect(canvas).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(800);
  // a point of the run chart: its bar the current one — the FP chart follows
  const plot = (await canvas.boundingBox())!;
  await page.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5);
  // (F3 · 0a99489: the ribbon's FP 차트 refuses a model — it is opened for the point's bar from its quick menu; the model stays picked)
  await page.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5, { button: 'right' });
  await page.locator('[data-testid=quick-menu] [data-cmd="open.fpchart"]').click();
  const fp = page.locator('[data-testid=fpchart-body]').first();
  await expect(fp.getByTestId('fp-chart-x')).toBeVisible({ timeout: 30_000 });
  const uid = await fp.getAttribute('data-uid');
  expect(uid).toMatch(/\|Bar\d+\|/);

  // reloaded: each window draws again — none stays on "불러오는 중"
  await page.reload();
  await expect(page.getByTestId('fprun-body').first().locator('[data-testid=fprun-chart]').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-testid=fpchart-body]').first().getByTestId('fp-chart-x')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('cards-body-sum').getByTestId('roll-summary-title')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/불러오는 중/)).toHaveCount(0, { timeout: 60_000 });
  expect(await page.locator('[data-testid=fpchart-body]').first().getAttribute('data-uid')).toBe(uid);
  expect(problems).toEqual([]);
});
