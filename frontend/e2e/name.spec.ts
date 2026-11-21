// PLAN N1 · RC7 0-5: the display name Sherlock BARo ANDA (app/display.json app_name) in the header and the browser tab.
import { expect, test } from '@playwright/test';

test('the header and the browser tab say Sherlock BARo ANDA', async ({ page }) => {
  await page.goto('/equipment');
  await expect(page.getByTestId('app-name')).toHaveText('Sherlock BARo ANDA');
  await expect(page.getByTestId('app-name')).toHaveAttribute('title', '쌓는 즉시, 바로 안다.');
  await expect(page).toHaveTitle('Sherlock BARo ANDA');
});

test('O9 바뀐 것: once per version on its own, again from the header', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));  // as a person's browser
  await page.goto('/data');
  const box = page.getByTestId('changelog');
  await expect(box).toBeVisible();
  await expect(box).toContainText(/v0\.6\.0-rc\d+/); // the latest version's section (it was pinned to rc4 — the rc5 CHANGELOG broke it)
  await page.getByTestId('changelog-close').click();
  await expect(box).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('changelog-open')).toBeVisible();
  await expect(box).toHaveCount(0);  // seen: not again
  await page.getByTestId('changelog-open').click();
  await expect(box).toBeVisible();
});
