// ③ 롤 FP 연속 차트 (rc4 roll 2, R1 ~ R13): the first analysis tab; the chosen rolls' bars joined in stacking order,
// one chart per camera × axis; chips and bundles, value kinds, NG, the stitch presets; RC5 2: the tools [이동 |
// 확대·축소 | 구간 선택 | Bar 보기] (the chosen span in the state line — no balloon), the zoom key + wheel, a click =
// the point, a double click = ④ at that layer. Fixture: scripts/e2e_fixture.py.
import { expect, type Page, test } from '@playwright/test';
import { watch, ZOOM_KEY } from './util';

async function open(page: Page) {
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('tab-fprun')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
}

async function show(page: Page) {  // [표시 ▾] open
  const m = page.getByTestId('fprun-show');
  if (!(await m.getAttribute('open') !== null)) await m.locator('summary').click();
}

async function drag(page: Page, from: number, to: number, shift = false) {
  const c = page.getByTestId('fprun-chart').first().locator('canvas').first();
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

test('the tools (RC6 2): [선택] drag = the state line (no balloon); [확대·축소] drag zooms with its chip; ✕ · [전체 범위] = whole run; Shift + drag pans', async ({ page }) => {
  await open(page);
  const fr = page.getByTestId('fprun');
  const whole = await fr.getAttribute('data-window');
  await expect(fr).toHaveAttribute('data-tool', 'select'); // RC6 2: [선택] first
  await drag(page, 0.1, 0.2);
  await expect(page.getByTestId('fprun-chip-sel')).toBeVisible();
  await expect(page.getByTestId('fprun-balloon')).toHaveCount(0);
  await page.getByTestId('fprun-sel-clear').click();
  await expect(page.getByTestId('fprun-chip-sel')).toHaveCount(0);
  await page.getByTestId('fprun-tool-zoom').click();
  await drag(page, 0.1, 0.3);
  await expect(page.getByTestId('fprun-chip-zoom')).toBeVisible();
  await expect(fr).not.toHaveAttribute('data-window', whole!);
  await page.getByTestId('fprun-chip-zoom').getByRole('button').click();
  await expect(fr).toHaveAttribute('data-window', whole!);
  await page.getByTestId('fprun-tool-select').click();
  await drag(page, 0.3, 0.5); // [선택]: a drag = a span
  await expect(page.getByTestId('fprun-chip-sel')).toBeVisible();
  await page.keyboard.down(ZOOM_KEY); await drag(page, 0.2, 0.4); await page.keyboard.up(ZOOM_KEY); // the zoom key + drag = zoom
  await expect(page.getByTestId('fprun-chip-zoom')).toBeVisible();
  const zw = await fr.getAttribute('data-window');
  await drag(page, 0.6, 0.3, true); // RC6 1: Shift + drag along = the main axis pans (whatever the tool)
  await expect(fr).not.toHaveAttribute('data-window', zw!);
  await page.getByTestId('fprun-full').click();
  await expect(fr).toHaveAttribute('data-window', whole!);
});

test('a selection inside one bar opens ④ with that range; a double click opens ④ at the layer', async ({ page }) => {
  await open(page);
  await page.getByTestId('fprun-tool-select').click();
  await drag(page, 0.02, 0.05);
  await expect(page.getByTestId('fprun-open')).toHaveText('Bar 보기에서 열기');
  await page.getByTestId('fprun-open').click();
  await expect(page).toHaveURL(/\/bar\/.*[?&]range=\d+-\d+/);
  await expect(page).toHaveURL(/[?&]layer=\d+/);
  await page.goBack();
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  const c = page.getByTestId('fprun-chart').first().locator('canvas').first();
  const b = (await c.boundingBox())!;
  await c.dblclick({ position: { x: b.width * 0.5, y: 40 } });
  await expect(page).toHaveURL(/\/bar\/.*[?&]layer=\d+/);
  // the point's camera comes along (&fp=): ④'s own FP charts are off at first (RC7 5-3) — no window; with them on, that
  // camera's FP chart window opens
  await expect(page).toHaveURL(/[?&]fp=FP\d+/);
  const cam = new URL(page.url()).searchParams.get('fp');
  await expect(page.getByTestId('layer-profiles')).toBeVisible();
  await expect(page.getByTestId('fp-window')).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem('r2r.ui.barFp', '1'));
  await page.reload();
  await expect(page.getByTestId('fp-window')).toHaveCount(1);
  await expect(page.getByTestId('fp-window')).toHaveAttribute('data-cam', cam!);
});

