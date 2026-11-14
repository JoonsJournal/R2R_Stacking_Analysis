// ④ 추세 띠 (PLAN bar 1.2 ~ 1.5, T2 ~ T5): six lanes + the grade band; with [분석 표시] the segments of each lane
// (flat thin, trends thick with caps); a segment click = the 3D range of its layers, the profile column shaded, the
// segment table's row; Esc gives the display back; Shift+] the next trend; the heads = 넓게 보기; 색 = 추세 구간.
// Given segments (the engine: backend test_segments_trend). File fixture bar (120 layers).
import { expect, test } from '@playwright/test';
import { watch } from './util';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';
const seg = (metric: string, k0: number, k1: number, cls: string, a: number, b: number) => ({
  metric, k_start: k0, k_end: k1, slope_um_per_100: ((b - a) / (k1 - k0)) * 100, delta_um: b - a, direction: Math.sign(b - a), t_hac: 5,
  ci_low: 0, ci_high: 1, class: cls, fit_start: a, fit_end: b, margin_pp: 1.5, index_share: 80, cam_vectors: [], pattern: 'translation', pattern_cam: null,
});
const GIVEN = {
  segments: [seg('tilt_md', 1, 40, 'flat', 0, 0.1), seg('tilt_md', 41, 90, 'up', 0.1, 3.0), seg('tilt_md', 91, 120, 'flat', 3.0, 3.0),
    seg('tilt_cd', 1, 50, 'flat', 0, 0), seg('tilt_cd', 51, 100, 'down', 0, -2.0), seg('tilt_cd', 101, 120, 'flat', -2, -2),
    seg('scale', 1, 120, 'flat', 0, 0), seg('twist', 1, 120, 'flat', 0, 0), seg('zigzag', 1, 120, 'flat', 0, 0), seg('jitter', 1, 120, 'flat', 0, 0)],
  events: [],
};

test('lanes, a segment chosen (3D range · shaded profile · table), Esc, Shift+], wide view, 색 = 구간', async ({ page }) => {
  const problems = watch(page);
  await page.route('**/results**', async (r) => {
    const real = await (await r.fetch()).json();
    await r.fulfill({ json: { ...real, ...GIVEN, decisive: [] } });
  });
  await page.goto(`${BAR}?layer=20`);
  const rail = page.getByTestId('event-rail');
  await expect(rail.getByTestId('rail-seg')).toHaveCount(0); // off by default: the grade band only
  await page.getByTestId('analysis-toggle').click();
  await expect(rail.getByTestId('rail-seg')).toHaveCount(GIVEN.segments.length);
  const mode0 = await page.getByTestId('layer-control').getAttribute('data-mode');
  // choose the tilt MD trend on the rail
  await rail.locator('[data-testid="rail-seg"][data-metric="tilt_md"][data-class="up"]').dispatchEvent('click');
  await expect(page.getByTestId('layer-control')).toHaveAttribute('data-mode', 'range');
  await expect(page.getByTestId('profile-tx')).toHaveAttribute('data-chosen-seg', '1');
  await expect(page.getByTestId('profile-ty')).not.toHaveAttribute('data-chosen-seg', '1');
  await expect(rail.getByTestId('rail-sel-edge')).toHaveCount(2);
  // the table: two trends, the chosen row; the other lane over the same layers
  await page.locator('summary', { hasText: '추세 (Trend)' }).click();
  await expect(page.getByTestId('trend-row')).toHaveCount(2);
  await expect(page.locator('[data-testid="trend-row"][data-chosen="1"]')).toHaveAttribute('data-metric', 'tilt_md');
  await expect(page.getByTestId('trend-overlap-item')).toHaveCount(1);
  // Esc: the display before
  await page.locator('body').press('Escape');
  await expect(page.getByTestId('layer-control')).toHaveAttribute('data-mode', mode0!);
  await expect(page.getByTestId('profile-tx')).not.toHaveAttribute('data-chosen-seg', '1');
  // Shift+]: the first trend, then the next one (tilt CD from layer 51)
  await page.locator('body').press('Shift+BracketRight');
  await expect(page.locator('[data-testid="trend-row"][data-chosen="1"]')).toHaveAttribute('data-metric', 'tilt_md');
  await page.locator('body').press('Shift+BracketRight');
  await expect(page.locator('[data-testid="trend-row"][data-chosen="1"]')).toHaveAttribute('data-metric', 'tilt_cd');
  await expect(page.getByTestId('profile-ty')).toHaveAttribute('data-chosen-seg', '1');
  // a table row lets go of the chosen one
  await page.locator('[data-testid="trend-row"][data-chosen="1"]').click();
  await expect(page.locator('[data-testid="trend-row"][data-chosen="1"]')).toHaveCount(0);
  // 넓게 보기
  await rail.getByTestId('rail-head').dispatchEvent('click');
  await expect(rail).toHaveAttribute('data-wide', '1');
  await rail.getByTestId('rail-head').dispatchEvent('click');
  await expect(rail).toHaveAttribute('data-wide', '0');
  // 색 = 추세 구간
  await page.getByLabel('색', { exact: true }).selectOption('segment');
  await expect(page.getByTestId('legend-segment')).toContainText('41~90층');
  expect(problems).toEqual([]);
});

