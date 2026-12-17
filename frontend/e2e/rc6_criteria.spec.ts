// RC6 INTERACTION 10.1 (검토 R1-1): the criteria the Chrome checks saw but no test held — 조작 9 (a zoom of 20 steps: the
// moving average and the layer values on every step), 15 · 16 · 17 (how the line joins the layers), 18 (points ↔ line keep
// the axis and the value under the mouse), V8 (the Datum line never widens the axis), V14 (a separate window fits its own
// span), V15 ("값 맞춤 (이 구간)" fits the chosen span). Read from the row's marks (4.9; the draw writes data-line-* ·
// data-ma-pts), the expected axis from the API's unthinned values. Fixture: scripts/e2e_fixture.py (/roll/E2E).
import { expect, type Locator, type Page, test } from '@playwright/test';
// (r9d: the read of the page's resource list — the browser keeps 250 entries by default; past that later asks are not listed)
test.beforeEach(async ({ page }) => { await page.addInitScript(() => performance.setResourceTimingBufferSize(100000)); });

const ZOOM_KEY = process.platform === 'darwin' ? 'Meta' : 'Control';
interface Run { series: { v: (number | null)[] }[]; layer_of: { odd: boolean[] } }

async function open(page: Page) {
  await page.goto('/roll/E2E');
  const row = page.getByTestId('fprun-chart').first();
  const c = row.locator('canvas').first();
  await expect(c).toBeVisible();
  await c.scrollIntoViewIfNeeded();
  return { row, c, b: (await c.boundingBox())! };
}
const num = async (row: Locator, k: string) => Number(await row.getAttribute(k));
const trio = async (row: Locator, k: string) => ((await row.getAttribute(k)) ?? '0,0,0').split(',').map(Number);

/** 4.1 for the layer values of columns s … e (one parity or all), from the API without thinning */
async function expected(page: Page, s: number, e: number, parity = 'all') {
  const u = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('/fp-run?') && !n.includes('x0=')).at(-1)!);
  const sp = new URLSearchParams(new URL(u).searchParams);
  sp.set('max_points', '1000000000'); sp.delete('x0'); sp.delete('x1');
  const d = await (await page.request.get(`/api/equipments/E2E/fp-run?${sp}`)).json() as Run;
  let mn = Infinity, mx = -Infinity;
  for (let k = s; k <= e; k++) {
    const v = d.series[0].v[k];
    if (v == null || (parity !== 'all' && (parity === 'odd') !== d.layer_of.odd[k])) continue;
    mn = Math.min(mn, v); mx = Math.max(mx, v);
  }
  const c = (mn + mx) / 2, w = Math.max(mx - mn, 2) / 0.8;
  return [c - w / 2, c + w / 2];
}

test('조작 9: zooming whole → one bar → a few layers in steps, the moving average and the layer values are drawn on every step', async ({ page }) => {
  const { row, b } = await open(page);
  await page.mouse.move(b.x + b.width * 0.3, b.y + b.height / 2);
  const kinds: string[] = [];
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(250);
    expect(await num(row, 'data-ma-pts'), `step ${i}: the moving average`).toBeGreaterThan(0);
    expect(await num(row, 'data-drawn'), `step ${i}: the layer values`).toBeGreaterThan(0);
    const k = (await row.getAttribute('data-drawn-kind'))!;
    expect(['points', 'thin']).toContain(k); // (RC7 5-1: narrow layers are thinned points, not a band)
    kinds.push(k);
    const [a, c] = (await page.getByTestId('fprun').getAttribute('data-window'))!.split('-').map(Number);
    if (c - a <= 30) break;
    await page.keyboard.down(ZOOM_KEY); await page.mouse.wheel(0, -160); await page.keyboard.up(ZOOM_KEY);
  }
  expect(kinds[0]).toBe('thin');
  expect(kinds.at(-1)).toBe('points');
});

