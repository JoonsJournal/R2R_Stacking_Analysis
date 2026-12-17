// RC6 4.5 · 6 · 10.1 V16–V20 · 조작 7: ④'s charts (layers up, values across) fit the value axis — the horizontal one — on
// the shown layers (the layer range, the chosen parity) at 80 %, without the Datum · limit lines; FP 전체 per column;
// the layer components per cell; interaction.axis_keys = screen puts the zoom key on the values. Checked against the API's
// layer values (computed apart). Fixture: scripts/e2e_fixture.py.
import { expect, type Locator, type Page, test } from '@playwright/test';
// (r9d: the read of the page's resource list — the browser keeps 250 entries by default; past that later asks are not listed)
test.beforeEach(async ({ page }) => { await page.addInitScript(() => performance.setResourceTimingBufferSize(100000)); });

// RC7 5-3: ④'s own FP charts (FP 전체 tab · FP windows, also by ?fp=) are off at first — this file checks them, so on
// (12/1 · V19: series() reads the screen's own /fp-series request from the resource timings — the Bar screen now makes more
//  than the browser's 250 kept entries before FP 전체 asks, so the entry was dropped and the helper asked with no data set (422))
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { try { localStorage.setItem('r2r.ui.barFp', '1'); } catch { /* none */ } performance.setResourceTimingBufferSize(5000); }); });

const UID = 'E2E|P1|20261023T080000|Bar1|S1';
const BAR = `/bar/u/${UID}`;
interface Series { layers: number[]; parity: number[]; cams: { cam: string; dx: (number | null)[]; dy: (number | null)[] }[] }

async function marks(el: Locator) {
  await expect(el).toHaveAttribute('data-value-axis', 'horizontal');
  const g = async (k: string) => Number(await el.getAttribute(k));
  return { a: await g('data-value-min'), b: await g('data-value-max'), s: await g('data-main-start'), e: await g('data-main-end') };
}

function expected(d: Series, arrs: (number | null)[][], l0: number, l1: number, parity: 'all' | 'odd' | 'even') {
  let mn = Infinity, mx = -Infinity;
  arrs.forEach((v) => d.layers.forEach((L, i) => {
    const x = v[i];
    if (x == null || L < l0 || L > l1 || (parity !== 'all' && (parity === 'odd') !== (d.parity[i] === 1))) return;
    mn = Math.min(mn, x); mx = Math.max(mx, x);
  }));
  const c = (mn + mx) / 2, w = Math.max(mx - mn, 2) / 0.8;
  return [c - w / 2, c + w / 2];
}

async function series(page: Page, value: string): Promise<Series> { // the screen's own request (its dataset), another value kind
  const u = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((x) => x.includes('/fp-series?')).at(-1) ?? '');
  const q = new URL(u || 'http://x/?').searchParams;
  q.set('value', value);
  return (await page.request.get(`/api/bars/u/${encodeURIComponent(UID)}/fp-series?${q}`)).json();
}

test('V16 · V17 · V18: the FP window fits its horizontal axis on the shown layers of the parity; the layer axis stays', async ({ page }) => {
  await page.goto(`${BAR}?fp=FP1&layer=60`);
  const win = page.getByTestId('fp-window').first();
  const ch = win.locator('.fp-chart').first();
  await expect(ch).toBeVisible();
  await win.getByRole('button', { name: 'Datum 상대값', exact: true }).click();
  const d = await series(page, 'rel');
  const fp1 = d.cams.find((c) => c.cam === 'FP1')!;
  for (const p of ['all', 'odd', 'even'] as const) {
    await win.getByRole('button', { name: { all: '전체', odd: '홀수층', even: '짝수층' }[p], exact: true }).click();
    await expect(ch).toHaveAttribute('data-parity', p);
    await page.waitForTimeout(300);
    const m = await marks(ch);
    const [a, b] = expected(d, [fp1.dx], m.s, m.e, p);
    expect(m.a, `V16/V17 ${p}`).toBeCloseTo(a, 2);
    expect(m.b, `V16/V17 ${p}`).toBeCloseTo(b, 2);
  }
  await win.getByRole('button', { name: '전체', exact: true }).click();
  // V18: zoom the layers (the zoom key over the plot) — the horizontal axis follows the shown layer range
  const bb = (await ch.locator('svg').first().boundingBox())!;
  const before = await marks(ch);
  for (let i = 0; i < 4; i++) {
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.keyboard.down(process.platform === 'darwin' ? 'Meta' : 'Control'); await page.mouse.wheel(0, -240); await page.keyboard.up(process.platform === 'darwin' ? 'Meta' : 'Control');
    await page.waitForTimeout(150);
  }
  await expect.poll(async () => (await marks(ch)).e - (await marks(ch)).s).toBeLessThan(before.e - before.s);
  const m = await marks(ch);
  const [a, b] = expected(d, [fp1.dx], m.s, m.e, 'all');
  expect(m.a, 'V18').toBeCloseTo(a, 2);
  expect(m.b, 'V18').toBeCloseTo(b, 2);
});

