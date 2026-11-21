// RC8 U-35 (REVIEW_NOTE_1121_1250): ① [1 · 2 · 3 % 견주기] — one server job makes the tuning summary's rows at each
// min_effect_pct and shows one table to copy by hand; the settings stay as they are (the summary's row 4 is the same after).
// The real server on the fixture (the job's polling is what failed first: a StrictMode remount left the screen not watching).
import { expect, test } from '@playwright/test';

test('① [1 · 2 · 3 % 견주기]: one table of three values, the current marked, the settings unchanged (U-35)', async ({ page }) => {
  await page.goto('/data');
  await page.getByTestId('rolltrend-summary').locator('summary').click();
  const start = page.getByTestId('rolltrend-compare-start');
  await expect(start).toBeVisible({ timeout: 60_000 });  // (after the rows of the current value, if any were missing)
  const before = await page.getByTestId('rts-4').innerText();
  await start.click();
  const tab = page.getByTestId('rolltrend-compare-table');
  await expect(tab).toBeVisible({ timeout: 90_000 });
  await expect(tab.locator('thead th')).toHaveText(['min_effect_pct', '1 %', '2 % (지금)', '3 %']);
  await expect(tab).toContainText('이상 bar 하나라도');
  await expect(tab).toContainText('되돌아감 계산 못 함');
  await expect(page.getByTestId('rts-4')).toHaveText(before);
  await expect(start).toBeVisible();  // (asked again: fresh, never the old answer kept)
});
