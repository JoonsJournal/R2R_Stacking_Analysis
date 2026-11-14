// ④ 사건 띠 (PLAN B2 · B3, rc3 = points): the rail between the 3D and the profiles, off by default ([분석 표시]),
// on from ③ (events=1); its points by kind (given segments — the engine is backend test_segments_trend, the
// stored tables test_consistency (i)); a click and `[` `]` move the layer; the slider ticks; the profiles draw
// the segment lines. File fixture bar.
import { expect, test } from '@playwright/test';
import { watch } from './util';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';
const seg = (metric: string, k0: number, k1: number, cls: string, a: number, b: number) => ({
  metric, k_start: k0, k_end: k1, slope_um_per_100: ((b - a) / (k1 - k0)) * 100, delta_um: b - a, direction: Math.sign(b - a), t_hac: 5,
  ci_low: 0, ci_high: 1, class: cls, fit_start: a, fit_end: b, margin_pp: null, index_share: null, cam_vectors: [], pattern: 'translation', pattern_cam: null,
});
const ev = (layer: number, kind: string) => ({ layer, kind, signal: 'tilt_md', size: 1.2, t: 6, comp_change: {}, cam_change: [], pattern: kind === 'step' ? 'single_cam' : 'translation',
  pattern_cam: kind === 'step' ? 'FP2' : null });
const GIVEN = {
  segments: [seg('tilt_md', 1, 40, 'flat', 0, 0.1), seg('tilt_md', 41, 90, 'up', 0.1, 3.0), seg('tilt_md', 91, 120, 'flat', 3.0, 3.0),
    seg('tilt_cd', 1, 120, 'flat', 0, 0), seg('scale', 1, 120, 'flat', 0, 0), seg('twist', 1, 120, 'flat', 0, 0),
    seg('zigzag', 1, 120, 'flat', 0, 0), seg('jitter', 1, 120, 'flat', 0, 0)],
  events: [ev(41, 'kink'), ev(91, 'step'), ev(70, 'spike')],
};

test('off by default; [분석 표시] shows the points, the slider ticks and the segment lines; [ ] and a click move the layer', async ({ page }) => {
  const problems = watch(page);
  await page.route('**/results**', async (r) => {  // K1: the bundle, with these segments and events (decisive layers: decisive.spec)
    const real = await (await r.fetch()).json();
    await r.fulfill({ json: { ...real, ...GIVEN, decisive: [] } });
  });
  await page.goto(`${BAR}?layer=20`);
  const rail = page.getByTestId('event-rail');
  await expect(rail).toHaveAttribute('data-on', '0');
  await expect(rail.getByTestId('rail-event')).toHaveCount(0);
  await expect(page.getByTestId('analysis-toggle')).toHaveText(/^분석 표시 \(사건 2( · 결정 층 [0-9]+)?\)$/);
  await page.getByTestId('analysis-toggle').click();
  await expect(rail).toHaveAttribute('data-on', '1');
  await expect(rail.locator('[data-testid="rail-event"][data-kind="kink"]')).toHaveCount(1);
  await expect(rail.locator('[data-testid="rail-event"][data-kind="step"]')).toHaveCount(1);
  await expect(rail.locator('[data-testid="rail-event"][data-kind="spike"]')).toHaveCount(1);
  await expect(page.getByTestId('slider-ticks').locator('option')).toHaveCount(2);
  await expect(page.getByTestId('profile-tx')).toHaveAttribute('data-seg-lines', '1');
  await page.locator('body').press(']');
  await expect(page).toHaveURL(/layer=41(&|$)/);
  await page.locator('body').press(']');
  await expect(page).toHaveURL(/layer=91(&|$)/);
  await page.locator('body').press('[');
  await expect(page).toHaveURL(/layer=41(&|$)/);
  await rail.locator('[data-testid="rail-event"][data-kind="step"]').dispatchEvent('click');
  await expect(page).toHaveURL(/layer=91(&|$)/);
  await page.getByTestId('analysis-toggle').click();
  await expect(page.getByTestId('profile-tx')).not.toHaveAttribute('data-seg-lines', '1');
  expect(problems).toEqual([]);
});

test('from ③ (events=1) the analysis display is on; the stored segments are served for the file bar too', async ({ page, request }) => {
  await page.goto(`${BAR}?layer=60&events=1`);
  await expect(page.getByTestId('event-rail')).toHaveAttribute('data-on', '1');
  const ds = ((await (await request.get('/api/datasets')).json()) as { id: string; name: string }[]).find((d) => d.name === 'e2e')!.id;
  const r = await (await request.get(`/api/bars/u/${encodeURIComponent('E2E|P1|20261023T080000|Bar1|S1')}/segments?dataset=${ds}`)).json();
  expect(new Set(r.segments.map((s: { metric: string }) => s.metric))).toEqual(new Set(['tilt_md', 'tilt_cd', 'scale', 'twist', 'zigzag', 'jitter']));
});
