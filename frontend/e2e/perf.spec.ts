// Large-data screen limits (PLAN 16차 P8, common 5.11; approval #4: at home within half of them — the company PC is
// 2–3× slower). Against a server holding a company-scale day (155 equipments), freshly started:
//   PERF_WEB=http://127.0.0.1:18112 PERF_DS=<dataset> PERF_EQ=EQ080 PERF_PRODUCT=M082 PERF_ROLLS=r1,r2 PERF_UID=<uid> \
//     npx playwright test e2e/perf.spec.ts --project seoul
// Skipped without PERF_WEB (the regular run and CI). The API side is backend/tests/test_perf_scale.py.
// Times are taken in the page (requestAnimationFrame, from the navigation or the click): Playwright's own waiting
// adds its polling delay.
import { expect, type Page, test } from '@playwright/test';
import { heatmapFirst } from './util';

heatmapFirst();

const WEB = process.env.PERF_WEB;
const { PERF_DS: DS, PERF_EQ: EQ, PERF_PRODUCT: PR, PERF_ROLLS: ROLLS, PERF_UID: UID } = process.env;
const HALF = { first: 0.5, filled: 1.0, roll: 0.75, tab: 0.5, bar: 0.5 }; // s — half of 1 · 2 · 1.5 · 1 · 1
// A-2 first draws (the user's targets): ③ the matrix ≤ 0.4 s, ④ the 3D and the profiles ≤ 0.3 s; ③ tabs ≤ 0.5 s
const FIRST = { roll: 0.4, bar: 0.3 };

test.skip(!WEB, 'PERF_WEB not set (a company-scale server)');

async function watch(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __t: Record<string, number>; __want: Record<string, string>; __t0: number };
    w.__t = {}; w.__want = {}; w.__t0 = 0;
    const tick = () => {
      const now = performance.now() - w.__t0;
      const busy = /불러오는 중/.test(document.body?.innerText ?? '');
      for (const [k, sel] of Object.entries(w.__want)) {
        const done = sel.startsWith('!') ? !document.querySelector(sel.slice(1)) && w.__t.first != null : !!document.querySelector(sel);
        if (w.__t[k] == null && done && !busy) w.__t[k] = now;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
const want = (page: Page, w: Record<string, string>, reset: boolean) => page.evaluate(([x, r]) => {
  const g = window as unknown as { __t: Record<string, number>; __want: Record<string, string>; __t0: number };
  g.__want = x as Record<string, string>; g.__t = {};
  if (r) g.__t0 = performance.now();
}, [w, reset] as const);
const times = (page: Page, keys: string[]) => page.waitForFunction((k) => {
  const t = (window as unknown as { __t: Record<string, number> }).__t;
  return k.every((x) => t[x] != null) && Object.fromEntries(k.map((x) => [x, t[x] / 1000]));
}, keys, { timeout: 60_000 }).then((h) => h.jsonValue() as Promise<Record<string, number>>);

test('② first draw and filled, ③ two rolls and tabs, ④ a bar — within half of the screen limits', async ({ page }) => {
  test.setTimeout(120_000);
  await watch(page);
  await page.goto(`${WEB}/equipment?dataset=${DS}`);
  await want(page, { first: '[data-testid=tl-roll-g]', filled: '![data-testid=tl-progress]' }, false);
  const tl = await times(page, ['first', 'filled']);
  const [r1, r2] = (ROLLS ?? '').split(',');
  const rolls = encodeURIComponent(`${r1},${r2}`);
  await page.waitForTimeout(1500); // the previous screen's requests end on the server (they are not cancelled there)
  await page.goto(`${WEB}/roll/${EQ}?product=${PR}&only=${rolls}&rolls=${rolls}&dataset=${DS}`);
  await want(page, { rollFirst: '[data-testid=mx-row] canvas', roll: '[data-testid=layer-heatmaps] canvas' }, false);
  const roll = await times(page, ['rollFirst', 'roll']);
  const tabs: number[] = [];
  for (const tab of ['datum', 'chain', 'margin', 'fprun', 'layers']) {
    await want(page, { tab: `[data-testid=tab-${tab}][aria-selected=true]` }, true);
    await page.getByTestId(`tab-${tab}`).click();
    tabs.push((await times(page, ['tab'])).tab);
  }
  await page.waitForTimeout(1500);
  await page.goto(`${WEB}/bar/u/${encodeURIComponent(UID ?? '')}?dataset=${DS}`);
  await want(page, { barFirst: '[data-testid=profile-tx] canvas', bar: '[data-testid=ctx-badges]' }, false);
  const bar = await times(page, ['barFirst', 'bar']);
  const out = { ...tl, ...roll, tab: Math.max(...tabs), ...bar };
  console.log(`perf (s): ${JSON.stringify(out)}`);
  expect(out.first).toBeLessThanOrEqual(HALF.first);
  expect(out.filled).toBeLessThanOrEqual(HALF.filled);
  expect(out.rollFirst).toBeLessThanOrEqual(FIRST.roll);
  expect(out.roll).toBeLessThanOrEqual(HALF.roll);
  expect(out.tab).toBeLessThanOrEqual(HALF.tab);
  expect(out.barFirst).toBeLessThanOrEqual(FIRST.bar);
  expect(out.bar).toBeLessThanOrEqual(HALF.bar);
});