test('이어 보기 input, panning ([이동] · the middle button), the value zoom on a label and [값 맞춤], the height handle, 2열', async ({ page }) => {
  await page.setViewportSize({ width: 1700, height: 1000 });
  await open(page);
  // RC5 6.1 이어 보기 by input: a wrong range is not applied (and says why); 40~60 % applies
  await page.getByTestId('fprun-stitch-a').fill('60'); await page.getByTestId('fprun-stitch-b').fill('40');
  await expect(page.getByTestId('fprun-stitch-apply')).toBeDisabled();
  await expect(page.getByTestId('fprun-stitch-why')).toHaveText('시작이 끝보다 큽니다');
  await page.getByTestId('fprun-stitch-a').fill('40'); await page.getByTestId('fprun-stitch-b').fill('60');
  await page.getByTestId('fprun-stitch-pct').click();
  await page.getByTestId('fprun-stitch-apply').click();
  await expect(page.getByTestId('fprun-chip-stitch')).toContainText('40~60 %');
  await page.getByTestId('fprun-chip-stitch').getByRole('button').click();
  // zoom, then pan with the 이동 tool: the window moves, its width stays
  const fr = page.getByTestId('fprun');
  await page.getByTestId('fprun-tool-zoom').click();
  await drag(page, 0.3, 0.5);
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
  const c = page.getByTestId('fprun-chart').first().locator('canvas').first();
  const b = (await c.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.4, b.y + 30);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(b.x + b.width * 0.6, b.y + 30, { steps: 4 });
  await page.mouse.up({ button: 'middle' });
  await expect.poll(async () => (await z())[0]).toBeLessThan(w1[0]);
  // a plain wheel over a label leaves it; the zoom key + wheel zooms that chart's values; [값 맞춤] puts them back
  const label = page.getByTestId('fprun-label').first();
  await label.hover();
  await page.mouse.wheel(0, -200);
  await expect(label).toHaveAttribute('data-yz', '1');
  await label.hover(); // (the plain wheel may have scrolled the page: the label is under the mouse again)
  await page.keyboard.down(ZOOM_KEY); await page.mouse.wheel(0, -200); await page.keyboard.up(ZOOM_KEY);
  await expect(label).not.toHaveAttribute('data-yz', '1');
  await page.getByTestId('fprun-fit').click();
  await expect(label).toHaveAttribute('data-yz', '1');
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
  await show(page);
  await page.getByTestId('fprun-two').check();
  await expect(page.getByTestId('fprun-two-grid')).toBeVisible();
  const xs = await page.getByTestId('fprun-chart').evaluateAll((els) => els.slice(0, 2).map((e) => e.getAttribute('data-key')));
  expect(xs[0]!.endsWith('x') && xs[1]!.endsWith('y')).toBe(true);
});

test('a point picked on the run chart is outlined in the layer heatmap', async ({ page }) => {
  await open(page);
  const c = page.getByTestId('fprun-chart').first().locator('canvas').first();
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
  await show(page);
  await page.getByTestId('fprun-band').uncheck();
  await expect(page.getByTestId('fprun-grade-band')).toHaveCount(0);
  await page.getByTestId('fprun-band').check();
  await page.keyboard.press('Escape'); // ([표시 ▾] closes)
  // the real time axis: the bars at their times (the stops become gaps); back to joined
  await page.getByTestId('fprun-x-time').click();
  await expect(root).toHaveAttribute('data-xmode', 'time');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  await page.getByTestId('fprun-x-join').click();
  await expect(root).toHaveAttribute('data-xmode', 'join');
  // the layer components on the same axis
  await show(page);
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
