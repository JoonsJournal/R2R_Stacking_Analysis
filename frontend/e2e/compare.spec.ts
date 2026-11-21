// ② 설비 비교 (PLAN 3.3 · 5.8, G1 · G2 · G4 · G7 · D2): [타임라인 | 설비 비교]; the ranking coloured by class, the
// funnel, the model × equipment grid; an equipment → its diagnosis → ③ 마진·Grade. A file dataset has no final MARGIN
// (it says so); the screen's parts with a given answer (the numbers: backend test_compare and test_consistency).
import { expect, test } from '@playwright/test';
import { watch } from './util';

const eff = (equip: string, effect: number, cls: string) => ({ equip, n_bars: 80, n_rolls: 8, raw: effect * 1.1, effect, ci_lo: effect - 0.5, ci_hi: effect + 0.5,
  p: 0.01, q: 0.03, cls, bad_ratio: 1 - effect / 4, bad_observed: 10, mean: 95 + effect, trend: effect < 0 ? '악화' : '안정', trend_tau: effect < 0 ? -0.5 : 0 });
const R = {
  available: true, cut: 'C', n_bars: 240, n_ng: 3, n_equipments: 3, mean: 95, tau2: 0.5,
  summary: 'MARGIN 변동: bar 60 % · 제품 모델 25 % · 설비 10 % · 롤 5 % — 마진 소모 상위: 경사 2.1 %p — 문제 설비 1대 (EQ1)',
  effects: [eff('EQ1', -1.8, '문제'), eff('EQ2', 0.1, '보통'), eff('EQ3', 1.2, '우수'), { ...eff('EQ4', 0.6, '표본 적음'), n_bars: 30, n_rolls: 3, p: null, q: null },
    { ...eff('EQ5', 0, '자료 부족'), n_bars: 8, n_rolls: 1, effect: null, ci_lo: null, ci_hi: null, p: null, q: null }],
  levels: { judge_min_bars: 50, judge_min_rolls: 5, show_min_bars: 15, show_min_rolls: 2, counts: { 문제: 1, 보통: 1, 우수: 1, '표본 적음': 1, '자료 부족': 1 } },
  variance: { bar: 0.6, model: 0.25, equipment: 0.1, roll: 0.05 }, factors: [{ factor: 'f_tilt', name: '경사', mean_pp: 2.1 }],
  funnel: { rate: 0.2, n: [1, 40, 80], limits: { '95': { lo: [0, 0.4, 0.6], hi: [3, 1.6, 1.4] }, '99.8': { lo: [0, 0.2, 0.4], hi: [4, 1.9, 1.6] } },
    points: [{ equip: 'EQ1', n: 80, ratio: 1.7 }, { equip: 'EQ2', n: 80, ratio: 1.0 }, { equip: 'EQ3', n: 80, ratio: 0.5 }] },
  grid: { models: ['M1', 'M2'], cells: [{ model: 'M1', equip: 'EQ1', mean: 93, n: 40 }, { model: 'M2', equip: 'EQ1', mean: 94, n: 40 }, { model: 'M1', equip: 'EQ2', mean: 95, n: 80 }, { model: 'M2', equip: 'EQ3', mean: 96, n: 80 }] },
};
const D = { equip: 'EQ1', available: true, effect: R.effects[0], n_bars: 80, conclusion: '제품 모델 구성을 맞춘 뒤 MARGIN 이 전체보다 -2.0 %p (문제) · 더 소모하는 요인: 경사 +1.2 %p',
  early: { available: true, n: 80, r2_loo: 0.12, auc: 0.64, n_bad: 20 },
  fragments: [{ rule: 'E1', text: '제품 모델 구성을 맞춘 뒤 MARGIN 이 전체보다 -2.0 %p (문제)', link: { panel: 'rank' }, tone: null },
    { rule: 'E2', text: '더 소모하는 요인: 경사 +1.2 %p', link: { panel: 'profile' }, tone: null }],
  variance: { model: 0.1, roll: 0.3, bar: 0.6 }, cameras: [{ cam: 'FP3', n: 30 }, { cam: 'FP1', n: 5 }],
  trend: { days: ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'], mean: [95, 94.6, 94.1, 93.9, 93.2], ewma: [95, 94.9, 94.7, 94.5, 94.2], tau: -1, p: 0.01, call: '악화' },
  tests: [{ part: '제품 모델', share: 0.1, p: 0.2, k: 2 }, { part: '롤', share: 0.3, p: 0.001, k: 8 }, { part: '롤 위치', share: 0.1, p: 0.02, k: 5 }, { part: 'bar', share: 0.5, p: null, k: 80 }],
  position: { curve: [0, 1, 2, 3, 4].map((k) => ({ from: k / 5, to: (k + 1) / 5, mean: 0.5 - k * 0.3, ci: 0.2, n: 16 })), pause: { diff: -0.8, p: 0.01, n_after: 9 } },
  direction: { counts: [1, 2, 8, 12, 6, 2, 1, 0, 0, 0, 0, 1], bin_deg: 30, mean_deg: 95, R: 0.7, z: 12, p: 0.0001, n: 33 },
  profile: [{ factor: 'f_tilt', name: '경사', diff_pp: 1.2, ci_lo: 0.6, ci_hi: 1.8, mean_pp: 3.3, all_pp: 2.1, n: 80 }, { factor: 'f_bow', name: '휨', diff_pp: -0.1, ci_lo: -0.4, ci_hi: 0.2, mean_pp: 1, all_pp: 1.1, n: 80 }] };

test('a file dataset says why there is no comparison; the switch goes back to the timeline', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/equipment');
  await page.getByTestId('tl-view-compare').click();
  await expect(page).toHaveURL(/view=compare/);
  await expect(page.getByTestId('cmp-none')).toContainText('DB');
  await page.getByTestId('tl-view-timeline').click();
  await expect(page.getByTestId('tl-row').first()).toBeVisible();
  expect(problems).toEqual([]);
});

