// ③ Datum 추세 (PLAN roll 3, D-1 ~ D-3 · C2): the tab beside the run chart — component and quality charts in bar order,
// the conclusion, the footprint playback, the scatter with its index choice; a bar → the balloon → the run chart at
// 1~20층 around that bar, and back with [Datum 추세에서 보기]; Shift+click = the cameras' Datum move between two bars.
// Values: backend test_datumtrend. File fixture.
import { expect, test } from '@playwright/test';
import { watch } from './util';

test('Datum trend tab: charts, conclusion, footprint, scatter, both ways to the run chart, camera map', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?tab=datum');
  const dt = page.getByTestId('datum-trend');
  await expect(dt).toBeVisible();
  const n = Number(await dt.getAttribute('data-bars'));
  expect(n).toBeGreaterThan(1);
  await expect(dt.getByTestId('datum-chart-translation_md').getByTestId('datum-pt')).toHaveCount(n);
  await expect(dt.getByTestId('datum-q-sigma_um')).toBeVisible();
  await expect(dt.getByTestId('datum-conclusion')).not.toBeEmpty();
  await expect(dt.getByTestId('datum-conclusion-frag')).toHaveCount(3); // G9: D1 · D2 · D3
  // ③ 롤 요약: the rolls' one-line conclusion (G9 L rules), a fragment with a tab link opens that tab
  await expect(page.getByTestId('roll-conclusion-frag').first()).toBeVisible();
  // fix 14 · 16: the footprint scaled to its moves (never ×0); min · max with the unit on the small charts
  await expect(dt.getByTestId('datum-footprint-scale')).not.toContainText('×0 ');
  await expect(dt.getByTestId('datum-chart-translation_md').getByTestId('datum-spark-axis')).toContainText('µm');
  // footprint playback
  await dt.getByTestId('datum-play').click();
  await expect(dt.getByTestId('datum-footprint')).not.toHaveAttribute('data-cur', '');
  await dt.getByTestId('datum-play').click();
  // scatter: the index choice changes the correlation line
  await dt.getByTestId('datum-scatter-y').selectOption('tilt_um_per_layer');
  await expect(dt.getByTestId('datum-rho')).toContainText('순위 상관');
  // a bar → the balloon; Shift+click another → the camera map
  const pts = dt.getByTestId('datum-chart-translation_md').getByTestId('datum-pt');
  await pts.nth(0).dispatchEvent('click');
  await expect(dt.getByTestId('datum-balloon')).toBeVisible();
  await expect(page).toHaveURL(/sel=/);
  await pts.nth(n - 1).dispatchEvent('click', { shiftKey: true });
  await expect(dt.getByTestId('datum-map')).toContainText('카메라 Datum 이동');
  await expect(dt.getByTestId('datum-map')).toContainText('모양');
  // → the run chart at 1~20층 around that bar; and back
  await pts.nth(1).dispatchEvent('click');
  await dt.getByTestId('datum-to-fp').click();
  await expect(page.getByTestId('tab-fprun')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('fprun-chip-stitch')).toContainText('1~20층');
  await expect(page.getByTestId('fprun-chip-zoom')).toBeVisible();
  await page.getByTestId('fprun-to-datum').click();
  await expect(page.getByTestId('tab-datum')).toHaveAttribute('aria-selected', 'true');
  expect(problems).toEqual([]);
});

test('C2: the matrix carries the event dots count (restart · camera OFF)', async ({ page }) => {
  await page.goto('/roll/E2E');
  const canvas = page.getByTestId('mx-main');
  await expect(canvas).toHaveAttribute('data-event-dots', /^\d+$/);
});