test('V19 FP 전체: a column fits both its series; V20 the layer components: each cell its own values', async ({ page }) => {
  await page.goto(BAR);
  await page.getByTestId('prof-tab-fp').click();
  const col = page.getByTestId('fp-all-col').first();
  await expect(col).toBeVisible();
  await page.getByTestId('fp-all').getByRole('button', { name: 'Datum 상대값', exact: true }).click();
  const d = await series(page, 'rel');
  const m = await marks(col);
  const c0 = d.cams[0]; // the first column = the first camera (FpAll keeps the series' order)
  const [a, b] = expected(d, [c0.dx, c0.dy], m.s, m.e, 'all');
  expect(m.a, 'V19').toBeCloseTo(a, 2);
  expect(m.b, 'V19').toBeCloseTo(b, 2);
  // 계열마다 가운데를 0 으로 (보정값): each drawn line about 0
  await page.getByTestId('fp-all').getByRole('button', { name: /^보정값/ }).first().click();
  await page.getByTestId('fpall-centre').check();
  const mc = await marks(col);
  expect(mc.a).toBeLessThan(0);
  expect(mc.b).toBeGreaterThan(0);
  // V20: the layer components, every cell its own horizontal axis
  await page.getByTestId('prof-tab-layer').click();
  const cells = page.locator('[data-testid^=profile-][data-value-axis=horizontal]');
  await expect(cells.first()).toBeVisible();
  const spans = await cells.evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-value-max')) - Number(e.getAttribute('data-value-min'))));
  expect(spans.length).toBeGreaterThan(2);
  expect(new Set(spans.map((x) => x.toFixed(3))).size, 'cells keep their own span').toBeGreaterThan(1);
});

test('조작 7: interaction.axis_keys = screen — on ④ the zoom key + wheel zooms the values (horizontal), the layers stay', async ({ page }) => {
  const before = (await (await page.request.get('/api/settings/display')).json()).overrides;
  await page.request.put('/api/settings/display', { data: { overrides: { ...before, interaction: { ...(before.interaction ?? {}), axis_keys: 'screen' } }, note: 'e2e axis_keys' } });
  try {
    await page.goto(`${BAR}?fp=FP1&layer=60`);
    const ch = page.getByTestId('fp-window').first().locator('.fp-chart').first();
    await expect(ch).toBeVisible();
    const m0 = await marks(ch);
    const bb = (await ch.locator('svg').first().boundingBox())!;
    for (let i = 0; i < 3; i++) {
      await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
      await page.keyboard.down(process.platform === 'darwin' ? 'Meta' : 'Control'); await page.mouse.wheel(0, -240); await page.keyboard.up(process.platform === 'darwin' ? 'Meta' : 'Control');
      await page.waitForTimeout(150);
    }
    await expect(ch).toHaveAttribute('data-vzoom', '1');
    const m1 = await marks(ch);
    expect([m1.s, m1.e]).toEqual([m0.s, m0.e]);
    expect(m1.b - m1.a).toBeLessThan(m0.b - m0.a);
    await page.getByTestId('fp-window').first().getByRole('button', { name: '?', exact: true }).click();
    await expect(page.locator('.chart-help').first()).toContainText('④ 값(가로)');
  } finally {
    await page.request.put('/api/settings/display', { data: { overrides: before, note: 'e2e axis_keys back' } });
  }
});
