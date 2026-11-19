// RC5 2.6 ③ FP 연속 차트 in three places: [붙이기] (the analysis tab) · [떠 있는 창] (the shared window frame: moved by its
// title, sized at the corner) · [별도 창] (its own browser window, following ③ — rolls, parity, zoom — and giving a
// chosen bar back); [▤ ③ 에 붙이기] brings it back. Fixture: scripts/e2e_fixture.py.
import { expect, test } from '@playwright/test';
import { watch } from './util';

test('the FP run chart floating, in its own window and back', async ({ page, context }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  await page.getByTestId('fprun-place-float').click();
  const win = page.getByTestId('fprun-window');
  await expect(win).toBeVisible();
  await expect(page.getByTestId('fprun-away')).toContainText('떠 있는 창');
  await expect(win.getByTestId('fprun-chart').first()).toBeVisible();
  const t = (await page.getByTestId('fprun-window-title').boundingBox())!, w0 = (await win.boundingBox())!;
  await page.mouse.move(t.x + 60, t.y + 8); await page.mouse.down(); await page.mouse.move(t.x - 40, t.y + 48, { steps: 4 }); await page.mouse.up();
  const w1 = (await win.boundingBox())!;
  expect(Math.round(w1.y - w0.y)).toBe(40);
  const popup = context.waitForEvent('page');
  await win.getByTestId('fprun-place-detach').click();
  const d = await popup;
  await expect(d.getByTestId('fprun-detached')).toBeVisible();
  await expect(d.getByTestId('fprun-chart').first()).toBeVisible();
  await expect(win).toHaveCount(0);
  await expect(page.getByTestId('fprun-away')).toContainText('별도 창');
  // the parity chosen there is ③'s
  await d.getByTestId('fprun-parity-odd').click();
  await expect(page).toHaveURL(/parity=odd/);
  // a bar chosen there is ③'s chosen bar
  const c = d.getByTestId('fprun-chart').first().locator('canvas').first();
  const b = (await c.boundingBox())!;
  await d.mouse.click(b.x + b.width * 0.5, b.y + 30);
  await expect(page).toHaveURL(/sel=/);
  const closed = d.waitForEvent('close');
  await d.getByTestId('fprun-back-dock-w').click();
  await closed;
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  await expect(page.getByTestId('fprun-away')).toHaveCount(0);
  expect(problems).toEqual([]);
});
