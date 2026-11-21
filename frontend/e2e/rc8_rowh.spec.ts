// RC8 U-10: one row height for the line charts — the FP run chart's [높이] sets the roll trend's rows too (140 px at first).
import { expect, test } from '@playwright/test';

test('the roll trend rows take the FP run chart row height, and follow its [높이] (U-10)', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/roll/E2E?tab=trend');
  const row = page.getByTestId('rt-row-Tx');
  await expect(row).toBeVisible({ timeout: 60_000 });
  await expect(row).toHaveAttribute('height', '140');
  await page.getByTestId('tab-fprun').click();
  const m = page.getByTestId('fprun-show');
  await m.locator('summary').click();
  await m.getByRole('group', { name: '높이' }).getByRole('button', { name: '높게' }).click();
  await page.getByTestId('tab-trend').click();
  await expect(page.getByTestId('rt-row-Tx')).toHaveAttribute('height', '220');
  await page.reload();
  await expect(page.getByTestId('rt-row-Tx')).toHaveAttribute('height', '220', { timeout: 60_000 }); // (kept for this browser)
});
