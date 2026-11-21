// ③ 마진·Grade 탭 (PLAN C3 · C4 · H11, 승인 보완 3) on the file fixture: the tab opens within 1 s for the rolls of
// the screen, or the rolls picked in ③ (the request says which); its three parts from a given answer (the file
// fixture has no company margin — the numbers are backend test_margin_grade / test_consistency (h)); the layer
// heatmap draws the grade-change layers as lines (given drops); ② quality → ③ opens this tab.
import { expect, test } from '@playwright/test';
import { watch, heatmapFirst } from './util';

heatmapFirst();

const ANSWER = {
  equip_id: 'E2E', product: 'P1', metric: 'Tilt', metric_label: 'Tilt 크기 |g|', unit: 'µm/100층', rolls: ['R1'], n_bars: 6, n_worse: 3,
  ranking: [{ key: 'group_trend', name: '형상·추세 (Trend)', n: 2, mean_pp: 4.2, factors: [{ key: 'f_tilt', name: '경사 (Tilt)', n: 2, mean_pp: 3.9 }] },
    { key: 'group_jitter', name: '층별 흔들림 (Jitter)', n: 1, mean_pp: 2.0, factors: [{ key: 'f_envelope', name: '이동 흔들림 (Envelope)', n: 1, mean_pp: 1.5 }] }],
  points: [1, 2, 3, 4, 5, 6].map((i) => ({ uid: `u${i}`, label: `Bar${i}`, final_grade: i < 4 ? 'A' : 'B', final_margin: 99 - i, value: i })),
  line: { slope: 1, intercept: 0, limits: { A: 97, B: 94 }, r: 1, n: 6, cuts: { B: { value: 3, text: '이 지수가 3 µm/100층이면 B' }, C: { value: 6, text: '이 지수가 6 µm/100층이면 C' } } },
  by_grade: { A: { n: 3, min: 1, q1: 1.5, median: 2, q3: 2.5, max: 3 }, B: { n: 3, min: 4, q1: 4.5, median: 5, q3: 5.5, max: 6 } },
  test: { H: 3.86, p: 0.0495, eps2: 0.77, n: 6, k: 2 }, elapsed_ms: 12,
};

test('the tab within 1 s for the screen\'s rolls, then for the picked roll', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E');
  // O10: the time of the tab, not of a cold server — the matrix drawn and the same answer asked once before
  await expect(page.getByTestId('mx-row').first()).toBeVisible();
  const dsw = ((await (await page.request.get('/api/datasets')).json()) as { id: string; name: string }[]).find((d) => d.name === 'e2e')!.id;
  await page.request.get(`/api/equipments/E2E/margin-grade?dataset=${dsw}&metric=Tilt`);
  const t0 = Date.now();
  await page.getByTestId('tab-margin').click();
  await expect(page.getByTestId('margin-grade').getByTestId('mg-scope')).toContainText('화면의 설비·제품 모델 전체', { timeout: 1000 });
  expect(Date.now() - t0).toBeLessThan(1500);
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/margin-grade')) asked.push(new URL(r.url()).searchParams.get('rolls') ?? ''); });
  const ds = ((await (await page.request.get('/api/datasets')).json()) as { id: string; name: string }[]).find((d) => d.name === 'e2e')!.id;
  const m = await (await page.request.get(`/api/equipments/E2E/matrix?dataset=${ds}`)).json() as { rows: { roll_id: string }[] };
  await page.goto(`/roll/E2E?tab=margin&rolls=${encodeURIComponent(m.rows[0].roll_id)}`);
  await expect(page.getByTestId('mg-scope')).toContainText('③ 에서 선택한 롤 1개');
  expect(asked.at(-1)).toBe(m.rows[0].roll_id);
  expect(problems).toEqual([]);
});