test('an index card makes its lanes stand out and turns the analysis display on', async ({ page }) => {
  await page.route('**/results**', async (r) => {
    const real = await (await r.fetch()).json();
    await r.fulfill({ json: { ...real, ...GIVEN, decisive: [] } });
  });
  await page.goto(`${BAR}?layer=20`);
  await page.getByTestId('card-tilt').click();
  const rail = page.getByTestId('event-rail');
  await expect(rail).toHaveAttribute('data-on', '1');
  const md = rail.locator('[data-testid="rail-seg"][data-metric="tilt_md"]').first();
  const sc = rail.locator('[data-testid="rail-seg"][data-metric="scale"]').first();
  await expect(md).toHaveAttribute('opacity', '1');
  await expect(sc).toHaveAttribute('opacity', '0.25');
});

test('the rail options: spikes and a lane off; a chain component focuses its profile column', async ({ page }) => {
  const problems = watch(page);
  await page.route('**/results**', async (r) => {
    const real = await (await r.fetch()).json();
    await r.fulfill({ json: { ...real, ...GIVEN, events: [{ layer: 70, kind: 'spike', signal: 'tilt_md', size: 1, t: 5, comp_change: {}, cam_change: [], pattern: 'mixed', pattern_cam: null }], decisive: [] } });
  });
  await page.goto(`${BAR}?layer=20`);
  await page.getByTestId('analysis-toggle').click();
  const rail = page.getByTestId('event-rail');
  await expect(rail.locator('[data-testid="rail-event"][data-kind="spike"]')).toHaveCount(1);
  await page.getByTestId('rail-opts').locator('summary').click();
  await page.getByTestId('rail-spike').uncheck();
  await expect(rail.locator('[data-testid="rail-event"][data-kind="spike"]')).toHaveCount(0);
  const n = await rail.getByTestId('rail-seg').count();
  await page.locator('[data-testid="rail-lane"][data-metric="tilt_md"]').uncheck();
  await expect(rail.getByTestId('rail-seg')).toHaveCount(n - 3);
  await page.locator('[data-testid="rail-lane"][data-metric="tilt_md"]').check();
  await page.getByTestId('rail-opts').locator('summary').click();
  // a chain component → its profile column focused
  await page.getByTestId('card-tilt').click();
  await page.getByTestId('chain').locator('[data-testid="chain-comp"][data-key="scale_x"]').click();
  await expect(page.getByTestId('profile-s')).toHaveAttribute('data-focused', '1');
  expect(problems).toEqual([]);
});
