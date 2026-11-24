// Company scale (3-6): ② with 155 equipments · 290 rolls · 4,705 bars from a fake /timeline — render,
// sorting, search, grouping, the virtual list and the minimap; ② → ③ sections (fold, headers) → ④
// previous / next. ③ / ④ answers come from the fixture dataset (E2E) under the fake equipment names.
// Every step: no console error, no 4xx / 5xx, no loading text left.
import { expect, type Page, type Route, test } from '@playwright/test';
import { SCALE, scaleTimeline } from './fixtures/scale';
import { settled, watch, heatmapFirst } from './util';

heatmapFirst();

const tl = scaleTimeline();

async function fake(page: Page) {
  await page.route('**/api/timeline**', (route) => route.fulfill({ json: tl }));
  await page.route(/\/api\/equipments(\?.*)?$/, (route) => route.fulfill({
    json: tl.equipments.map((e) => ({
      equip_id: e.equip_id, n_bars: e.rolls.reduce((n, r) => n + r.n_bars, 0), bar_from: 1, bar_to: 30, rolls: [], epochs: [], label_counts: {},
      products: [{ product: e.model, n_bars: 1, n_ng: 0, n_layer_mismatch: 0, period: null, nominal: 'default', nominal_default: false }],
    })),
  }));
  // ③ matrix / bar list of a fake equipment = the fixture's, renamed
  const asE2E = async (route: Route) => {
    const u = new URL(route.request().url());
    const eq = decodeURIComponent(u.pathname.split('/')[3]);
    u.pathname = u.pathname.replace(`/equipments/${encodeURIComponent(eq)}/`, '/equipments/E2E/');
    ['product', 'only'].forEach((k) => u.searchParams.delete(k));
    const r = await route.fetch({ url: u.toString() });
    const body = await r.json();
    await route.fulfill({ json: { ...body, equip_id: eq } });
  };
  await page.route(/\/api\/equipments\/EQ\d+\/(matrix|bars|roll_layers|ribbon|pooled|bar-results)/, asE2E);
  await page.route(/\/api\/equipments\/EQ\d+\/recurring/, (route) => route.fulfill({ json: [] }));  // K3 반복 층: none in the fake roll
  await page.route(/\/api\/equipments\/EQ\d+\/roll-conclusion/, (route) => route.fulfill({ json: { fragments: [], text: '' } }));  // G9 롤 결론
  await page.route(/\/api\/bars\/u\/[^/]+\/overlap/, (route) => route.fulfill({ json: null }));  // B7
}

