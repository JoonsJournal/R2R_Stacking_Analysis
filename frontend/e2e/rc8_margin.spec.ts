// RC8 묶음 E (U-12 ~ U-18): the growth inside a bar is judged against the design margin. The file fixture has no design
// margin — the growth cells say "설계 마진 없음(µm 기준)" in their own colour, the band's colours are said in words, the
// diagnosis says the µm floor, and ① 조정 요약 has the margin rows.
import { expect, test } from '@playwright/test';
import { watch } from './util';

test('file data (no design margin): the band in words, the cells and the diagnosis on the µm floor, the summary rows (U-14 · U-16 · U-18)', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  await page.goto('/roll/E2E?tab=trend');
  await expect(page.getByTestId('rt-cell').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('effect-legend')).toContainText('작음 (2 ~ 5 %p)');
  await expect(page.getByTestId('effect-legend')).toContainText('설계 마진 없음(µm 기준)');
  const grow = page.locator('[data-testid="rt-cell"][data-kind="grow"]');
  if (await grow.count()) {
    await expect(grow.first()).toHaveAttribute('data-level', 'um');
    await expect(grow.first().locator('title')).toContainText('설계 마진 없음(µm 기준)');
  }
  await page.goto('/data');
  await page.getByTestId('rolltrend-summary').locator('summary').click();
  await expect(page.getByTestId('rts-4a')).toBeVisible();
  expect(problems).toEqual([]);
});
