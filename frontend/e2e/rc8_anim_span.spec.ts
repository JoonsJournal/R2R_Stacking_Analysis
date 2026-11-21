// RC8 5장 (현장 2-5 · B10 · U-7): a span drawn on the run chart goes to the animation, and the animation moving inside it
// keeps it (it said span: null at every place and let the span go everywhere — ③'s Esc then had nothing to let go); Esc
// on the run chart lets it go in the animation too.
import { expect, test } from '@playwright/test';

test('the span stays while the animation moves in it; Esc on the run chart lets it go there too (B10)', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-anim')).toBeVisible({ timeout: 60_000 });
  const c = page.locator('[data-testid="fprun-marks"]').first();
  const [aw] = await Promise.all([context.waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  await expect(aw.getByTestId('anim-canvas')).toBeVisible({ timeout: 60_000 });
  await expect(aw.getByTestId('anim')).toHaveAttribute('data-state', 'stopped', { timeout: 30_000 });
  await page.bringToFront();
  await c.scrollIntoViewIfNeeded();
  const b = (await c.boundingBox())!, y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width * 0.2, y); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.5, y, { steps: 6 }); await page.mouse.up();
  await expect(page.getByTestId('fprun-chip-sel')).toBeVisible();
  await expect(aw.getByTestId('anim-span')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(2500); // (the animation goes to the span's start and says where it is)
  await expect(page.getByTestId('fprun-chip-sel')).toBeVisible(); // (still — the animation did not let it go)
  await page.mouse.move(b.x + b.width * 0.35, y);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('fprun-chip-sel')).toHaveCount(0);
  await expect(aw.getByTestId('anim-span')).toHaveCount(0, { timeout: 10_000 });
});
