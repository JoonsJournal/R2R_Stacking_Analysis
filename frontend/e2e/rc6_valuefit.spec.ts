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
  // (r9d: the browser keeps 250 resource entries by default — past that the chart's later fp-run asks are not listed and query()
  //  read an old one (value=actual for the Datum-relative chart): the list made long enough before the page loads)
  await page.addInitScript(() => performance.setResourceTimingBufferSize(100000));
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  await check(page, 'V1 전체');
  await page.getByTestId('fprun').getByRole('button', { name: '홀수층', exact: true }).click();
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-parity', 'odd');
  await check(page, 'V2 홀수층');
  await page.getByTestId('fprun').getByRole('button', { name: '짝수층', exact: true }).click();
  await check(page, 'V3 짝수층');
  await page.getByTestId('fprun-parity').getByRole('button', { name: '전체', exact: true }).click(); // (the parity's — 4-2 added [전체 | 반복 | 흐름])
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
  const cv = row.locator('canvas').first();
  await cv.scrollIntoViewIfNeeded();
  const bb = (await cv.boundingBox())!;
  await page.getByTestId('fprun-tool-zoom').click();
  await page.mouse.move(bb.x + bb.width * 0.2, bb.y + 30); await page.mouse.down(); await page.mouse.move(bb.x + bb.width * 0.4, bb.y + 30, { steps: 5 }); await page.mouse.up();
  await expect(page.getByTestId('axis-zoom')).toBeVisible();
  await check(page, 'V4 zoomed');
  for (const k of [kind0, await row.getAttribute('data-drawn-kind')]) expect(['points', 'thin']).toContain(k); // (RC6 8: points from 3 px a layer, else — RC7 5-1 — thinned points)
});

test('V5 · 5장: 홀수층 then a pan — the axis from the moved span\'s odd layers; the mouse goes to the nearest odd layer', async ({ page }) => {
  await page.goto('/roll/E2E');
  const row = page.getByTestId('fprun-chart').first();
  await expect(row).toBeVisible();
  const cv = row.locator('canvas').first();
  await cv.scrollIntoViewIfNeeded();
  const bb = (await cv.boundingBox())!;
  await page.getByTestId('fprun-tool-zoom').click();
  await page.mouse.move(bb.x + bb.width * 0.3, bb.y + 30); await page.mouse.down(); await page.mouse.move(bb.x + bb.width * 0.36, bb.y + 30, { steps: 5 }); await page.mouse.up();
  await expect(page.getByTestId('axis-zoom')).toBeVisible();
  await page.getByTestId('fprun').getByRole('button', { name: '홀수층', exact: true }).click();
  await expect(row).toHaveAttribute('data-parity', 'odd');
  await page.getByTestId('fprun-tool-pan').click();
  const before = await row.getAttribute('data-main-start');
  await page.mouse.move(bb.x + bb.width * 0.6, bb.y + 60); await page.mouse.down(); await page.mouse.move(bb.x + bb.width * 0.45, bb.y + 60, { steps: 6 }); await page.mouse.up();
  await expect(row).not.toHaveAttribute('data-main-start', before!);
  await check(page, 'V5 홀수층 이동');
  // the mouse over the chart: the value line names an odd layer only
  for (const f of [0.2, 0.41, 0.63, 0.8]) {
    await page.mouse.move(bb.x + bb.width * f, bb.y + bb.height / 2);
    await expect(page.getByTestId('fprun-values')).toContainText('층(홀)');
  }
  // a click picks an odd layer; 짝수층 then moves the chosen point to the nearest even layer (the lower on a tie, as ④)
  await page.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height / 2);
  await expect(page.getByTestId('fprun-point')).toContainText('(홀)');
  const odd = Number(/(\d+)층/.exec((await page.getByTestId('fprun-point').textContent())!)![1]);
  await page.getByTestId('fprun').getByRole('button', { name: '짝수층', exact: true }).click();
  await expect(page.getByTestId('fprun-point')).toContainText(`${odd - 1}층 (짝)`);
});

test('V11 · V12 · V13: Shift + wheel makes that row 수동 (kept over a pan and a tab), [값 맞춤] = 자동; the same scale', async ({ page }) => {
  await page.goto('/roll/E2E');
  const rows = page.getByTestId('fprun-chart');
  const r0 = rows.first(), r1 = rows.nth(1);
  await expect(r0).toHaveAttribute('data-fit-mode', 'auto');
  const cv = r0.locator('canvas').first();
  await cv.scrollIntoViewIfNeeded();
  const bb = (await cv.boundingBox())!;
  const w1 = await r1.getAttribute('data-value-min');
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height * 0.4);
  await page.keyboard.down('Shift'); await page.mouse.wheel(0, -240); await page.keyboard.up('Shift');
  await expect(r0).toHaveAttribute('data-fit-mode', 'manual');
  await expect(r0.getByTestId('fprun-lock')).toBeVisible();
  await expect(r1).toHaveAttribute('data-fit-mode', 'auto');
  expect(await r1.getAttribute('data-value-min')).toBe(w1); // only the row under the mouse
  const man = [await r0.getAttribute('data-value-min'), await r0.getAttribute('data-value-max')];
  // a pan of the main axis ([이동] drag): the 수동 row keeps its axis
  await page.getByTestId('fprun-tool-pan').click();
  await page.mouse.move(bb.x + bb.width * 0.6, bb.y + 60); await page.mouse.down(); await page.mouse.move(bb.x + bb.width * 0.5, bb.y + 60, { steps: 4 }); await page.mouse.up();
  expect([await r0.getAttribute('data-value-min'), await r0.getAttribute('data-value-max')]).toEqual(man);
  // V12: another tab and back
  await page.getByTestId('tab-datum').click();
  await page.getByTestId('tab-fprun').click();
  await expect(rows.first()).toHaveAttribute('data-fit-mode', 'manual');
  expect([await rows.first().getAttribute('data-value-min'), await rows.first().getAttribute('data-value-max')]).toEqual(man);
  // [값 맞춤]: every row 자동 again
  await page.getByTestId('fprun').getByRole('button', { name: '값 맞춤', exact: true }).click();
  await expect(rows.first()).toHaveAttribute('data-fit-mode', 'auto');
  await expect(rows.first().getByTestId('fprun-lock')).toHaveCount(0);
  // V13: one span for every row (the widest)
  await page.getByTestId('fprun-show').locator('summary').click();
  await page.getByTestId('fprun-equal').check();
  const spans = await rows.evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-value-max')) - Number(e.getAttribute('data-value-min'))));
  expect(new Set(spans.map((x) => x.toFixed(3))).size).toBe(1);
});
