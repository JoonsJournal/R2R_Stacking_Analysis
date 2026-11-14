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
  // fix 9 · 10 · 11: the chips in camera number order, on = pressed (filled); the summary rows named beside the chart
  const names = await page.getByTestId('fprun-chip').allTextContents();
  const nums = names.map((t) => Number(/\d+/.exec(t)?.[0] ?? 0));
  expect(nums).toEqual([...nums].sort((a, b) => a - b));
  await expect(page.getByTestId('fprun-chip').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('fprun-chart').first().getByTestId('fprun-rowname')).toHaveText(['기울기', 'Datum', '흔들림']);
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
  // the point's camera comes along (&fp=): its FP chart window is open in ④
  await expect(page).toHaveURL(/[?&]fp=FP\d+/);
  const cam = new URL(page.url()).searchParams.get('fp');
  await expect(page.getByTestId('fp-window')).toHaveCount(1);
  await expect(page.getByTestId('fp-window')).toHaveAttribute('data-cam', cam!);
});

test('끝 50층, the drag tools (이동 · middle button), value zoom on a label, the height handle, 2열', async ({ page }) => {
  await page.setViewportSize({ width: 1700, height: 1000 });
  await open(page);
  await page.getByTestId('fprun-stitch').filter({ hasText: '끝 50층' }).click();
  await expect(page.getByTestId('fprun-chip-stitch')).toContainText('끝 50층');
  await page.getByTestId('fprun-chip-stitch').getByRole('button').click();
  // zoom, then pan with the 이동 tool: the window moves, its width stays
  const fr = page.getByTestId('fprun');
  await drag(page, 0.3, 0.5, true);
  await expect(fr).not.toHaveAttribute('data-zoom', '');
  const z = async () => (await fr.getAttribute('data-zoom'))!.split('-').map(Number);
  const w0 = await z();
  await page.getByTestId('fprun-tool-pan').click();
  await drag(page, 0.6, 0.4);
  await expect.poll(async () => (await z())[0]).toBeGreaterThan(w0[0]);
  const w1 = await z();
  expect(w1[1] - w1[0]).toBe(w0[1] - w0[0]);
  await page.getByTestId('fprun-tool-select').click();
  // the middle button pans too
  const c = page.getByTestId('fprun-chart').first().locator('canvas');
  const b = (await c.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.4, b.y + 30);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(b.x + b.width * 0.6, b.y + 30, { steps: 4 });
  await page.mouse.up({ button: 'middle' });
  await expect.poll(async () => (await z())[0]).toBeLessThan(w1[0]);
  // the wheel over a label zooms that chart's values; a double click puts it back
  const label = page.getByTestId('fprun-label').first();
  await label.hover();
  await page.mouse.wheel(0, -200);
  await expect(label).not.toHaveAttribute('data-yz', '1.00');
  await label.dblclick();
  await expect(label).toHaveAttribute('data-yz', '1.00');
  // the handle sets the height
  const h0 = (await c.boundingBox())!.height;
  await page.getByTestId('fprun-resize').scrollIntoViewIfNeeded();
  const hd = (await page.getByTestId('fprun-resize').boundingBox())!;
  await page.mouse.move(hd.x + hd.width / 2, hd.y + 3);
  await page.mouse.down();
  await page.mouse.move(hd.x + hd.width / 2, hd.y + 63, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await c.boundingBox())!.height).toBeGreaterThan(h0 + 40);
  // 2열: X left, Y right
  await page.getByTestId('fprun-two').check();
  await expect(page.getByTestId('fprun-two-grid')).toBeVisible();
  const xs = await page.getByTestId('fprun-chart').evaluateAll((els) => els.slice(0, 2).map((e) => e.getAttribute('data-key')));
  expect(xs[0]!.endsWith('x') && xs[1]!.endsWith('y')).toBe(true);
});

test('a point picked on the run chart is outlined in the layer heatmap', async ({ page }) => {
  await open(page);
  const c = page.getByTestId('fprun-chart').first().locator('canvas');
  await c.click({ position: { x: 40, y: 40 } });
  await expect(page).toHaveURL(/sel=/);
  await page.getByTestId('tab-layers').click();
  await expect(page.getByTestId('layer-heatmaps').locator('canvas').first()).not.toHaveAttribute('data-sel-col', '-1');
});

test('R14 · rc4: the grade band, the time axis, the layer component rows and each camera\'s own segments', async ({ page }) => {
  const problems = watch(page);
  await open(page);
  const root = page.getByTestId('fprun');
  await expect(page.getByTestId('fprun-grade-band')).toBeVisible(); // on by default (file bars: no grade → an empty band)
  await page.getByTestId('fprun-band').uncheck();
  await expect(page.getByTestId('fprun-grade-band')).toHaveCount(0);
  await page.getByTestId('fprun-band').check();
  // the real time axis: the bars at their times (the stops become gaps); back to joined
  await page.getByTestId('fprun-x-time').click();
  await expect(root).toHaveAttribute('data-xmode', 'time');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  await page.getByTestId('fprun-x-join').click();
  await expect(root).toHaveAttribute('data-xmode', 'join');
  // the layer components on the same axis
  await page.getByTestId('fprun-comps').check();
  await expect(page.getByTestId('fprun-comp')).toHaveCount(4);
  await expect(page.getByTestId('fprun-comp').first().getByTestId('fprun-label')).toContainText('이동 MD (Translation MD)');
  await page.getByTestId('fprun-comps').uncheck();
  await expect(page.getByTestId('fprun-comp')).toHaveCount(0);
  // the grade limits: asked for (file bars have no design margin: none drawn)
  const asked = page.waitForRequest((r) => r.url().includes('/fp-run?') && r.url().includes('limits=1'));
  await page.getByTestId('fprun-lim').check();
  await asked;
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-limits', '0');
  await page.getByTestId('fprun-lim').uncheck();
  // each camera's own segments and events: counted on its charts
  await page.getByTestId('fprun-camsegs').check();
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-camsegs', /^\d+$/);
  await page.getByTestId('fprun-camsegs').uncheck();
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-camsegs', '');
  expect(problems).toEqual([]);
});
