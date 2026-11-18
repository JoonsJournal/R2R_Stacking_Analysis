// ③ lower panels (롤 요약 · 분석 패널 층 히트맵 · 풀링 추세) on every way into ③ (rc3 regression: they were
// gone for the rolls picked in ② on several equipments). Here: one equipment with a roll picked, no roll
// picked (the first roll), the set picked in ② on one equipment (only=); several equipments (pick=) are in
// scale.spec.ts and the automatic move after a load in db_load.spec.ts. Fixture: scripts/e2e_fixture.py.
import { expect, type Page, test } from '@playwright/test';
import { watch } from './util';

async function lower(page: Page) {
  await expect(page.getByTestId('roll-lower')).toBeVisible();
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible(); // the first tab: FP 연속 차트 (rc4)
  await page.getByTestId('tab-layers').click();
  await expect(page.getByTestId('layer-heatmaps')).toBeVisible();
  await page.getByTestId('tab-pooled').click(); // the analysis panel's tabs (L1): FP 연속 차트 · 층 히트맵 · 품질 사슬 · 풀링 추세
  await expect(page.getByTestId('roll-lower')).toBeVisible();
  await page.getByTestId('tab-layers').click();
  await expect(page.getByTestId('layer-heatmaps')).toBeVisible();
}

test('one equipment, a roll picked', async ({ page, request }) => {
  const ds = ((await (await request.get('/api/datasets')).json()) as { id: string; name: string }[]).find((d) => d.name === 'e2e')!.id;
  const m = await (await request.get(`/api/equipments/E2E/matrix?dataset=${ds}`)).json() as { rows: { roll_id: string }[] };
  await page.goto(`/roll/E2E?rolls=${encodeURIComponent(m.rows[0].roll_id)}`);
  await lower(page);
});

test('no roll picked: the first roll', async ({ page }) => {
  await page.goto('/roll/E2E');
  await lower(page);
  await expect(page.getByTestId('layer-heatmaps')).toContainText('첫 롤');
});

test('the set picked in ② on one equipment (only=)', async ({ page }) => {
  await page.goto('/equipment');
  const bars = page.getByTestId('tl-roll');
  await expect(bars).toHaveCount(3);
  for (let i = 0; i < 2; i++) await bars.nth(i).click();
  await page.getByRole('navigation', { name: '분석 단계' }).getByRole('link', { name: '롤 보기' }).click();
  await expect(page.getByTestId('only-rolls')).toContainText('2개만');
  await lower(page);
});

test('K3 반복 층: a recurring event layer of the roll is a dashed line on its heatmap (given; the rule: backend test_context)', async ({ page, request }) => {
  const ds = ((await (await request.get('/api/datasets')).json()) as { id: string; name: string }[]).find((d) => d.name === 'e2e')!.id;
  const m = await (await request.get(`/api/equipments/E2E/matrix?dataset=${ds}`)).json() as { rows: { roll_id: string }[] };
  const roll = m.rows[0].roll_id;
  await page.route(/\/api\/.*\/recurring\?/, (r) => r.fulfill({ json: [{ roll_id: roll, layer: 60, from: 58, to: 62, signal: 'scale', kind: 'step', n_bars: 3, n_roll: 4 }] }));
  await page.goto(`/roll/E2E?rolls=${encodeURIComponent(roll)}&tab=layers`);
  await expect(page.getByTestId('layer-heatmaps').locator('canvas[data-recurring="1"]').first()).toBeAttached();
});

test('C7 · C8 · C5 · C9: the heatmap as 이웃 bar 차이 / 모양 × 크기 / 나머지, the time axis and its verdict, the roll comparison', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?tab=layers');
  const lh = page.getByTestId('layer-heatmaps');
  await expect(lh.locator('canvas').first()).toBeVisible();
  await page.getByTestId('hm-tx-bardiff').click();
  await expect(page.getByTestId('hm-tx')).toHaveAttribute('data-tx', 'bardiff');
  await expect(page).toHaveURL(/hm_t=bardiff/);
  await page.getByTestId('hm-tx-shape').click();
  await expect(lh).toContainText('모양 × 크기가');
  await expect(lh).toContainText('% 설명');
  await page.getByTestId('hm-tx-rest').click();
  await expect(lh).toContainText('나머지');
  await page.getByTestId('hm-tx-raw').click();
  if (await page.getByTestId('hm-y').count()) {  // the fixture's layers carry times
    await page.getByTestId('hm-y-time').click();
    await expect(lh).toContainText('세로 = 경과 분');
    await expect(page.getByTestId('hm-y-verdict')).toContainText('세로축');
    await page.getByTestId('hm-y-layer').click();
  }
  const stats = page.getByTestId('roll-stats');
  if (await stats.count()) {  // two or more rolls with values
    await expect(stats).toContainText('변동 몫: 롤');
    expect(await stats.getByTestId('roll-stats-pt').count()).toBeGreaterThanOrEqual(2);
  }
  expect(problems).toEqual([]);
});
