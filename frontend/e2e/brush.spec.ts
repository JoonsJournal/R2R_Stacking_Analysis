// Period brush on ② roll matrix against the fixture (scripts/e2e_fixture.py):
// R1 10/23 08:00–09:00 (6 bars + 1 NG), R2 10/23 11:00–12:00 (6), R3 10/24 08:00–09:00 (6).
import { expect, type Locator, type Page, test } from '@playwright/test';

const PAD = 10;

async function axis(page: Page) {
  const svg = page.getByTestId('period-brush');
  await page.waitForTimeout(300); // let the measured width settle
  const box = (await svg.boundingBox())!;
  const t0 = (await svg.getAttribute('data-t0'))!; // 'YYYY-MM-DDTHH:mm' local
  const bin = Number(await svg.getAttribute('data-bin-minutes'));
  const n = Number(await svg.getAttribute('data-bins'));
  const w = Number(await svg.getAttribute('data-width')); // axis pixels (the app maps the rendered box onto them)
  const start = new Date(`${t0}:00`).getTime(); // parsed as local wall clock, like the app
  const x = (iso: string) => {
    const f = (new Date(iso).getTime() - start) / (n * bin * 60000);
    return box.x + ((PAD + f * (w - 2 * PAD)) / w) * box.width;
  };
  return { svg, box, x, y: box.y + 20 };
}

async function drag(page: Page, x0: number, x1: number, y: number) {
  await page.mouse.move(x0, y);
  await page.mouse.down();
  await page.mouse.move((x0 + x1) / 2, y, { steps: 4 });
  await page.mouse.move(x1, y, { steps: 4 });
  await page.mouse.up();
}

const count = (page: Page) => page.getByTestId('period-count');
const inputs = (page: Page): [Locator, Locator] => [page.getByLabel('시작', { exact: true }), page.getByLabel('끝', { exact: true })];

test.beforeEach(async ({ page }) => {
  await page.goto('/roll/E2E');
  await expect(count(page)).toHaveText('롤 3/3 · bar 18');
});

test('full range: inputs show the data period in local wall-clock time (no zone shift)', async ({ page }) => {
  const [a, b] = inputs(page);
  await expect(a).toHaveValue('2026-10-23T08:00');
  await expect(b).toHaveValue(/^2026-10-24T(09|10):\d\d$/);
  await expect(page.getByTestId('brush-range')).toHaveCount(0);
});

test('drag one day → only that day’s rolls; API gets naive local bounds', async ({ page }) => {
  const reqs: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/matrix?')) reqs.push(decodeURIComponent(r.url())); });
  const { x, y } = await axis(page);
  await drag(page, x('2026-10-23T08:00'), x('2026-10-24T00:00'), y);
  await expect(count(page)).toHaveText('롤 2/3 · bar 12');
  const [a, b] = inputs(page);
  await expect(a).toHaveValue('2026-10-23T08:00');
  await expect(b).toHaveValue('2026-10-23T23:59');
  expect(reqs.some((u) => u.includes('from=2026-10-23T08:00:00') && u.includes('to=2026-10-23T23:59:59'))).toBe(true);
});

test('move and resize update the inputs; click clears', async ({ page }) => {
  const { x, y } = await axis(page);
  await drag(page, x('2026-10-23T10:00'), x('2026-10-23T14:00'), y);
  await expect(count(page)).toHaveText('롤 1/3 · bar 6');
  const [a, b] = inputs(page);
  await expect(a).toHaveValue('2026-10-23T10:00');
  await expect(b).toHaveValue('2026-10-23T13:59');
  // move the range 2 bins left (grab the middle)
  await drag(page, x('2026-10-23T12:00'), x('2026-10-23T10:00'), y);
  await expect(a).toHaveValue('2026-10-23T08:00');
  await expect(b).toHaveValue('2026-10-23T11:59');
  await expect(count(page)).toHaveText('롤 2/3 · bar 11'); // R1 6 + R2 11:00–11:48 (5)
  // right handle back to 10:00 → R1 only
  await drag(page, x('2026-10-23T12:00'), x('2026-10-23T10:00'), y);
  await expect(b).toHaveValue('2026-10-23T09:59');
  await expect(count(page)).toHaveText('롤 1/3 · bar 6');
  // minimum width one bin: drag the left handle past the right one
  await drag(page, x('2026-10-23T08:00'), x('2026-10-23T12:00'), y);
  await expect(a).toHaveValue('2026-10-23T09:00');
  await expect(b).toHaveValue('2026-10-23T09:59');
  await expect(count(page)).toHaveText('롤 1/3 · bar 1'); // Bar6 at 09:00:00 (bound inclusive)
  // a click without dragging clears the filter
  await page.mouse.click(x('2026-10-23T20:00'), y);
  await expect(count(page)).toHaveText('롤 3/3 · bar 18');
  await expect(page.getByTestId('brush-range')).toHaveCount(0);
});

test('typed bounds move the brush; a bar starting exactly at the bound is included', async ({ page }) => {
  const [a] = inputs(page);
  await a.fill('2026-10-23T11:00'); // R2 Bar1 starts at 11:00:00
  await expect(page.getByTestId('brush-range')).toHaveAttribute('data-from', '2026-10-23T11:00');
  await expect(count(page)).toHaveText('롤 2/3 · bar 12');
  const [, b] = inputs(page);
  await b.fill('2026-10-23T12:00'); // inclusive minute: R2 Bar6 at 12:00:00 is in
  await expect(page.getByTestId('brush-range')).toHaveAttribute('data-to', '2026-10-23T12:00');
  await expect(count(page)).toHaveText('롤 1/3 · bar 6');
  await b.fill('2026-10-23T11:59');
  await expect(count(page)).toHaveText('롤 1/3 · bar 5');
});
