// v0.7 2판 · stage 4 step 14 (ARCH_07 6.5 G-e — the window's scenario): the FP 연속 차트 window in the 2판 frame, on the
// e2e fixture (equipment E2E · model P1 · rolls R1 – R3): two rolls picked in the explorer → the window opens from the
// ribbon and draws a row per camera axis · the value kind from the frame's tool row · a point chosen → the frame's note
// names its bar and layer · the quick menu ends with 표시 옵션… · Esc lets the point go · no page problem.
import { expect, type Page, test } from '@playwright/test';
import { settled, watch } from './util';

const row = (page: Page, level: number, text?: string) =>
  page.locator(`[role=treeitem][aria-level="${level}"]`, text ? { hasText: text } : {}).first();
const notes = async (page: Page) => {
  const w = page.locator('.core-win', { has: page.getByTestId('fprun-body') }).first();
  return `${await w.innerText()} ${(await w.locator('[data-tip]').evaluateAll((e) => e.map((x) => x.getAttribute('data-tip')).join(' ')))}`;
};

test('2판: the FP 연속 차트 window — open on two rolls · value kind · a point · the quick menu · Esc', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
  // the explorer: dataset → E2E → P1 → R1 + R2
  for (const [level, name] of [[2, 'E2E'], [3, 'P1']] as const) {
    const r = row(page, level, name);
    await expect(r).toBeVisible({ timeout: 30_000 });
    if ((await r.getAttribute('aria-expanded')) !== 'true') await r.locator('.core-fold').click();
  }
  await row(page, 4, 'R1').click();
  await row(page, 4, 'R2').click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] });
  await page.locator('.core-rbtn[data-cmd="open.fprun"]').first().click();
  const body = page.getByTestId('fprun-body').first();
  const win = page.locator('.core-win', { has: body }).first();
  await expect(body.getByTestId('fprun-chart').first()).toBeVisible({ timeout: 60_000 });
  await expect(win.locator('.core-win-count')).toHaveText('2개');
  expect(await body.getByTestId('fprun-chart').count()).toBeGreaterThan(1);

  // the value kind from the frame's tool row (a window option)
  await win.locator('.core-win-tools [data-cmd="opt.fprun.value"]').click();
  await page.locator('[data-list="opt.fprun.value"] [data-cmd="opt.fprun.value.raw"]').click();
  await expect(win.locator('.core-win-tools [data-cmd="opt.fprun.value"]')).toContainText('측정값');
  await expect(body.getByTestId('fprun-chart').first()).toBeVisible({ timeout: 30_000 });

  // a point: the frame's note names its bar and layer
  const canvas = body.locator('[data-testid=fprun-chart] canvas').first();
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(800); // (the redraw after the value kind settles)
  const plot = (await canvas.boundingBox())!;
  await page.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5);
  await expect.poll(async () => /Bar\d+ · \d+층/.test(await notes(page)), { timeout: 10_000 }).toBe(true);

  // the quick menu over the drawing ends with 표시 옵션… (the frame's line — S4-55)
  await page.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5, { button: 'right' });
  const menu = page.getByTestId('quick-menu');
  await expect(menu).toBeVisible();
  // (the 12-line menu — 차례 0: the window's lines are under the last line '창 ▸'; 표시 옵션… is among them)
  await expect(menu.locator('[data-cmd]').last()).toHaveAttribute('data-cmd', 'win');
  await menu.locator('[data-cmd="win"]').hover();
  await expect(page.locator('[data-cmd="win.options"]:visible').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  // Esc lets the point go (one step — ARCH_05 6.7)
  await body.locator('[data-testid=fprun-chart] canvas').first().hover();
  await page.keyboard.press('Escape');
  await expect.poll(async () => /Bar\d+ · \d+층/.test(await notes(page)), { timeout: 10_000 }).toBe(false);
  expect(problems).toEqual([]);
});
