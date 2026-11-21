// RC8 B16: the layer heatmap and the quality chain put every chosen roll on the one axis, as the FP run · roll trend ·
// Datum trend do — the heatmap opens 이어 붙이기 ([롤마다] keeps a block per roll), the chain's roll box picks the roll
// of the conclusion and the other rolls are drawn beside it.
import { expect, test } from '@playwright/test';

test('two rolls: the heatmap joined first, the chain with both rolls\' bars (B16)', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/roll/E2E?rolls=R1,R2&tab=layers');
  const views = page.getByRole('group', { name: '보기 방식' });
  await expect(views.getByRole('button', { name: '이어 붙이기' })).toHaveClass(/on/, { timeout: 60_000 });
  await expect(page.getByText('롤 2개 이어 붙임')).toBeVisible();
  await views.getByRole('button', { name: '롤마다' }).click();
  await expect(page).toHaveURL(/hm_v=side/);
  await page.getByTestId('tab-chain').click();
  const bars = page.getByTestId('chain-bar');
  await expect(bars.first()).toBeVisible({ timeout: 60_000 });
  const focus = await bars.evaluateAll((els) => els.map((e) => e.getAttribute('data-focus')));
  expect(focus).toContain('true');
  expect(focus).toContain('false'); // (the other roll's bars are on the chain too)
});