test('② at company scale: 155 rows drawn only in view, sort · search · groups · minimap', async ({ page }) => {
  const problems = watch(page);
  await fake(page);
  const t0 = Date.now();
  await page.goto('/equipment?sort=name');
  await expect(page.getByTestId('tl-row').first()).toBeVisible();
  const firstMs = Date.now() - t0;
  await expect(page.getByTestId('tl-count')).toHaveText(`설비 ${SCALE.equipments}대`);
  expect(tl.equipments.reduce((n, e) => n + e.rolls.length, 0)).toBe(SCALE.rolls);
  expect(tl.equipments.reduce((n, e) => n + e.rolls.reduce((k, r) => k + r.bars.length, 0), 0)).toBe(SCALE.bars);
  const box = (await page.getByTestId('timeline').boundingBox())!;
  const domRows = await page.getByTestId('tl-row').count();
  expect(domRows).toBeLessThanOrEqual(Math.ceil(box.height / 30) + 21); // the rows in view ± 10, never 155
  expect(domRows).toBeGreaterThan(10);
  // sorting: 나쁜 순 = the worst roll mean first; 롤 수 = most rolls first; 이름 = EQ001
  const worst = [...tl.equipments].sort((a, b) => (b.worst ?? -1) - (a.worst ?? -1) || a.equip_id.localeCompare(b.equip_id))[0].equip_id;
  let t = Date.now();
  await page.locator('#tl-sort').selectOption('bad');
  await expect(page.getByTestId('tl-row').first()).toHaveAttribute('data-equip', worst);
  const sortMs = Date.now() - t;
  const most = [...tl.equipments].sort((a, b) => b.rolls.length - a.rolls.length || a.equip_id.localeCompare(b.equip_id, 'en', { numeric: true }))[0].equip_id;
  await page.locator('#tl-sort').selectOption('rolls');
  await expect(page.getByTestId('tl-row').first()).toHaveAttribute('data-equip', most);
  await page.locator('#tl-sort').selectOption('name');
  await expect(page.getByTestId('tl-row').first()).toHaveAttribute('data-equip', 'EQ001');
  // search (part of the name): EQ150…EQ155
  await page.getByLabel('설비 검색').fill('EQ15');
  await expect(page.getByTestId('tl-row')).toHaveCount(6);
  await page.getByLabel('설비 검색').fill('');
  // the virtual list to the end: EQ155 drawn, still few rows in the page; the axis stays on top
  t = Date.now();
  // (FLAKY 11/23 · 11/24 — the second flake, a race of the test: scrolled at once after the search was emptied, the
  //  height was still the six rows'. The whole list back first, then to the end until EQ155 is drawn)
  await expect(page.getByTestId('tl-row').first()).toHaveAttribute('data-equip', 'EQ001');
  await expect.poll(() => page.getByTestId('tl-row').count()).toBeGreaterThan(6);
  const eq155 = page.locator('[data-testid="tl-row"][data-equip="EQ155"]');
  await expect.poll(async () => { await page.getByTestId('timeline').evaluate((el) => { el.scrollTop = el.scrollHeight; }); return eq155.count(); }).toBe(1);
  await expect(eq155).toBeVisible();
  const scrollMs = Date.now() - t;
  expect(await page.getByTestId('tl-row').count()).toBeLessThanOrEqual(domRows + 1);
  await expect(page.locator('.tl-axis')).toBeInViewport();
  // the minimap moves the view back to the top
  const mm = (await page.getByTestId('tl-minimap').boundingBox())!;
  await page.mouse.click(mm.x + mm.width / 2, mm.y + 2);
  await expect(page.locator('[data-testid="tl-row"][data-equip="EQ001"]')).toBeVisible();
  // groups by model: M001 = EQ001 and EQ092; folded, its equipments leave the list
  await page.getByLabel('제품 모델별 묶기').click();
  const head = page.getByTestId('tl-group').first();
  await expect(head).toContainText('M001 (2)');
  await head.click();
  await expect(page.locator('[data-testid="tl-row"][data-equip="EQ001"]')).toHaveCount(0);
  await settled(page);
  console.log(`company-scale ②: first rows ${firstMs} ms · sort ${sortMs} ms · scroll to end ${scrollMs} ms · DOM rows ${domRows} · /timeline ${JSON.stringify(tl).length.toLocaleString()} bytes`);
  expect(problems).toEqual([]);
});

