// RC6 MULTIWINDOW 2.2 · 9.2 #2 · #3 (2-4): the pointer across units — the separate ③ FP run window points at the bar ④
// shows → ④ highlights that layer (its bar unchanged); at another bar → a chip only; ④'s own hover → the separate window
// marks that bar · layer. Fixture: scripts/e2e_fixture.py (/roll/E2E).
import { expect, test } from '@playwright/test';

test('9.2 #2 · #3: ③ separate window ↔ ④ — the layer highlighted, another bar a chip, ④ never changes its bar by a pointer', async ({ page, context }) => {
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  const [det] = await Promise.all([context.waitForEvent('page'), page.getByTestId('fprun-place-detach').click()]);
  await det.waitForLoadState();
  const c = det.getByTestId('fprun-chart').first().locator('canvas').first();
  await expect(c).toBeVisible();
  const b = (await c.boundingBox())!;
  await det.mouse.move(b.x + b.width * 0.3, b.y + b.height / 2);
  const uid = (await det.getByTestId('pointer-probe').getAttribute('data-uid'))!;
  expect(uid).toContain('|');
  await page.goto(`/bar/u/${encodeURIComponent(uid)}`);
  await expect(page.getByTestId('bar-hover-layer')).toBeAttached();
  const url = page.url();
  // on ④'s bar: its layer
  await det.mouse.move(b.x + b.width * 0.3 + 3, b.y + b.height / 2);
  const layer = await det.getByTestId('pointer-probe').getAttribute('data-layer');
  await expect(page.getByTestId('bar-hover-layer')).toHaveAttribute('data-layer', layer!);
  // another bar: a chip, the bar stays
  await det.mouse.move(b.x + b.width * 0.85, b.y + b.height / 2);
  await expect(page.getByTestId('bar-pointer-chip')).toContainText('가리키는 곳');
  await expect(page.getByTestId('bar-hover-layer')).toHaveAttribute('data-layer', '');
  expect(page.url()).toBe(url);
});
