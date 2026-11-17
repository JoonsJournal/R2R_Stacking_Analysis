// RC6 4.1 · 4.2 · 10.1 V1 · V4 · V6 · V7 · V9 · V10: ③ FP 연속 차트's value axis = the shown layer values' min … max at 80 %,
// read from the row's marks (4.9) and checked against the API's unthinned layer values (computed apart — the same bug is
// never measured twice). Fixture: scripts/e2e_fixture.py (/roll/E2E).
import { expect, type Locator, type Page, test } from '@playwright/test';

interface Run { window: [number, number]; series: { v: (number | null)[] }[]; layer_of: { odd: boolean[] } }

async function marks(row: Locator) {
  await expect(row).toHaveAttribute('data-fit-n', /[1-9]/);
  const g = async (k: string) => Number(await row.getAttribute(k));
  return { a: await g('data-value-min'), b: await g('data-value-max'), s: await g('data-main-start'), e: await g('data-main-end'), parity: await row.getAttribute('data-parity') };
}

/** the axis 4.1 gives for the layer values of columns s … e (one parity or all), from the API without thinning */
async function expected(page: Page, q: Record<string, string>, s: number, e: number, parity: string) {
  const sp = new URLSearchParams({ ...q, max_points: '1000000000' });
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

async function query(page: Page) { // the chart's own request (value kind, NG, stitching) from its fp-run call
  const u = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('/fp-run?') && !n.includes('x0=')).at(-1)!);
  const p = new URL(u).searchParams;
  const out: Record<string, string> = {};
  for (const k of ['product', 'rolls', 'value', 'ng', 'ma', 'layers', 'dataset']) { const v = p.get(k); if (v != null) out[k] = v; }
  return out;
}

async function check(page: Page, what: string) {
  const row = page.getByTestId('fprun-chart').first();
  await page.waitForTimeout(600);
  const m = await marks(row);
  const [a, b] = await expected(page, await query(page), m.s, m.e, m.parity!);
  expect(m.a, `${what}: low end`).toBeCloseTo(a, 2);
  expect(m.b, `${what}: high end`).toBeCloseTo(b, 2);
}

test('V1 · V2 · V3 · V9 · V7 · V10: the value axis is 80 % of the shown values, the parity\'s own', async ({ page }) => {
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  await check(page, 'V1 전체');
  await page.getByTestId('fprun').getByRole('button', { name: '홀수층', exact: true }).click();
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-parity', 'odd');
  await check(page, 'V2 홀수층');
  await page.getByTestId('fprun').getByRole('button', { name: '짝수층', exact: true }).click();
  await check(page, 'V3 짝수층');
  await page.getByTestId('fprun').getByRole('button', { name: '전체', exact: true }).click();
  await page.getByTestId('fprun').getByRole('button', { name: 'Datum 상대값', exact: true }).click();
  await check(page, 'V9 값 종류');
  await page.getByTestId('fprun-ng').uncheck();
  await check(page, 'V7 NG 끔');
  await page.getByTestId('fprun-ng').check();
  await page.getByTestId('fprun').getByRole('button', { name: 'Datum 1~20층', exact: true }).click();
  await check(page, 'V10 이어 보기');
});

test('V4 zoomed: the axis follows the new span right away; V6 thinned or not, the same span gives the same axis', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/roll/E2E');
  const row = page.getByTestId('fprun-chart').first();
  await expect(row).toBeVisible();
  const kind0 = await row.getAttribute('data-drawn-kind');
  await check(page, 'V6 whole roll');
  const cv = row.locator('canvas');
  await cv.scrollIntoViewIfNeeded();
  const bb = (await cv.boundingBox())!;
  await page.getByTestId('fprun-tool-zoom').click();
  await page.mouse.move(bb.x + bb.width * 0.2, bb.y + 30); await page.mouse.down(); await page.mouse.move(bb.x + bb.width * 0.4, bb.y + 30, { steps: 5 }); await page.mouse.up();
  await expect(page.getByTestId('axis-zoom')).toBeVisible();
  await check(page, 'V4 zoomed');
  expect([kind0, await row.getAttribute('data-drawn-kind')]).toContain('points'); // (one of the two drawings is per layer)
});
