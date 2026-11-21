// RC8 B36 · C8: the FP run chart in the floating window (떠 있는 창) takes the same keys as on the page — Esc lets go of
// the point (it used to close the window, so ⌘+wheel and Home went nowhere), the zoom key + wheel zooms, Home = whole run.
import { expect, test } from '@playwright/test';
import { ZOOM_KEY } from './util';

test('floating window: click = the point, Esc lets it go (the window stays), zoom key + wheel zooms, Home = whole run (B36)', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('fprun-place-float').click();
  const win = page.locator('.chart-window');
  await expect(win).toHaveCount(1);
  const fr = win.getByTestId('fprun');
  const c = win.getByTestId('fprun-chart').first();
  await expect(c).toBeVisible({ timeout: 30_000 });
  const b = (await c.boundingBox())!;
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.click(x, y);
  await expect(win.getByTestId('fprun-point')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(win).toHaveCount(1);
  await expect(win.getByTestId('fprun-point')).toHaveCount(0);
  const whole = await fr.getAttribute('data-window');
  await page.mouse.move(x, y);
  await page.keyboard.down(ZOOM_KEY); await page.mouse.wheel(0, -300); await page.keyboard.up(ZOOM_KEY);
  await expect(fr).not.toHaveAttribute('data-zoom', '');
  await page.keyboard.press('Home');
  await expect(fr).toHaveAttribute('data-zoom', '');
  await expect(fr).toHaveAttribute('data-window', whole!);
});