test('ranking · funnel · grid; an equipment → diagnosis → ③ 마진·Grade', async ({ page }) => {
  const problems = watch(page);
  await page.route('**/compare/equip/**', (r) => r.fulfill({ json: D }));
  await page.route(/\/api\/compare\?/, (r) => r.fulfill({ json: R }));
  await page.route('**/cam-lead?**', (r) => r.fulfill({ json: { equip_id: 'EQ1', n_bars: 30, n_moved: 20, n_led: 12, n_events: 10, few: true, min_bars: 50,
    lead_layers: 5, top: 'FP3', cams: [{ cam: 'FP1', lead: 2, lead_share: 0.1, events: 1, event_share: 0.1 }, { cam: 'FP3', lead: 10, lead_share: 0.5, events: 9, event_share: 0.9 }] } }));
  await page.goto('/equipment?view=compare');
  await expect(page.getByTestId('cmp-summary')).toContainText('문제 설비 1대');
  await expect(page.getByTestId('cmp-row')).toHaveCount(5);
  await expect(page.locator('[data-testid="cmp-row"][data-equip="EQ1"]')).toHaveAttribute('data-cls', '문제');
  // A-3: 표본 적음 drawn faintly (not judged), 자료 부족 without a value; the counts per level
  await expect(page.locator('[data-testid="cmp-row"][data-equip="EQ4"] g[opacity="0.45"] circle')).toHaveCount(1);
  await expect(page.locator('[data-testid="cmp-row"][data-equip="EQ5"] circle')).toHaveCount(0);
  await expect(page.locator('[data-testid="cmp-row"][data-equip="EQ5"]')).toContainText('자료 부족');
  await expect(page.getByTestId('cmp-levels')).toContainText('표본 적음 1');
  await page.getByTestId('cmp-funnel').click();
  await expect(page.getByTestId('cmp-funnel-pt')).toHaveCount(3);
  await page.getByTestId('cmp-rank').click();
  await expect(page.getByTestId('cmp-grid')).toHaveAttribute('data-rows', '3'); // fix 26: the equipments with a value only
  // RC5 6.5: the grid's zoom buttons, the row orders, a cell's tooltip and a click → the diagnosis
  const k0 = (await page.getByTestId('cmp-grid').getAttribute('data-k'))!;
  const rowH = async () => Number(((await page.getByTestId('cmp-grid').getAttribute('data-k')) ?? '0x0').split('x')[1]);
  const h0 = await rowH();
  await page.getByTestId('cmp-zoom-in').click();
  await expect.poll(rowH).toBeGreaterThan(h0);
  await page.getByTestId('cmp-zoom-fit').click();
  await expect(page.getByTestId('cmp-grid')).toHaveAttribute('data-k', k0);
  await page.getByTestId('cmp-order-name').click();
  await expect(page.getByTestId('cmp-grid-order')).toHaveAttribute('data-order', 'name');
  await page.getByTestId('cmp-order-group').click();
  const g = (await page.getByTestId('cmp-grid').boundingBox())!;
  await page.mouse.move(g.x + 3, g.y + 3);
  await expect(page.getByTestId('cmp-grid-tip')).toContainText('보정 MARGIN');
  await expect(page.getByTestId('cmp-diag-empty')).toBeVisible();
  await page.locator('[data-testid="cmp-row"][data-equip="EQ1"]').dispatchEvent('click');
  const diag = page.getByTestId('cmp-diag');
  await expect(diag).toHaveAttribute('data-equip', 'EQ1');
  await expect(diag.getByTestId('cmp-diag-conclusion')).toContainText('경사');
  // G9: the conclusion as rule fragments; E2 → the factor profile
  await expect(diag.getByTestId('cmp-diag-conclusion-frag')).toHaveCount(2);
  await diag.locator('[data-testid="cmp-diag-conclusion-frag"][data-rule="E2"]').click();
  // K7 설비 만약 분석 on [계산]
  await page.route('**/whatif-equip?**', (r) => r.fulfill({ json: { cut: 'C', equip: 'EQ1', cap: 150, n: 80, now: 0.3,
    groups: [{ key: 'group_trend', name: '형상·추세 (Trend)', share: 0.1, gain_pp: 20 }], factors: [{ key: 'f_tilt', name: '경사', share: 0.12, gain_pp: 18 }] } }));
  await expect(diag.getByTestId('cmp-whatif-result')).toHaveCount(0);
  await diag.getByTestId('cmp-whatif-run').click();
  await expect(diag.getByTestId('cmp-whatif-result')).toContainText('경사 −18');
  await expect(diag.getByTestId('early-power')).toContainText('R² 0.12 (교차검증) · C 이하 판별 AUC 0.64 · bar 80'); // F7
  await expect(diag.getByTestId('cmp-factor')).toHaveCount(2);
  await expect(page.locator('[data-testid="cmp-trend"][data-call="악화"]')).toHaveCount(1);  // G3 in the ranking
  await expect(diag.getByTestId('cmp-trend-spark')).toHaveAttribute('data-call', '악화');
  await expect(diag.getByTestId('cmp-tests').locator('tbody tr')).toHaveCount(4);
  await expect(diag.getByTestId('cmp-position')).toContainText('정지 직후 bar');
  await expect(diag.getByTestId('cmp-rose')).toHaveAttribute('data-sig', '1');
  // rc4 먼저 움직이는 카메라: the top camera, each camera's share, 표본 적음 below the judging level
  const lead = diag.getByTestId('cmp-camlead');
  await expect(lead).toHaveAttribute('data-top', 'FP3');
  await expect(lead.getByTestId('cmp-camlead-few')).toContainText('표본 적음');
  await expect(lead.locator('tr[data-cam="FP3"]')).toContainText('10 (50 %)');
  await diag.getByTestId('cmp-to-roll').click();
  await expect(page).toHaveURL(/\/roll\/EQ1.*tab=margin/);
  expect(problems.filter((p) => !p.includes('/roll') && !p.includes('EQ1'))).toEqual([]);
});
