// U-204 [모두 이 판에 맞추기] (걸음 0-b §9-4 · S7-182a §2): the band in the 데이터 세트 창 → the check (a bar) → the plan (what to do ·
// size · time · 어림) → [시작] → each line its own state and time → every line ✓ → the band gone (the list reads health.json).
import { expect, test } from '@playwright/test';
import { settled } from './util';

test('the band · the plan · the run · done — and the band goes', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.file"]').click();
  await page.locator('.core-ribbon [data-cmd="baro.go.data"]').first().click();
  await expect(page.getByTestId('dsp-align-band')).toBeVisible();
  await page.getByTestId('dsp-align').click();
  const plan = page.getByTestId('align-plan');
  await expect(plan.getByTestId('align-plan-line').first()).toBeVisible({ timeout: 120_000 });
  await expect(plan).toContainText(/모두 약/);
  await plan.getByTestId('align-start').click();
  const run = page.getByTestId('align-run');
  await expect(run.getByTestId('align-line').first()).toBeVisible();
  await expect(run).toHaveAttribute('data-status', 'done', { timeout: 240_000 });
  for (const s of await run.getByTestId('align-line').evaluateAll((e) => e.map((x) => x.getAttribute('data-state')))) expect(s).toBe('done');
  await page.keyboard.press('Escape');
  await page.locator('.core-ribbon-tabs [data-tab="tab.file"]').click();
  await page.locator('.core-ribbon [data-cmd="baro.go.data"]').first().click();
  await expect(page.getByTestId('dsp-side')).toBeVisible();
  await expect(page.getByTestId('dsp-align-band')).toHaveCount(0);
});
