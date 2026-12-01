// v0.7 2판 · 5단계 차례 1 걸음 14 (ARCH_07 6.5 G-e — the window's scenario): ④ FP 차트 in the 2판 frame, on the e2e fixture
// (equipment E2E · model P1 · rolls R1 – R3): a roll picked → the window opens from the Bar 분석 tab on its first bar
// ("1 / n") · the camera from the frame's tool row · PageDown → the next bar · a layer clicked, ↑ the next · a span dragged →
// 층 범위로 · Esc lets the span go and the window stays (C-18 · V070_13c G-4: rc8's floating FP window closed on Esc) ·
// reloaded: the window, its camera and the layer range come back (C-18 · G-1: rc8 lost the range on a reload) · no page
// problem.
import { expect, type Page, test } from '@playwright/test';
import { settled, watch } from './util';

const row = (page: Page, level: number, text?: string) =>
  page.locator(`[role=treeitem][aria-level="${level}"]`, text ? { hasText: text } : {}).first();
const ticks = (page: Page) => page.getByTestId('fpchart-body').first().getByTestId('fp-chart-x').locator('svg').first()
  .evaluate((e) => [...e.querySelectorAll('text')].map((t) => t.textContent ?? '').filter((x) => /^\d+$/.test(x)).join(','));

test('2판: the FP 차트 window — a roll\'s bars · camera · PageDown · layer · span → range · Esc · reload', async ({ page }) => {
  test.setTimeout(150_000);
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
  await row(page, 4, 'R1').click();
  // (U-142 · U-153: the Bar windows take bars only — from the roll as a person goes: 롤 분석 › 넘기기 › Bar 분석으로 (the roll's
  //  bars become the pick); the 3D window that line opens is closed again — scripts/lib/pickBars.cjs rollToBars)
  await page.locator('.core-ribbon-tabs [data-tab="tab.roll"]').click();
  const go = page.locator('.core-ribbon [data-cmd="baro.go.bar"]').first();
  await expect(go).not.toHaveAttribute('aria-disabled', 'true', { timeout: 30_000 });
  await go.click();
  await expect(page.locator('.core-win [data-cmd="win.close"]').first()).toBeVisible({ timeout: 30_000 });
  while (await page.locator('.core-win [data-cmd="win.close"]').count()) await page.locator('.core-win [data-cmd="win.close"]').first().click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.bar"]').click();
  await page.locator('.core-rbtn[data-cmd="open.fpchart"]').first().click();
  const body = page.getByTestId('fpchart-body').first();
  const win = page.locator('.core-win', { has: body }).first();
  await expect(body.getByTestId('fp-chart-x')).toBeVisible({ timeout: 60_000 });
  await expect(win.locator('.core-win-count')).toHaveText(/^1 \/ \d+$/);

  // the camera from the frame's tool row (a window option)
  await win.locator('.core-win-tools [data-cmd="opt.fpchart.cam"]').click();
  await page.locator('[data-list="opt.fpchart.cam"] [data-cmd="opt.fpchart.cam.FP2"]').click();
  await expect(body.getByTestId('fp-chart-x')).toContainText('FP2_DX', { timeout: 30_000 });

  // PageDown: the next bar of the roll (the frame's paging — UI_02 B-21)
  await body.getByTestId('fp-chart-x').locator('svg').first().hover();
  await page.keyboard.press('PageDown');
  await expect(win.locator('.core-win-count')).toHaveText(/^2 \/ \d+$/, { timeout: 30_000 });
  await expect(body.getByTestId('fp-chart-x')).toContainText('FP2_DX', { timeout: 30_000 });

  // a layer clicked · ↑ the next (B-20)
  const svg = body.getByTestId('fp-chart-x').locator('svg').first();
  await page.waitForTimeout(500);
  const g = (await svg.boundingBox())!;
  await page.mouse.click(g.x + g.width * 0.5, g.y + g.height * 0.5);
  const chart = body.getByTestId('fp-chart-x');
  await expect.poll(async () => Number(await chart.getAttribute('data-sel')), { timeout: 10_000 }).toBeGreaterThan(0);
  const k0 = Number(await chart.getAttribute('data-sel'));
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => Number(await chart.getAttribute('data-sel')), { timeout: 10_000 }).toBeGreaterThan(k0);

  // a span dragged → 층 범위로 (the group's layer range)
  const whole = await ticks(page);
  await page.mouse.move(g.x + g.width * 0.5, g.y + g.height * 0.3); await page.mouse.down();
  await page.mouse.move(g.x + g.width * 0.5, g.y + g.height * 0.6, { steps: 8 }); await page.mouse.up();
  await body.getByTestId('fp-sel-range').click();
  await expect.poll(() => ticks(page), { timeout: 10_000 }).not.toBe(whole);
  const ranged = await ticks(page);

  // Esc lets a new span go — the window stays (G-4)
  await page.mouse.move(g.x + g.width * 0.5, g.y + g.height * 0.4); await page.mouse.down();
  await page.mouse.move(g.x + g.width * 0.5, g.y + g.height * 0.5, { steps: 6 }); await page.mouse.up();
  await expect(body.getByTestId('fp-sel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(body.getByTestId('fp-sel')).toHaveCount(0);
  await expect(win).toBeVisible();
  expect(await page.locator('.core-win', { has: page.getByTestId('fpchart-body') }).count()).toBe(1);

  // reloaded: the window, its camera and the layer range come back (G-1)
  await page.reload();
  await settled(page);
  const body2 = page.getByTestId('fpchart-body').first();
  await expect(body2.getByTestId('fp-chart-x')).toBeVisible({ timeout: 60_000 });
  await expect(body2.getByTestId('fp-chart-x')).toContainText('FP2_DX', { timeout: 30_000 });
  await expect.poll(() => ticks(page), { timeout: 15_000 }).toBe(ranged);
  expect(problems).toEqual([]);
});
