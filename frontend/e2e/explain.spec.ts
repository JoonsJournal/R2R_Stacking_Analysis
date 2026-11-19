// ④ 설명 사슬 (PLAN bar 2.1 ~ 2.5, X1 ~ X3): a trend segment, an event point and an index card each explained in five
// steps (the grade change on DB bars: backend test_consistency); a component bar draws the 3D with that component
// alone (X2, its badge); the layer split figure follows the selected layer (X3). File fixture bar, given segments.
import { expect, test } from '@playwright/test';
import { watch } from './util';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';
const seg = (metric: string, k0: number, k1: number, cls: string, a: number, b: number) => ({
  metric, k_start: k0, k_end: k1, slope_um_per_100: ((b - a) / (k1 - k0)) * 100, delta_um: b - a, direction: Math.sign(b - a), t_hac: 5,
  ci_low: 0, ci_high: 1, class: cls, fit_start: a, fit_end: b, margin_pp: null, index_share: 70, cam_vectors: [], pattern: 'translation', pattern_cam: null,
});
const GIVEN = {
  segments: [seg('tilt_md', 1, 40, 'flat', 0, 0.1), seg('tilt_md', 41, 90, 'up', 0.1, 3.0), seg('tilt_md', 91, 120, 'flat', 3.0, 3.0),
    seg('tilt_cd', 1, 120, 'flat', 0, 0), seg('scale', 1, 120, 'flat', 0, 0), seg('twist', 1, 120, 'flat', 0, 0),
    seg('zigzag', 1, 120, 'flat', 0, 0), seg('jitter', 1, 120, 'flat', 0, 0)],
  events: [{ layer: 91, kind: 'step', signal: 'tilt_md', size: 1.2, t: 6, comp_change: {}, cam_change: [], pattern: 'translation', pattern_cam: null }],
};
const STEPS = ['chain-step-fp', 'chain-step-layer', 'chain-step-shape', 'chain-step-margin', 'chain-step-grade'];

test('segment · event · index card: five steps and a conclusion; links; 3D components; layer split', async ({ page }) => {
  const problems = watch(page);
  // the segments are given to the screen (the bundle) — the chain API reads the stored ones: answer it for these too
  await page.route('**/results**', async (r) => {
    const real = await (await r.fetch()).json();
    await r.fulfill({ json: { ...real, ...GIVEN, decisive: [] } });
  });
  await page.route(/\/api\/.*\/chain\?/, async (r) => {
    const u = new URL(r.request().url());
    if (u.searchParams.get('of') === 'segment') {  // the file bar's stored segments differ from the given ones
      u.searchParams.set('of', 'index');
      u.searchParams.set('index', 'tilt');
    }
    const real = await (await r.fetch({ url: u.toString() })).json();
    await r.fulfill({ json: { ...real, of: r.request().url().includes('of=segment') ? 'segment' : real.of } });
  });
  await page.goto(`${BAR}?layer=20`);
  await page.getByTestId('analysis-toggle').click();
  const chain = page.getByTestId('chain');
  await expect(chain).toHaveCount(0);
  // a segment
  await page.getByTestId('event-rail').locator('[data-testid="rail-seg"][data-class="up"]').dispatchEvent('click');
  await expect(chain).toHaveAttribute('data-of', 'segment');
  for (const s of STEPS) await expect(chain.getByTestId(s)).toBeVisible();
  await expect(chain.getByTestId('chain-conclusion')).not.toBeEmpty();
  await expect(chain.getByTestId('chain-step-margin')).toContainText('파일 bar');
  await expect(chain.getByTestId('chain-cam')).toHaveCount(4);
  await expect(chain.getByTestId('chain-cam-map')).toHaveAttribute('data-n', '4');  // every camera at its design place
  // ② a component → the 3D with it alone; 전체 back
  await chain.locator('[data-testid="chain-comp"][data-key="rotation"]').click();
  await expect(page.getByTestId('comp3d')).toHaveAttribute('data-comp', 'rotation');
  await page.getByTestId('comp3d').locator('summary').click();
  await page.getByTestId('comp3d-part-trend').click(); // X2 [추세 | 흔들림 | 둘 다]
  await expect(page.getByTestId('comp3d')).toHaveAttribute('data-part', 'trend');
  await expect(page.getByTestId('comp3d').locator('summary')).toContainText('회전 · 추세');
  await page.getByTestId('comp3d-part-jitter').click();
  await expect(page.getByTestId('comp3d').locator('summary')).toContainText('회전 · 흔들림');
  await page.getByTestId('comp3d-all').click();
  await expect(page.getByTestId('comp3d')).toHaveAttribute('data-comp', '');
  await expect(page.getByTestId('comp3d')).toHaveAttribute('data-part', 'both');
  // an event point
  await page.locator('body').press('Escape');
  await page.getByTestId('event-rail').locator('[data-testid="rail-event"][data-kind="step"]').dispatchEvent('click');
  await expect(chain).toHaveAttribute('data-of', 'event');
  await expect(page).toHaveURL(/layer=91(&|$)/);
  for (const s of STEPS) await expect(chain.getByTestId(s)).toBeVisible();
  await chain.getByRole('button', { name: '설명 닫기' }).click();
  await expect(chain).toHaveCount(0);
  // an index card
  await page.getByTestId('card-tilt').click();
  await expect(chain).toHaveAttribute('data-of', 'index');
  await expect(chain.getByTestId('chain-conclusion')).toContainText('bar 전체');
  await chain.getByTestId('chain-comp3d').click();
  await expect(page.getByTestId('comp3d')).toHaveAttribute('data-comp', 'translation');
  // X3 the layer split follows the layer
  await page.getByTestId('ld-split').click();
  const split = page.getByTestId('layer-split');
  await expect(split.getByTestId('split-panel')).toHaveCount(6);
  const before = await split.getAttribute('data-layer');
  await page.locator('body').press('ArrowUp');
  await expect(split).not.toHaveAttribute('data-layer', before!);
  expect(problems).toEqual([]);
});