test('조작 15 · 16 · 17: 선 — 전체 = an odd line and an even line, "모든 층을 차례로 잇기" = one line; 홀수층 / 짝수층 = that parity only; never across a bar', async ({ page }) => {
  const { row } = await open(page);
  await page.getByTestId('fprun-show').locator('summary').click();
  await page.getByTestId('fp-mark-line').click();
  await page.getByTestId('fprun-show').locator('summary').click();
  const bars = async () => num(row, 'data-line-bars');
  // 전체: two lines, each its own parity; each bar its own run (17)
  let [ro, re, ra] = await trio(row, 'data-line-runs');
  expect(ra).toBe(0);
  expect(ro).toBeGreaterThanOrEqual(await bars());
  expect(re).toBeGreaterThanOrEqual(await bars());
  await expect(row).toHaveAttribute('data-line-mixed', '0');
  // every layer in order: one line
  await page.getByTestId('fprun-show').locator('summary').click();
  await page.getByTestId('fp-join-all').check();
  await page.getByTestId('fprun-show').locator('summary').click();
  await expect.poll(async () => (await trio(row, 'data-line-runs'))[2]).toBeGreaterThan(0);
  [ro, re, ra] = await trio(row, 'data-line-runs');
  expect([ro, re]).toEqual([0, 0]);
  expect(ra).toBeGreaterThanOrEqual(await bars());
  // 홀수층 / 짝수층: that parity only (16), even with "차례로 잇기" on
  for (const [name, side] of [['홀수층', 0], ['짝수층', 1]] as const) {
    await page.getByTestId('fprun').getByRole('button', { name, exact: true }).first().click();
    await expect.poll(async () => (await trio(row, 'data-line-pts'))[side]).toBeGreaterThan(0);
    const pts = await trio(row, 'data-line-pts');
    expect(pts[1 - side], `${name}: the other parity`).toBe(0);
    expect(pts[2], `${name}: no line over every layer`).toBe(0);
    await expect(row).toHaveAttribute('data-line-mixed', '0');
  }
  await page.getByTestId('fprun').getByRole('button', { name: '전체', exact: true }).first().click();
  await page.getByTestId('fprun-show').locator('summary').click();
  await page.getByTestId('fp-join-all').uncheck();
  await page.getByTestId('fp-mark-dot').click();
});

test('조작 18: 점 ↔ 선 keep the value axis and the value under the mouse', async ({ page }) => {
  const { row, b } = await open(page);
  const look = async () => {
    await page.mouse.move(b.x + b.width * 0.42, b.y + b.height / 2);
    await expect(page.getByTestId('fprun-values')).toBeVisible();
    return [await row.getAttribute('data-value-min'), await row.getAttribute('data-value-max'), await page.getByTestId('fprun-values').textContent()];
  };
  const dot = await look();
  await page.getByTestId('fprun-show').locator('summary').click();
  await page.getByTestId('fp-mark-line').click();
  await page.getByTestId('fprun-show').locator('summary').click();
  await expect(row).toHaveAttribute('data-drawn-kind', /line|band/);
  expect(await look()).toEqual(dot);
  await page.getByTestId('fprun-show').locator('summary').click();
  await page.getByTestId('fp-mark-dot').click();
});

test('V8: the Datum line on or off, the value axis stays (it never widens towards the Datum line)', async ({ page }) => {
  const { row } = await open(page);
  await page.getByTestId('fprun-show').locator('summary').click();
  const on = page.getByTestId('fprun-datum-on');
  await on.uncheck();
  const off = [await row.getAttribute('data-value-min'), await row.getAttribute('data-value-max')];
  await on.check();
  await page.waitForTimeout(300);
  expect([await row.getAttribute('data-value-min'), await row.getAttribute('data-value-max')]).toEqual(off);
  const [s, e] = [await num(row, 'data-main-start'), await num(row, 'data-main-end')];
  const [a, z] = await expected(page, s, e);
  expect(Number(off[0])).toBeCloseTo(a, 2);
  expect(Number(off[1])).toBeCloseTo(z, 2);
});

test('V14: the separate window fits its own shown span; V15: "값 맞춤 (이 구간)" fits the chosen span', async ({ page }) => {
  await open(page);
  const [det] = await Promise.all([page.context().waitForEvent('page'), page.getByTestId('fprun-place-detach').click()]);
  await det.waitForLoadState();
  const row = det.getByTestId('fprun-chart').first();
  const c = row.locator('canvas').first();
  await expect(c).toBeVisible();
  await c.scrollIntoViewIfNeeded();
  const b = (await c.boundingBox())!;
  // zoom the separate window only (📌 keeps it), then its axis = its own span's values
  await det.getByTestId('link-pin').click();
  await det.mouse.move(b.x + b.width * 0.4, b.y + b.height / 2);
  await det.keyboard.down(ZOOM_KEY); await det.mouse.wheel(0, -480); await det.keyboard.up(ZOOM_KEY);
  await det.waitForTimeout(800);
  let [s, e] = [await num(row, 'data-main-start'), await num(row, 'data-main-end')];
  let [a, z] = await expected(det, s, e);
  expect(await num(row, 'data-value-min'), 'V14 low').toBeCloseTo(a, 2);
  expect(await num(row, 'data-value-max'), 'V14 high').toBeCloseTo(z, 2);
  // V15: a span, then "값 맞춤 (이 구간)"
  await det.mouse.move(b.x + b.width * 0.2, b.y + 40); await det.mouse.down(); await det.mouse.move(b.x + b.width * 0.3, b.y + 42, { steps: 4 }); await det.mouse.up();
  const sel = (await det.getByTestId('fprun').getAttribute('data-sel'))!;
  [s, e] = sel.split('-').map(Number);
  await det.getByTestId('fprun-sel-fit').click();
  await expect(row).toHaveAttribute('data-fit-mode', 'manual');
  [a, z] = await expected(det, s, e - 1);
  expect(await num(row, 'data-value-min'), 'V15 low').toBeCloseTo(a, 2);
  expect(await num(row, 'data-value-max'), 'V15 high').toBeCloseTo(z, 2);
});
