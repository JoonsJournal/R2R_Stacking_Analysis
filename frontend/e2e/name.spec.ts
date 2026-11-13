// PLAN N1: the display name BARo Anda (app/display.json app_name) in the header and the browser tab.
import { expect, test } from '@playwright/test';

test('the header and the browser tab say BARo Anda', async ({ page }) => {
  await page.goto('/equipment');
  await expect(page.getByTestId('app-name')).toHaveText('BARo Anda');
  await expect(page.getByTestId('app-name')).toHaveAttribute('title', '쌓는 즉시, 바로 안다.');
  await expect(page).toHaveTitle('BARo Anda');
});