test('② → ③ sections (fold, headers that fit) → ④ previous / next at company scale', async ({ page }) => {
  const problems = watch(page);
  await fake(page);
  await page.goto('/equipment?sort=name'); // the default order is C-or-worse share (v0.6); name puts EQ001 / EQ002 on top
  await page.locator('[data-testid="tl-roll"][data-equip="EQ001"]').first().click();
  await page.locator('[data-testid="tl-roll"][data-equip="EQ002"]').first().click();
  await page.getByTestId('tl-open').click();
  await expect(page).toHaveURL(/\/roll\/EQ001\?.*pick=/);
  const secs = page.getByTestId('pick-section');
  await expect(secs).toHaveCount(2);
  await expect(secs.first().getByTestId('mx-head')).toHaveAttribute('data-fit', '1');
  await expect(secs.nth(1).getByTestId('mx-head')).toHaveCount(0);
  // the lower panels stay (rc3 regression): the first open section's rolls
  await expect(page.getByTestId('roll-lower')).toBeVisible();
  await expect(page.getByTestId('layer-heatmaps')).toBeVisible();
  await expect(page.getByTestId('pick-lower-target')).toContainText('EQ001');
  await secs.nth(1).getByTestId('pick-toggle').click();
  await expect(secs.nth(1).getByTestId('mx-head')).toHaveAttribute('data-fit', '1');
  await secs.first().getByTestId('pick-toggle').click();
  await expect(secs.first().getByTestId('mx-head')).toHaveCount(0);
  await expect(page.getByTestId('pick-lower-target')).toContainText('EQ002'); // now the first open one
  await page.getByRole('tab', { name: '롤 내 풀링 추세' }).click();
  await expect(page.getByTestId('roll-lower')).toBeVisible();
  await page.getByRole('tab', { name: '선택 롤 층 히트맵' }).click();
  await settled(page);
  // a cell of the open section → ④ (bar 1 sits at the right end of a row), then 다음 / 이전
  // the server computes the section on its first request (no pre-aggregation since rc4 P0): click once it answers
  let k = 0;
  await expect(async () => {
    const canvas = secs.nth(1).locator('canvas.mx-canvas').nth(3);
    await canvas.scrollIntoViewIfNeeded();  // the tab switch below may have scrolled the page past it
    const cv = (await canvas.boundingBox())!;
    await page.mouse.click(cv.x + cv.width - 8 - 12 * (k++ % 6), cv.y + 10);  // a usable cell near the right end
    await expect(page).toHaveURL(/\/bar\/u\//, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByTestId('bar-pos')).toContainText(/\d+\/\d+/);
  const pos0 = await page.getByTestId('bar-pos').innerText();
  const next = page.getByTestId('bar-next');
  if (await next.isEnabled()) {
    await next.click();
    await expect(page.getByTestId('bar-pos')).not.toHaveText(pos0);
    await page.getByTestId('bar-prev').click();
    await expect(page.getByTestId('bar-pos')).toHaveText(pos0);
  }
  await settled(page);
  expect(problems).toEqual([]);
});

test('② grade stripes at company scale: first draw and scroll within +20 % of the shape colour path (v0.5 drawing)', async ({ page }) => {
  await fake(page);
  const measure = async (url: string) => {
    const out: { first: number; scroll: number; stripes: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const t0 = Date.now();
      await page.goto(url);
      await expect(page.getByTestId('tl-row').first()).toBeVisible();
      await settled(page);
      const first = Date.now() - t0;
      const t1 = Date.now();
      await page.getByTestId('timeline').evaluate((el) => { el.scrollTop = el.scrollHeight; });
      await expect(page.locator('[data-testid="tl-row"][data-equip="EQ155"]')).toBeVisible();
      const scroll = Date.now() - t1;
      out.push({ first, scroll, stripes: await page.getByTestId('tl-stripes').count() });
    }
    const med = (k: 'first' | 'scroll') => out.map((o) => o[k]).sort((a, b) => a - b)[1];
    return { first: med('first'), scroll: med('scroll'), stripes: out[0].stripes };
  };
  const shape = await measure('/equipment?metric=Tilt&sort=name');
  const grade = await measure('/equipment?sort=name');
  console.log(`company-scale ② stripes: shape first ${shape.first} ms · scroll ${shape.scroll} ms | grade first ${grade.first} ms · scroll ${grade.scroll} ms · striped rolls ${grade.stripes}`);
  expect(shape.stripes).toBe(0);
  expect(grade.stripes).toBeGreaterThan(0);
  expect(grade.first).toBeLessThanOrEqual(shape.first * 1.2 + 60); // + a frame of timer noise
  expect(grade.scroll).toBeLessThanOrEqual(shape.scroll * 1.2 + 60);
});
