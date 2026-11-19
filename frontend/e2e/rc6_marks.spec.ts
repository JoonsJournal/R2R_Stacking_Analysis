// RC6 8 · 8.1 · 10.1 조작 14 · 15: ③ 층별 값 [점 | 선 | 점 + 선 | 숨김] — points from 3 px a layer, else a min … max band, the
// moving average always; 숨김 leaves the moving average; the choice stays over a zoom. Fixture: scripts/e2e_fixture.py.
import { expect, test } from '@playwright/test';

const ZOOM_KEY = process.platform === 'darwin' ? 'Meta' : 'Control';

test('조작 14 · 15 · RC7 5-1: the four marks, narrow layers still show the choice (thinned points · a line), the choice kept over a zoom', async ({ page }) => {
  await page.goto('/roll/E2E');
  const row = page.getByTestId('fprun-chart').first();
  const cv = row.locator('canvas').first();
  await expect(cv).toBeVisible();
  await cv.scrollIntoViewIfNeeded();
  const b = (await cv.boundingBox())!;
  // whole roll: narrow layers → [점] thinned points (RC7 5-1: no band — 점 and 선 looked the same), [선] a line, [점 + 선] both
  await expect(row).toHaveAttribute('data-drawn-kind', 'thin');
  await page.getByTestId('fprun-show').locator('summary').click();
  for (const [m, kind] of [['line', 'line'], ['both', 'thinline'], ['dot', 'thin']] as const) {
    await page.getByTestId(`fp-mark-${m}`).click();
    await expect(row).toHaveAttribute('data-drawn-kind', kind);
  }
  await page.getByTestId('fprun-show').locator('summary').click();
  // zoomed in to a few layers: points (the first choice)
  await page.mouse.move(b.x + b.width * 0.3, b.y + b.height / 2);
  for (let i = 0; i < 12 && Number(await row.getAttribute('data-px-layer')) < 4; i++) {
    await page.keyboard.down(ZOOM_KEY); await page.mouse.wheel(0, -300); await page.keyboard.up(ZOOM_KEY);
    await page.waitForTimeout(150);
  }
  expect(Number(await row.getAttribute('data-px-layer'))).toBeGreaterThanOrEqual(3.5);
  await expect(row).toHaveAttribute('data-drawn-kind', 'points');
  await page.getByTestId('fprun-show').locator('summary').click();
  for (const [m, kind] of [['line', 'line'], ['both', 'both'], ['hide', 'hide'], ['dot', 'points']] as const) {
    await page.getByTestId(`fp-mark-${m}`).click();
    await expect(row).toHaveAttribute('data-drawn-kind', kind);
    await expect(page.getByTestId('mark-choice').first()).toHaveAttribute('data-mark', m);
  }
  // the choice stays over a zoom out: 숨김 stays 숨김 at any width
  await page.getByTestId('fp-mark-hide').click();
  await page.getByTestId('fprun-show').locator('summary').click();
  await page.getByTestId('fprun-full').click();
  await expect(row).toHaveAttribute('data-drawn-kind', 'hide');
  await page.reload();
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-drawn-kind', 'hide'); // (kept in this browser)
});
