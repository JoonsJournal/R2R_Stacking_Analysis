// ④ rc4 0-1: 결정 층 ◆ (PLAN B5) on the event rail and the slider with [분석 표시]; an index card's conclusion
// (B9) — a click on the card, its layers to jump to; the profiles' back-extrapolated line over layers 1…20 (F5).
// The numbers: backend test_decisive (engine and API). File fixture bar (120 layers).
import { expect, test } from '@playwright/test';
import { watch } from './util';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';

test('decisive layers ◆ with the analysis display, a card conclusion with its layers, the dotted back line', async ({ page }) => {
  const problems = watch(page);
  await page.route('**/results**', async (r) => {  // K1: the bundle without trend events (only the decisive layers)
    const real = await (await r.fetch()).json();
    await r.fulfill({ json: { ...real, segments: [], events: [] } });
  });
  await page.goto(`${BAR}?layer=60`);
  const rail = page.getByTestId('event-rail');
  await expect(rail.getByTestId('rail-decisive')).toHaveCount(0); // off by default
  await page.getByTestId('analysis-toggle').click();
  const marks = rail.getByTestId('rail-decisive');
  await expect(marks.first()).toBeVisible();
  const n = await marks.count();
  await expect(page.getByTestId('slider-ticks').locator('option')).toHaveCount(n);
  const layer = await marks.first().getAttribute('data-layer');
  await marks.first().click();
  await expect(page).toHaveURL(new RegExp(`layer=${layer}(&|$)`));
  // B9: the overlap card → its conclusion; a layer chip moves the layer
  await page.getByTestId('card-overlap').click();
  const story = page.getByTestId('index-story');
  await expect(story.getByTestId('index-story-sentence')).toContainText('교집합의 변을 만든 층');
  const chip = story.getByTestId('story-strip-dec').first(); // (rc10 #30: the layers on the strip first — the chips behind '자세히')
  const to = (await chip.getAttribute('data-layer'))!;
  await chip.click();
  await expect(page).toHaveURL(new RegExp(`layer=${to}(&|$)`));
  await page.getByTestId('card-overlap').click(); // again: closed
  await expect(story).toHaveCount(0);
  // F5: t_x · t_y carry the back-extrapolated line (relative coordinates)
  await expect(page.getByTestId('profile-tx')).toHaveAttribute('data-back-line', '1');
  await expect(page.getByTestId('profile-ty')).toHaveAttribute('data-back-line', '1');
  expect(problems).toEqual([]);
});

test('B7 상면 겹침: the intersection with its edges; an edge selects the layer that makes it', async ({ page }) => {
  await page.goto('/bar/u/E2E|P1|20261023T080000|Bar1|S1?layer=30');
  await expect(page.getByTestId('bar-pos')).toBeVisible();
  const fold = page.locator('details.fold').filter({ hasText: '상세 지수 · 상면 겹침' });
  if ((await fold.getAttribute('open')) == null) await fold.locator('summary').first().click();
  await page.getByTestId('overlap-view').locator('summary').click();
  const edge = page.getByTestId('overlap-edge').first();
  await expect(edge).toBeVisible();
  const layer = await edge.getAttribute('data-layer');
  await edge.dispatchEvent('click');
  await expect(page.getByTestId('overlap-edge').first()).toHaveAttribute('stroke-width', '4');
  await expect(page.getByTestId('overlap-body')).toContainText(`${layer}`);
});
