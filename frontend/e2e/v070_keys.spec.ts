// S7-174a: [단축키 · 조작 도움말] — '?' opens it (the frame's one key map) · the groups read from the app's own lists (the frame's
// keys · the charts' gestures) · find narrows · Esc closes · the ribbon's [단축키] the same.
import { expect, test } from '@playwright/test';
import { settled } from './util';

test("'?' opens the key help · find · Esc · the ribbon's button", async ({ page }) => {
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  await page.keyboard.press('?');
  const m = page.getByTestId('keys');
  await expect(m).toBeVisible();
  await expect(m.getByTestId('keys-app').getByTestId('keys-row').first()).toBeVisible();
  await expect(m.getByTestId('keys-chart').getByTestId('keys-row')).toHaveCount(15); // (검토 S8-8 R-3: + 'Z' 고른 구간으로 확대 — lib/chartKeys)
  await m.getByTestId('keys-find').fill('Home');
  await expect(m.getByTestId('keys-chart').getByTestId('keys-row')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('keys')).toHaveCount(0);
  await page.locator('.core-ribbon-tabs [data-tab="tab.help"]').click();
  await page.locator('.core-ribbon [data-cmd="baro.help.keys"]').first().click();
  await expect(page.getByTestId('keys')).toBeVisible();
});
