// RC6 1 · 2 · 10.1 조작 2 · 3: the controls of 조작 2판 on ③ FP 연속 차트 — a drag = a span; Shift + drag pans, locked to its
// direction (along = the main axis, across = that row's value axis); the zoom key + wheel = the main axis only, Shift + wheel
// = that row's values only; Esc a step at a time; ← → a layer (the zoom key: a bar); the pointer's look; the zoom-key wheel
// over the analysis screens never reaches the browser. Fixture: scripts/e2e_fixture.py.
import { expect, type Page, test } from '@playwright/test';

const ZOOM_KEY = process.platform === 'darwin' ? 'Meta' : 'Control';

async function open(page: Page) {
  await page.goto('/roll/E2E');
  const c = page.getByTestId('fprun-chart').first().locator('canvas').first();
  await expect(c).toBeVisible();
  await c.scrollIntoViewIfNeeded();
  return (await c.boundingBox())!;
}
const vals = async (page: Page, i = 0) => {
  const r = page.getByTestId('fprun-chart').nth(i);
  return [await r.getAttribute('data-value-min'), await r.getAttribute('data-value-max')];
};

test('조작 2: a drag = a span; Shift + drag along = the main axis only, across = that row\'s value axis only', async ({ page }) => {
  const b = await open(page);
  const fr = page.getByTestId('fprun');
  await expect(fr).toHaveAttribute('data-tool', 'select');
  // zoom first so there is room to pan
  await page.mouse.move(b.x + b.width * 0.4, b.y + b.height / 2);
  await page.keyboard.down(ZOOM_KEY); await page.mouse.wheel(0, -480); await page.keyboard.up(ZOOM_KEY);
  await expect(page.getByTestId('fprun-chip-zoom')).toBeVisible();
  // a plain drag: a span
  await page.mouse.move(b.x + b.width * 0.2, b.y + 40); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.35, b.y + 42, { steps: 5 }); await page.mouse.up();
  await expect(page.getByTestId('fprun-chip-sel')).toBeVisible();
  await page.getByTestId('fprun-sel-clear').click();
  // Shift + drag along: the main range moves, the value axes stay
  const z0 = await fr.getAttribute('data-zoom'), v0 = await vals(page), w0 = await vals(page, 1);
  await page.keyboard.down('Shift');
  await page.mouse.move(b.x + b.width * 0.6, b.y + 40); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.45, b.y + 44, { steps: 6 }); await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(fr).not.toHaveAttribute('data-zoom', z0!);
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-fit-mode', 'auto');
  // Shift + drag across: that row's value axis moves (수동), the main range and the other rows stay
  const z1 = await fr.getAttribute('data-zoom');
  const w1 = await vals(page, 1);
  await page.keyboard.down('Shift');
  await page.mouse.move(b.x + b.width * 0.5, b.y + 30); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.5 + 3, b.y + 90, { steps: 6 }); await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-fit-mode', 'manual');
  expect(await fr.getAttribute('data-zoom')).toBe(z1);
  expect(await vals(page, 1)).toEqual(w1);
  expect(v0.length + w0.length).toBe(4);
});

test('조작 3: the zoom key + wheel = the main axis only; Shift + wheel = the values of the row under the mouse only', async ({ page }) => {
  const b = await open(page);
  const fr = page.getByTestId('fprun');
  const v0 = await vals(page), z0 = await fr.getAttribute('data-zoom');
  await page.mouse.move(b.x + b.width * 0.5, b.y + b.height / 2);
  await page.keyboard.down(ZOOM_KEY); await page.mouse.wheel(0, -240); await page.keyboard.up(ZOOM_KEY);
  await expect(fr).not.toHaveAttribute('data-zoom', z0 ?? '');
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-fit-mode', 'auto');
  const z1 = await fr.getAttribute('data-zoom');
  await page.keyboard.down('Shift'); await page.mouse.wheel(0, -240); await page.keyboard.up('Shift');
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-fit-mode', 'manual');
  expect(await fr.getAttribute('data-zoom')).toBe(z1);
  expect(await vals(page)).not.toEqual(v0);
  // a Windows mouse gives Shift + wheel as deltaX: also the value zoom
  await page.getByTestId('fprun-fit').click();
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-fit-mode', 'auto');
  await page.mouse.move(b.x + b.width * 0.5, b.y + b.height / 2);
  await page.keyboard.down('Shift'); await page.mouse.wheel(-240, 0); await page.keyboard.up('Shift');
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-fit-mode', 'manual');
  expect(await fr.getAttribute('data-zoom')).toBe(z1);
});

test('Esc a step at a time; ← → a layer, the zoom key + ← → a bar; the pointer\'s look; no page zoom over the screen', async ({ page }) => {
  const b = await open(page);
  await page.mouse.click(b.x + b.width * 0.3, b.y + b.height / 2);
  const pt = page.getByTestId('fprun-point');
  await expect(pt).toBeVisible();
  const layer = async () => Number(/(\d+)층/.exec((await pt.textContent())!)![1]);
  const bar = async () => /Bar\d+/.exec((await pt.textContent())!)![0];
  const l0 = await layer(), b0 = await bar();
  await page.keyboard.press('ArrowRight');
  await expect.poll(layer).toBe(l0 + 1);
  await page.keyboard.down(ZOOM_KEY); await page.keyboard.press('ArrowRight'); await page.keyboard.up(ZOOM_KEY);
  await expect.poll(bar).not.toBe(b0);
  // Esc: the point first, then the tool back to [선택]
  await page.getByTestId('fprun-tool-pan').click();
  await page.mouse.move(b.x + b.width * 0.3, b.y + b.height / 2);
  await page.keyboard.press('Escape');
  await expect(pt).toHaveCount(0);
  await expect(page.getByTestId('fprun')).toHaveAttribute('data-tool', 'pan');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('fprun')).toHaveAttribute('data-tool', 'select');
  // the look: [선택] = a cross; the zoom key held = a magnifier; Shift held = a hand
  const row = page.getByTestId('fprun-chart').first();
  await expect.poll(() => row.evaluate((e) => e.style.cursor)).toBe('crosshair');
  await page.keyboard.down(ZOOM_KEY);
  await expect.poll(() => row.evaluate((e) => e.style.cursor)).toBe('zoom-in');
  await page.keyboard.up(ZOOM_KEY);
  await page.keyboard.down('Shift');
  await expect.poll(() => row.evaluate((e) => e.style.cursor)).toBe('grab');
  await page.keyboard.up('Shift');
  // a zoom-key wheel over the tool row (not a chart): prevented (no page zoom)
  const prevented = await page.getByTestId('fprun-tools').evaluate((el) => {
    const ev = new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  expect(prevented).toBe(true);
});
