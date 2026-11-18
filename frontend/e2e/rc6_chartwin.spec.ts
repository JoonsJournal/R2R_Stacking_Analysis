// RC6 MULTIWINDOW 1 · 9.2 #1 (2-3): ③ 층 히트맵 · 품질 사슬 · Datum 추세 open docked, floating and in a separate window; the
// separate window never goes to another screen itself (a double click → the main window ④) and gives its chart back.
// Fixture: scripts/e2e_fixture.py (/roll/E2E).
import { expect, test } from '@playwright/test';

const CHART = { layers: '[data-testid=lh-panel] canvas', chain: '[data-testid=chain-svg]', datum: 'svg.datum-spark' } as const;

for (const kind of ['layers', 'chain', 'datum'] as const) {
  test(`9.2 #1 ${kind}: 붙이기 → 떠 있는 창 → 별도 창 (a double click there moves the main window) → 붙이기`, async ({ page, context }) => {
    await page.goto('/roll/E2E');
    await page.getByTestId(`tab-${kind}`).click();
    await expect(page.getByTestId('roll-lower').locator(CHART[kind]).first()).toBeVisible();
    await page.getByTestId('chart-place-float').click();
    const win = page.getByTestId(`chart-window-${kind}`);
    await expect(win.locator(CHART[kind]).first()).toBeVisible();
    await expect(page.getByTestId('chart-away')).toContainText('떠 있는 창');
    const [det] = await Promise.all([context.waitForEvent('page'), page.getByTestId(`chart-window-${kind}-detach`).click()]);
    await det.waitForLoadState();
    await expect(det).toHaveURL(new RegExp(`/roll-chart\\?kind=${kind}`));
    await expect(det.locator(CHART[kind]).first()).toBeVisible();
    await expect(win).toHaveCount(0);
    await expect(page.getByTestId('chart-away')).toContainText('별도 창');
    const url = det.url();
    const el = kind === 'chain' ? det.getByTestId('chain-bar').first().locator('rect').first() : det.locator(CHART[kind]).first();
    const b = (await el.boundingBox())!;
    await det.mouse.dblclick(b.x + (kind === 'chain' ? b.width / 2 : b.width * 0.3), b.y + Math.min(b.height / 2, 60));
    await expect(page).toHaveURL(/\/bar\//);
    expect(det.url()).toBe(url);
    await expect(det.locator(CHART[kind]).first()).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('chart-away')).toBeVisible();
    await det.getByTestId('chart-back-dock').click();
    await expect.poll(() => det.isClosed()).toBe(true);
    await expect(page.getByTestId('roll-lower').locator(CHART[kind]).first()).toBeVisible();
  });
}

test('MULTIWINDOW 9.1 #2 · 4.1 (2-2): moving the mouse redraws the marks layers only — ③ FP 연속 차트 and 층 히트맵 stay', async ({ page }) => {
  await page.goto('/roll/E2E');
  const row = page.getByTestId('fprun-chart').first();
  const base = row.locator('canvas').first(), marks = row.getByTestId('fprun-marks');
  await expect(base).toBeVisible();
  await base.scrollIntoViewIfNeeded();
  const b = (await base.boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + b.height / 2);
  await page.waitForTimeout(300);
  const n = async (l: typeof base) => Number(await l.getAttribute('data-drawn'));
  const b0 = await n(base), m0 = await n(marks);
  for (let i = 1; i <= 20; i++) await page.mouse.move(b.x + 20 + (b.width - 40) * i / 20, b.y + b.height / 2);
  await page.waitForTimeout(300);
  expect(await n(base)).toBe(b0);
  expect(await n(marks)).toBeGreaterThan(m0);
  await expect(marks).toHaveAttribute('data-pointer', /\|\d+\|\d+$/);
  await expect(page.getByTestId('fprun-values')).toBeVisible();
  // 층 히트맵
  await page.getByTestId('tab-layers').click();
  const map = page.getByTestId('lh-panel').first().locator('canvas:not([data-testid=lh-marks])').first(), lm = page.getByTestId('lh-panel').first().getByTestId('lh-marks');
  await expect(map).toBeVisible();
  await map.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const h = (await map.boundingBox())!;
  await page.mouse.move(h.x + 10, h.y + h.height / 2);
  await page.waitForTimeout(300);
  const hb0 = await n(map), hm0 = await n(lm);
  for (let i = 1; i <= 20; i++) await page.mouse.move(h.x + 10 + (h.width - 20) * i / 20, h.y + h.height / 2);
  await page.waitForTimeout(300);
  expect(await n(map)).toBe(hb0);
  expect(await n(lm)).toBeGreaterThan(hm0);
  await expect(page.getByTestId('lh-tip')).toBeVisible();
});
