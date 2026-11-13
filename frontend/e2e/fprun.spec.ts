// ③ 롤 FP 연속 차트 (rc4 roll 2, R1 ~ R13): the first analysis tab; the chosen rolls' bars joined in stacking order,
// one chart per camera × axis; chips and bundles, value kinds, NG, the stitch presets; a drag = the balloon
// (open in ④ with the range, zoom); Shift-drag = zoom with its state chip; a double click on a point = ④ at that
// layer. Fixture: scripts/e2e_fixture.py.
import { expect, type Page, test } from '@playwright/test';
import { watch } from './util';

async function open(page: Page) {
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('tab-fprun')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
}

async function drag(page: Page, from: number, to: number, shift = false) {
  const c = page.getByTestId('fprun-chart').first().locator('canvas');
  await c.scrollIntoViewIfNeeded();
  const b = (await c.boundingBox())!;
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.move(b.x + b.width * from, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * ((from + to) / 2), b.y + b.height / 2, { steps: 3 });
  await page.mouse.move(b.x + b.width * to, b.y + b.height / 2, { steps: 3 });
  await page.mouse.up();
  if (shift) await page.keyboard.up('Shift');
}

test('the first tab: a chart per camera × axis, chips, bundles and value kinds', async ({ page }) => {
  const problems = watch(page);
  await open(page);
  const n = await page.getByTestId('fprun-chip').count();
  expect(n).toBeGreaterThanOrEqual(8); // 4 corner cameras × X · Y
  await expect(page.getByTestId('fprun-chart')).toHaveCount(n);
  await page.getByTestId('fprun-bundle-x').click();
  await expect(page.getByTestId('fprun-chart')).toHaveCount(n / 2);
  await page.getByTestId('fprun-bundle-none').click();
  await expect(page.getByTestId('fprun-chart')).toHaveCount(0);
  await page.getByTestId('fprun-chip').first().click();
  await expect(page.getByTestId('fprun-chart')).toHaveCount(1);
  await page.getByTestId('fprun-bundle-all').click();
  for (const v of ['raw', 'rel', 'actual']) {
    await page.getByTestId(`fprun-value-${v}`).click();
    await expect(page.getByTestId('fprun-chart')).toHaveCount(n);
  }
  await page.getByTestId('fprun-stitch').filter({ hasText: 'Datum 1~20층' }).click();
  await expect(page.getByTestId('fprun-chip-stitch')).toBeVisible();
  await page.getByTestId('fprun-chip-stitch').getByRole('button').click();
  await expect(page.getByTestId('fprun-chip-stitch')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('drag = the balloon → zoom; Shift-drag = zoom with its chip; ✕ = whole run', async ({ page }) => {
  await open(page);
  const fr = page.getByTestId('fprun');
  const whole = await fr.getAttribute('data-window');
  await drag(page, 0.1, 0.2);
  await expect(page.getByTestId('fprun-balloon')).toBeVisible();
  await expect(page.getByTestId('fprun-chip-sel')).toBeVisible();
  await page.getByTestId('fprun-zoom').click();
  await expect(page.getByTestId('fprun-chip-zoom')).toBeVisible();
  await expect(fr).not.toHaveAttribute('data-window', whole!);
  await page.getByTestId('fprun-chip-zoom').getByRole('button').click();
  await expect(fr).toHaveAttribute('data-window', whole!);
  await drag(page, 0.3, 0.5, true);
  await expect(page.getByTestId('fprun-chip-zoom')).toBeVisible();
  await expect(page.getByTestId('fprun-balloon')).toHaveCount(0);
});

test('a selection inside one bar opens ④ with that range; a double click opens ④ at the layer', async ({ page }) => {
  await open(page);
  await drag(page, 0.02, 0.05);
  await expect(page.getByTestId('fprun-open')).toHaveText('Bar 보기에서 열기');
  await page.getByTestId('fprun-open').click();
  await expect(page).toHaveURL(/\/bar\/.*[?&]range=\d+-\d+/);
  await expect(page).toHaveURL(/[?&]layer=\d+/);
  await page.goBack();
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  const c = page.getByTestId('fprun-chart').first().locator('canvas');
  const b = (await c.boundingBox())!;
  await c.dblclick({ position: { x: b.width * 0.5, y: 40 } });
  await expect(page).toHaveURL(/\/bar\/.*[?&]layer=\d+/);
});
