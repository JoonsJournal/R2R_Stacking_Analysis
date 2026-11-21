// RC7 묶음 2 (선택 동기화, docs/RC7_MATRIX.md 2): one selection — chosen in one window, read in the others. ③ main with
// the FP run chart, its separate window, the animation (paused) and ④ in another tab; the trend tab and the heatmap.
// File fixture (E2E); each test opens its own windows.
import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { watch } from './util';

const pointOf = async (p: Page) => {
  const t = await p.getByTestId('fprun-point').innerText().catch(() => '');
  const m = /(Bar\d+)[^\d]*(\d+)층/.exec(t);
  return m ? `${m[1]}:${m[2]}` : '';
};
const animOf = async (p: Page) => {  // (the bar · layer the animation shows)
  const t = (await p.getByTestId('anim-pos').textContent()) ?? '';
  const m = /^(\S+) · (\d+)층/.exec(t);
  return m ? `${m[1]}:${m[2]}` : '';
};
async function windows(page: Page, context: BrowserContext) {
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-anim')).toBeVisible({ timeout: 30000 });
  const [aw] = await Promise.all([context.waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  await expect(aw.getByTestId('anim')).toHaveAttribute('data-state', 'stopped', { timeout: 30000 });
  // the separate window by its address (as a second monitor's window): ③ keeps its own run chart
  const w = await context.newPage();
  await w.goto(`/roll-fp${new URL(aw.url()).search}`); // (the same equipment · rolls · model · dataset as the animation's)
  await expect(w.getByTestId('fprun-detached')).toBeVisible({ timeout: 30000 });
  await expect(w.locator('[data-testid="fprun-chart"] canvas').first()).toBeVisible({ timeout: 30000 });
  return { aw, w };
}
const clickChart = async (p: Page, f: number) => {
  const c = p.locator('[data-testid="fprun-marks"]').first();
  await c.scrollIntoViewIfNeeded();
  const b = (await c.boundingBox())!;
  await p.mouse.click(b.x + b.width * f, b.y + b.height / 2);
};

test('2-6: a point in one window is the point in every window — separate window, animation (paused), back and forth', async ({ page, context }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  const { aw, w } = await windows(page, context);
  for (const [who, f] of [[page, 0.3], [w, 0.7], [page, 0.55], [w, 0.15]] as const) {
    await clickChart(who, f);
    const want = await pointOf(who);
    expect(want).not.toBe('');
    for (const other of [page, w]) await expect.poll(() => pointOf(other), { timeout: 5000 }).toBe(want);
    await expect.poll(() => animOf(aw), { timeout: 5000 }).toBe(want);
  }
  expect(problems).toEqual([]);
});

test('2-2: the animation paused — a step there is the point in ③ and in the separate window', async ({ page, context }) => {
  test.setTimeout(120_000);
  const { aw, w } = await windows(page, context);
  await clickChart(page, 0.4);
  await expect.poll(() => animOf(aw), { timeout: 5000 }).not.toBe('');
  await aw.getByTestId('anim-next').click();
  await aw.getByTestId('anim-next').click();
  const want = await animOf(aw);
  for (const other of [page, w]) await expect.poll(() => pointOf(other), { timeout: 5000 }).toBe(want);
});

test('2-3: a bar chosen on the trend tab keeps the layer when it is the same bar, and the run chart shows that bar', async ({ page, context }) => {
  test.setTimeout(120_000);
  const { w } = await windows(page, context);
  await clickChart(w, 0.5);
  const want = await pointOf(w);
  await expect.poll(() => pointOf(page), { timeout: 5000 }).toBe(want);
  await page.getByTestId('tab-trend').click();
  await expect(page.locator('[data-testid="rt-rows"] svg').first()).toBeVisible({ timeout: 60000 });
  await expect(page).toHaveURL(/sel=/);
  expect(await pointOf(w)).toBe(want); // (the trend tab did not write the selection back without its layer)
});

test('2-2: ④ — a layer picked on the layer components is the point on ③\'s run chart, the separate window and the animation', async ({ page, context }) => {
  test.setTimeout(120_000);
  const { aw, w } = await windows(page, context);
  await clickChart(page, 0.3);
  const first = await pointOf(page);
  const b4 = await context.newPage();
  await b4.goto(`/bar/u/${encodeURIComponent((await page.locator('[data-testid="fprun-head"]').first().getAttribute('data-sel-uid')) ?? '')}`);
  const tab = b4.getByTestId('prof-tab-layer');
  if (await tab.count()) await tab.click();
  const cv = b4.locator('[data-testid="layer-profiles"] canvas').first();
  await expect(cv).toBeVisible({ timeout: 30000 });
  const bb = (await cv.boundingBox())!;
  await b4.mouse.click(bb.x + bb.width / 2, bb.y + bb.height * 0.2);
  await expect.poll(async () => b4.getByTestId('bar-sel-layer').getAttribute('data-layer'), { timeout: 5000 }).not.toBe('');
  const want = `${first.split(':')[0]}:${await b4.getByTestId('bar-sel-layer').getAttribute('data-layer')}`;
  for (const other of [page, w]) await expect.poll(() => pointOf(other), { timeout: 5000 }).toBe(want);
  await expect.poll(() => animOf(aw), { timeout: 5000 }).toBe(want);
});

test('2-2: a bar chosen on the trend tab — the separate window outlines that bar; the animation goes to its start', async ({ page, context }) => {
  test.setTimeout(120_000);
  const { aw, w } = await windows(page, context);
  await page.getByTestId('tab-trend').click();
  const svg = page.locator('[data-testid="rt-rows"] svg').first();
  await expect(svg).toBeVisible({ timeout: 60000 });
  await svg.scrollIntoViewIfNeeded(); // (RC7 3-6: rows are 180 px — the first can start below the window)
  const bb = (await svg.boundingBox())!;
  await page.mouse.click(bb.x + bb.width * 0.75, bb.y + Math.min(bb.height / 2, 40));
  await expect(page).toHaveURL(/sel=/);
  const uid = decodeURIComponent(/sel=([^&]+)/.exec(page.url())![1]);
  await expect(w.locator('[data-testid="fprun-head"]').first()).toHaveAttribute('data-sel-uid', uid, { timeout: 5000 });
  await expect.poll(() => animOf(aw), { timeout: 5000 }).toMatch(new RegExp(`^${uid.split('|')[3]}:`));
});
