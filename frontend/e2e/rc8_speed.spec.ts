// RC8 묶음 D (현장 C2: moving a zoomed FP run took 4 ~ 5 s): once the view's values are in, the screens on each side are
// fetched ahead — a small move asks the server nothing and the drawn values cover the view at once. Fixture.
import { expect, test } from '@playwright/test';
import { ZOOM_KEY } from './util';

test('a zoomed FP run moved by Shift + drag: the values cover the new view without a new request (현장 C2)', async ({ page }) => {
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  const fr = page.getByTestId('fprun');
  const c = page.getByTestId('fprun-chart').first().locator('canvas').first();
  await expect(c).toBeVisible();
  await c.scrollIntoViewIfNeeded();
  const b = (await c.boundingBox())!;
  const y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width * 0.3, y);
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(250);
    await page.keyboard.down(ZOOM_KEY); await page.mouse.wheel(0, -160); await page.keyboard.up(ZOOM_KEY);
  }
  await expect(fr).not.toHaveAttribute('data-view', '');
  const covered = async () => {
    const [wa, wb] = (await fr.getAttribute('data-window'))!.split('-').map(Number);
    const [va, vb] = ((await fr.getAttribute('data-view')) || '1-0').split('-').map(Number);
    return wa <= va && wb >= vb && wb - wa < 3.6 * (vb - va); // (the zoom's own values, not the whole run thinned)
  };
  await expect.poll(covered, { timeout: 15_000 }).toBe(true);
  await page.waitForTimeout(1500); // (the screens on each side come in)
  const asked: string[] = [];
  page.on('request', (r) => { if (/\/fp-run\?.*x0=/.test(r.url())) asked.push(r.url()); });
  await page.keyboard.down('Shift');
  await page.mouse.move(b.x + b.width * 0.5, y); await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.42, y, { steps: 4 }); await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect.poll(covered, { timeout: 500 }).toBe(true);
  const [va, vb] = (await fr.getAttribute('data-view'))!.split('-');
  await page.waitForTimeout(500);
  expect(asked.filter((u) => u.includes(`x0=${va}&x1=${vb}`))).toEqual([]); // (the view itself was never asked: the values were there)
});
