// RC8 5장 (RC7 S-B1): a span drawn on the FP run chart is shown on the tab opened after it — the roll trend, the Datum trend
// and the quality chain followed only later changes of the one selection, so a tab opened afterwards had no span.
import { expect, test } from '@playwright/test';

test('a span drawn on the FP run is on the roll trend · Datum trend · quality chain opened after it (S-B1)', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E?rolls=R1,R2');
  const c = page.locator('[data-testid="fprun-marks"]').first();
  await expect(c).toBeVisible({ timeout: 60_000 });
  await c.scrollIntoViewIfNeeded();
  const b = (await c.boundingBox())!, y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width * 0.2, y); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.6, y, { steps: 6 }); await page.mouse.up();
  await expect(page.getByTestId('fprun-chip-sel')).toBeVisible();
  for (const [tab, id] of [['trend', 'rt-span'], ['datum', 'datum-span'], ['chain', 'chain-span']] as const) {
    await page.getByTestId(`tab-${tab}`).click();
    await expect(page.getByTestId(id)).toBeVisible({ timeout: 30_000 });
  }
});
