// Large-data screen limits (PLAN 16차 P8, common 5.11; approval #4: at home within half of them — the company PC is
// 2–3× slower). Against a server holding a company-scale day (155 equipments), freshly started:
//   PERF_WEB=http://127.0.0.1:18112 PERF_DS=<dataset> PERF_EQ=EQ080 PERF_PRODUCT=M082 PERF_ROLLS=r1,r2 PERF_UID=<uid> \
//     npx playwright test e2e/perf.spec.ts --project seoul
// Skipped without PERF_WEB (the regular run and CI). The API side is backend/tests/test_perf_scale.py.
import { expect, test } from '@playwright/test';

const WEB = process.env.PERF_WEB;
const { PERF_DS: DS, PERF_EQ: EQ, PERF_PRODUCT: PR, PERF_ROLLS: ROLLS, PERF_UID: UID } = process.env;
const HALF = { first: 0.5, filled: 1.0, roll: 0.75, tab: 0.5, bar: 0.5 }; // s — half of 1 · 2 · 1.5 · 1 · 1

test.skip(!WEB, 'PERF_WEB not set (a company-scale server)');

test('② first draw and filled, ③ two rolls and tabs, ④ a bar — within half of the screen limits', async ({ page }) => {
  test.setTimeout(120_000);
  const out: Record<string, number> = {};
  let t = Date.now();
  await page.goto(`${WEB}/equipment?dataset=${DS}`);
  await page.locator('[data-testid=tl-roll-g]').first().waitFor();
  out.first = (Date.now() - t) / 1000;
  await expect(page.getByTestId('tl-progress')).toHaveCount(0, { timeout: 60_000 });
  out.filled = (Date.now() - t) / 1000;
  const [r1, r2] = (ROLLS ?? '').split(',');
  t = Date.now();
  await page.goto(`${WEB}/roll/${EQ}?product=${PR}&only=${encodeURIComponent(`${r1},${r2}`)}&rolls=${encodeURIComponent(`${r1},${r2}`)}&dataset=${DS}`);
  await page.getByTestId('mx-main').waitFor();
  await page.getByTestId('layer-heatmaps').waitFor();
  out.roll = (Date.now() - t) / 1000;
  for (const tab of ['chain', 'margin']) {
    t = Date.now();
    await page.getByTestId(`tab-${tab}`).click();
    await page.waitForLoadState('networkidle');
    out[`tab_${tab}`] = (Date.now() - t) / 1000;
  }
  t = Date.now();
  await page.goto(`${WEB}/bar/u/${encodeURIComponent(UID ?? '')}?dataset=${DS}`);
  await page.getByTestId('bar-pos').waitFor();
  out.bar = (Date.now() - t) / 1000;
  console.log(`perf (s): ${JSON.stringify(out)}`);
  expect(out.first).toBeLessThanOrEqual(HALF.first);
  expect(out.filled).toBeLessThanOrEqual(HALF.filled);
  expect(out.roll).toBeLessThanOrEqual(HALF.roll);
  expect(Math.max(out.tab_chain, out.tab_margin)).toBeLessThanOrEqual(HALF.tab);
  expect(out.bar).toBeLessThanOrEqual(HALF.bar);
});
