// ④ 맥락·신뢰도·결론 (PLAN K3 ~ K5, common 2.9 · 2.10): the header's badges (place in the roll, a pause, every flag),
// the index card's "평소 n배", the rail's ring on a recurring event, and [결론 ▾] — the rule table's fragments, each a
// link (a layer, a trend segment, the cause panel). The file fixture has too few bars for a baseline: the context
// is given here (its numbers: backend test_context).
import { expect, test } from '@playwright/test';
import { watch } from './util';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';
const seg = (metric: string, k0: number, k1: number, cls: string) => ({
  metric, k_start: k0, k_end: k1, slope_um_per_100: 2, delta_um: 2, direction: 1, t_hac: 5, ci_low: 0, ci_high: 1, class: cls,
  fit_start: 0, fit_end: 2, margin_pp: null, index_share: null, cam_vectors: [], pattern: 'translation', pattern_cam: null,
});
const CTX = {
  baseline: { tilt: { name: '경사 (Tilt)', unit: 'µm/층', value: 0.05, median: 0.02, q1: 0.01, q3: 0.03, ratio: 2.5, percentile: 96, n: 40 } },
  stop: { position: 3, n_in_roll: 7, pause_before_min: 95, restarted: false, ng: false },
  recurring: [{ layer: 91, signal: 'tilt_md', kind: 'step', n_bars: 4, n_roll: 7, share: 0.57 }],
  change: null, datum: null, equipment: null,
  flags: [{ key: 'datum_uncertain', text: '기준 불확실', why: 'Datum 층 흔들림 2.4배', affects: '마진율·등급, 모든 지수', tone: 'caution' }],
};
const CONCL = {
  text: '', fragments: [
    { rule: 'R3', text: '경사 MD (Tilt MD) 41~90층 ▲', link: { segment: 'tilt_md:41-90' }, tone: null },
    { rule: 'R5', text: '91층 경사 MD 계단 — 이 롤 4개 bar 에서 반복', link: { view: 'roll', layer: 91 }, tone: null },
    { rule: 'R1', text: '60층 A→B', link: { layer: 60 }, tone: null },
    { rule: 'R9', text: '기준 불확실', link: { panel: 'datum' }, tone: 'caution' },
  ],
};

test('badges, the usual, the recurring ring and the conclusion links', async ({ page }) => {
  const problems = watch(page);
  await page.route(/\/api\/.*\/context\?/, (r) => r.fulfill({ json: { uid: 'x', ...CTX } }));
  await page.route(/\/api\/.*\/conclusion\?/, (r) => r.fulfill({ json: CONCL }));
  await page.route('**/results**', async (r) => {
    const real = await (await r.fetch()).json();
    await r.fulfill({ json: { ...real, segments: [seg('tilt_md', 1, 40, 'flat'), seg('tilt_md', 41, 90, 'up'), seg('tilt_md', 91, 120, 'flat')],
      events: [{ layer: 91, kind: 'step', signal: 'tilt_md', size: 1, t: 6, comp_change: {}, cam_change: [], pattern: 'translation', pattern_cam: null }], decisive: [] } });
  });
  await page.goto(`${BAR}?layer=20`);
  await expect(page.getByTestId('ctx-position')).toHaveText('7개 중 3번째');
  await expect(page.getByTestId('ctx-pause')).toHaveText('정지 95분 뒤');
  await expect(page.locator('[data-testid="ctx-flag"][data-key="datum_uncertain"]')).toHaveText('기준 불확실');
  await expect(page.getByTestId('card-tilt').getByTestId('card-usual')).toHaveText('평소 2.5배');
  await page.getByTestId('analysis-toggle').click();
  await expect(page.getByTestId('event-rail').getByTestId('rail-recurring')).toHaveCount(1);
  // rc4: the strip under the title shows 3 fragments, the 4th behind 더 보기 (the [결론 ▾] list has all)
  await expect(page.getByTestId('concl-strip-frag')).toHaveCount(3);
  await page.getByTestId('concl-more').click();
  await expect(page.getByTestId('concl-strip-frag')).toHaveCount(4);
  await page.getByTestId('concl-less').click();
  await expect(page.getByTestId('concl-strip-frag')).toHaveCount(3);
  // the conclusion: a segment link chooses it on the rail; a layer link selects the layer
  await page.getByTestId('concl-open').click();
  await expect(page.getByTestId('concl-frag')).toHaveCount(4);
  await page.locator('[data-testid="concl-frag"][data-rule="R3"]').click();
  await expect(page.getByTestId('layer-control')).toHaveAttribute('data-mode', 'range');
  await page.getByTestId('concl-open').click();
  await page.locator('[data-testid="concl-frag"][data-rule="R1"]').click();
  await expect(page).toHaveURL(/layer=60(&|$)/);
  expect(problems).toEqual([]);
});

test('the real context and conclusion answer for a file bar (no baseline: too few bars)', async ({ page }) => {
  const problems = watch(page);
  await page.goto(`${BAR}?layer=20`);
  await expect(page.getByTestId('ctx-position')).toBeVisible();
  const usual = page.getByTestId('card-tilt').getByTestId('card-usual'); // fix 24: 15 … 29 bars → faint "참고 n배", fewer → none
  if (await usual.count()) { await expect(usual).toHaveAttribute('data-few', '1'); await expect(usual).toContainText('참고'); }
  await page.getByTestId('concl-open').click();
  await expect(page.getByTestId('concl-frag').first()).toBeVisible();
  expect(problems).toEqual([]);
});