test('ranking, scatter with the conversion line and the limit text, boxes with Kruskal–Wallis', async ({ page }) => {
  await page.route('**/margin-grade**', (r) => r.fulfill({ json: ANSWER }));
  await page.goto('/roll/E2E?tab=margin');
  await expect(page.getByTestId('mg-rank-group')).toHaveCount(2);
  await expect(page.getByTestId('mg-rank-group').first()).toContainText('형상·추세 (Trend)2 bar4.2 %p');
  await expect(page.getByTestId('mg-point')).toHaveCount(6);
  await expect(page.getByTestId('mg-line')).toBeVisible();
  await expect(page.getByTestId('mg-cut')).toHaveText(['관리 한계: 이 지수가 3 µm/100층이면 B', '관리 한계: 이 지수가 6 µm/100층이면 C']);
  await expect(page.getByTestId('mg-box')).toHaveCount(2);
  await expect(page.getByTestId('mg-test')).toContainText('Kruskal–Wallis H 3.86 · p 0.050 · 효과 크기 ε² 0.77');
});

test('C4: the layer heatmap draws the grade-change layers; ② quality → ③ 마진·Grade', async ({ page }) => {
  await page.route(/\/api\/equipments\/[^/]+\/roll_layers/, async (route) => {
    const res = await route.fetch().catch(() => null);
    if (!res) return route.abort().catch(() => {});
    const body = await res.json();
    body.bars.forEach((b: { drops?: unknown }, i: number) => { b.drops = [{ layer: 20 + i * 5, from: 'A', to: 'B' }]; });
    await route.fulfill({ json: body });
  });
  await page.goto('/roll/E2E?tab=layers');
  await expect.poll(async () => Number(await page.getByTestId('layer-heatmaps').locator('canvas[data-drop-points]').first().getAttribute('data-drop-points'))).toBeGreaterThan(1);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.goto('/equipment');
  await page.getByTestId('tl-roll').first().click();
  await expect(page.getByTestId('tl-open')).toContainText('마진·Grade 로 비교'); // (RC8 I1: the button says the tab it opens)
  await page.getByTestId('tl-open').click();
  await expect(page).toHaveURL(/tab=margin/);
  await expect(page.getByTestId('tab-margin')).toHaveAttribute('aria-selected', 'true');
});

test('K7 롤 만약 분석: only for picked rolls; the file fixture says there is no margin; a given DB answer', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?tab=margin');
  await expect(page.getByTestId('mg-whatif')).toContainText('롤을 4개까지 고르면');
  const ds = ((await (await page.request.get('/api/datasets')).json()) as { id: string; name: string }[]).find((d) => d.name === 'e2e')!.id;
  const m = await (await page.request.get(`/api/equipments/E2E/matrix?dataset=${ds}`)).json() as { rows: { roll_id: string }[] };
  const roll = m.rows[0].roll_id;
  await page.goto(`/roll/E2E?tab=margin&rolls=${encodeURIComponent(roll)}`);
  await expect(page.getByTestId('mg-whatif-row')).toHaveCount(0); // computed only on [계산]
  await page.getByTestId('mg-whatif-run').click();
  await expect(page.getByTestId('mg-whatif-row')).toContainText('마진 값이 있는 bar 없음');
  await page.route('**/whatif-rolls?**', (r) => r.fulfill({ json: { cut: 'C', rolls: [{ roll_id: roll, n: 20, now: 0.55,
    groups: [{ key: 'group_trend', name: '형상·추세 (Trend)', share: 0.12, gain_pp: 43 }, { key: 'group_jitter', name: '층별 흔들림 (Jitter)', share: 0.5, gain_pp: 5 },
      { key: 'group_datum', name: '초기 (Datum offset)', share: 0.55, gain_pp: 0 }],
    factors: [{ key: 'f_tilt', name: '경사', share: 0.2, gain_pp: 35 }, { key: 'f_bow', name: '휨', share: 0.5, gain_pp: 5 }] }] } }));
  await page.reload();
  await page.getByTestId('mg-whatif-run').click();
  const row = page.getByTestId('mg-whatif-row');
  await expect(row).toContainText('55 %');
  await expect(row).toContainText('12 % (−43 %p)');
  await expect(row.getByTestId('mg-whatif-factors')).toContainText('경사 −35 · 휨 −5');
  expect(problems).toEqual([]);
});
