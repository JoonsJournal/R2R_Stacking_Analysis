// RC8 F · I6 · I15 (U-26: no dead end): a failure that trying again cannot change (404 not found · 409) gives places to go
// instead of [다시 시도].
import { expect, test } from '@playwright/test';

test('④ with a bar that is not in this dataset: no [다시 시도], places to go (I6 · I15)', async ({ page }) => {
  await page.goto('/bar/u/NOPE%7CP1%7C20260101T000000%7CBar1%7CS1');
  const e = page.getByTestId('load-error');
  await expect(e).toBeVisible({ timeout: 30_000 });
  await expect(e).toHaveAttribute('data-same', '1');
  await expect(e.getByRole('button', { name: '다시 시도' })).toHaveCount(0);
  await expect(page.getByTestId('load-ways')).toContainText('다시 해도 같습니다');
  await page.getByTestId('way-equipment').click();
  await expect(page).toHaveURL(/\/equipment/);
});
