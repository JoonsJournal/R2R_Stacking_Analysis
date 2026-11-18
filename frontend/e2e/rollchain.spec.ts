// ③ 묶음 4 (PLAN L1 · H9 · H8 · C1 · E3) on the file fixture: the matrix with the roll summary on its right, the
// divider (height kept in this browser), the analysis panel (tabs 층 히트맵 · 품질 사슬 · 풀링 추세, the last one
// remembered) above the roll comparison; the quality chain lines up with the roll's bars; 원인 겹치기 underlines the
// B-or-worse cells in their main group's colour (grades given here — the server side is test_consistency (g));
// the 원인 indices on ② ③; a cell opens ④ with the event band asked. The numbers: backend tests.
import { expect, type Page, test } from '@playwright/test';
import { watch, heatmapFirst } from './util';

heatmapFirst();

const GR = ['A', 'B', 'C', 'D'] as const;
const GROUPS = ['group_trend', 'group_jitter', null] as const;

async function causes(page: Page) {
  await page.route(/\/api\/equipments\/[^/]+\/matrix/, async (route) => {
    const res = await route.fetch().catch(() => null);
    if (!res) return route.abort().catch(() => {});
    const body = await res.json();
    if (body.kind === 'grade') {
      const n = body.cells.uid.length;
      body.cells.final_grade = Array.from({ length: n }, (_, i) => GR[i % GR.length]);
      body.cells.value = body.cells.final_grade.map((g: string) => 'ABCDE'.indexOf(g) + 1);
      body.cells.main_group = Array.from({ length: n }, (_, i) => GROUPS[i % GROUPS.length]);
    }
    await route.fulfill({ json: body });
  });
}

test('L1: matrix | summary, the divider, the analysis panel, then the comparison; the divider is kept', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E');
  const y = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
  await expect(page.getByTestId('mx-row')).toBeVisible();
  expect(await y('mx-divider')).toBeGreaterThan(await y('mx-row'));
  expect(await y('roll-lower')).toBeGreaterThan(await y('mx-divider'));
  const cmp = await page.getByText('선택 롤 프로파일 비교').boundingBox();
  expect(cmp!.y).toBeGreaterThan(await y('roll-lower'));
  // the summary sits right of the matrix
  const mx = (await page.getByRole('region', { name: '롤 매트릭스' }).boundingBox())!;
  const sum = (await page.getByTestId('mx-summary').boundingBox())!;
  expect(sum.x).toBeGreaterThan(mx.x + mx.width - 2);
  const d = page.getByTestId('mx-divider');
  const h0 = Number(await d.getAttribute('data-h'));
  const b = (await d.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 150, { steps: 5 });
  await page.mouse.up();
  await expect(d).toHaveAttribute('data-h', String(h0 - 150));
  await page.reload();
  await expect(page.getByTestId('mx-divider')).toHaveAttribute('data-h', String(h0 - 150));
  expect(problems).toEqual([]);
});

test('analysis tabs in the plan order; the last tab comes back; the quality chain lines up with the roll', async ({ page }) => {
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('roll-lower').getByRole('tab')).toHaveText(['FP 연속 차트', '롤 경향', 'Datum 추세', '층 히트맵', '품질 사슬', '마진·Grade', '풀링 추세']); // (RC6 4-1: 롤 경향 beside the run chart — design 9.2)
  await page.getByTestId('tab-chain').click();
  await expect(page).toHaveURL(/tab=chain/);
  const chain = page.getByTestId('quality-chain');
  await expect(chain.getByTestId('chain-conclusion')).toContainText('등급 없음'); // the file fixture has no company grade
  const n = Number(await chain.getByTestId('chain-svg').getAttribute('data-n'));
  expect(n).toBeGreaterThan(0);
  await expect(chain.getByTestId('chain-bar')).toHaveCount(n);
  // fix 18: left = stacked first (bar 1), as the matrix — x grows with the bar's position
  const xs = await chain.getByTestId('chain-bar').evaluateAll((els) => els.map((e) => [Number(e.getAttribute('data-pos')), e.getBoundingClientRect().left]));
  const byPos = [...xs].sort((a, b) => a[0] - b[0]);
  expect(byPos.map((p) => p[1])).toEqual([...byPos.map((p) => p[1])].sort((a, b) => a - b));
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('tab-chain')).toHaveAttribute('aria-selected', 'true');
  await page.getByTestId('tab-layers').click();
});

test('H8 원인 겹치기 underlines the B-or-worse cells; C1 주 요인 on ③ and ②; E3 a cell opens ④ with the event band', async ({ page }) => {
  const problems = watch(page);
  await causes(page);
  await page.goto('/roll/E2E');
  const canvas = page.getByTestId('mx-main');
  await expect.poll(async () => Number(await canvas.getAttribute('data-cause-lines'))).toBeGreaterThan(0);
  await page.getByTestId('cause-overlay').click(); // the URL holds the state (it changes after the click)
  await expect(page).toHaveURL(/overlay=0/);
  await expect.poll(async () => Number(await canvas.getAttribute('data-cause-lines'))).toBe(0);
  await page.getByTestId('cause-overlay').click();
  await expect(page).not.toHaveURL(/overlay=0/);
  await expect(page.locator('#metric optgroup[label="원인"] option')).toHaveText(['주 요인 (Main factor) — 갈래 범주색']);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.locator('#metric').selectOption('main_factor');
  if ((await page.getByTestId('mx-legend-fold').getAttribute('open')) == null) await page.getByTestId('mx-legend-fold').locator('summary').click(); // fix 27: folded by default
  await expect(page.getByText('색 범례 — 주 요인 (Main factor) (범주)')).toBeVisible();
  await page.locator('#metric').selectOption('final_grade');
  // ② the 원인 group is on
  await page.goto('/equipment');
  await expect(page.locator('#tl-metric optgroup[label="원인"] option')).toHaveCount(2);
  await page.locator('#tl-metric').selectOption('main_factor');
  await expect(page.getByTestId('tl-legend')).toContainText('주 요인 갈래');
  await page.locator('#tl-metric').selectOption('final_grade');
  // E3: ③ → ④ asks for the event band
  await page.goto('/roll/E2E');
  const box = (await canvas.boundingBox())!;
  await canvas.click({ position: { x: box.width - 40, y: 12 } });
  await expect(page).toHaveURL(/\/bar\/u\/.*events=1/);
  expect(problems).toEqual([]);
});
