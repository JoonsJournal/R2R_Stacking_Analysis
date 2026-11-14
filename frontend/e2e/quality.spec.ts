// Grade quality as the default view (PLAN H3 · H4 · H5 · H6 · H7 · H10 · H12). The file fixture has no GRADE,
// so the timeline / matrix responses are given grades here (the server side is checked in test_quality /
// test_consistency on the seeded DB): ② stripes per bar, the equipment distribution and the C-or-worse
// sort by default, ③ final grade by default with the layer-grade band, the one legend, the one-time notice,
// an earlier choice remembered, the shape indices as before; rc3: ② [최종 등급 | 층 등급 띠] (H13), [B | C] (H14),
// 경사 MD·CD 성분 (H15).
import { expect, type Page, test } from '@playwright/test';
import { watch, heatmapFirst } from './util';

heatmapFirst();

const GR = ['A', 'B', 'C', 'D', null] as const;
type G = 'A' | 'B' | 'C' | 'D' | 'E';
const dist = (gs: (G | null)[]) => {
  const have = gs.filter((g): g is G => g != null);
  const counts = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  have.forEach((g) => { counts[g]++; });
  const n = have.length;
  const sh = (c: number) => (n ? c / n : null);
  return { n, n_none: gs.length - n, n_ng: 0, counts, shares: { A: sh(counts.A), B: sh(counts.B), C: sh(counts.C), D: sh(counts.D), E: sh(counts.E) },
    p_le_c: sh(counts.C + counts.D + counts.E), p_d: sh(counts.D), p_a: sh(counts.A), score: 70 };
};

async function grades(page: Page) {
  await page.route('**/api/timeline**', async (route) => {
    const res = await route.fetch().catch(() => null); // a request the app dropped (dataset switch) — let it go
    if (!res) return route.abort().catch(() => {});
    const body = await res.json();
    for (const e of body.equipments) {
      const all: (G | null)[] = [];
      for (const r of e.rolls) {
        r.grades = r.bars.map((_: unknown, i: number) => GR[i % GR.length]);
        r.bands = r.grades.map((g: G | null) => (g == null ? null : g === 'A' ? [[0, 'A']] : [[0, 'A'], [0.5, g]]));
        r.grade_dist = dist(r.grades);
        all.push(...r.grades);
      }
      e.grade_dist = dist(all);
      e.le_c = e.grade_dist.p_le_c;
      e.le_b = e.grade_dist.p_le_b;
    }
    await route.fulfill({ json: body });
  });
  await page.route(/\/api\/equipments\/[^/]+\/matrix/, async (route) => {
    const res = await route.fetch().catch(() => null);
    if (!res) return route.abort().catch(() => {});
    const body = await res.json();
    if (body.kind === 'grade') {
      const n = body.cells.uid.length;
      body.cells.final_grade = Array.from({ length: n }, (_, i) => GR[i % GR.length]);
      body.cells.value = body.cells.final_grade.map((g: G | null) => (g ? 'ABCDE'.indexOf(g) + 1 : null));
      body.cells.grade_ratio = body.cells.final_grade.map((g: G | null) => (g ? [0.5, 0.3, 0.2, 0, 0] : null));
      body.rows.forEach((r: { grade_dist: unknown }, k: number) => {
        r.grade_dist = dist(body.cells.final_grade.filter((_: unknown, i: number) => body.cells.row[i] === k));
      });
    }
    await route.fulfill({ json: body });
  });
}

test('② default = final grade stripes, the equipment distribution, C-or-worse order, one legend', async ({ page }) => {
  const problems = watch(page);
  await grades(page);
  await page.goto('/equipment');
  await expect(page.locator('#tl-metric')).toHaveValue('final_grade');
  await expect(page.locator('#tl-sort')).toHaveValue('le_c');
  await expect(page).not.toHaveURL(/metric=|sort=/);
  await expect(page.getByTestId('grade-legend').first()).toContainText('A');
  await expect(page.getByTestId('grade-legend').first()).toContainText('값 없음');
  await expect(page.getByTestId('tl-row').first().getByTestId('grade-le-c')).toHaveText(/^C≤ \d+%$/);
  // zoomed in, every bar of a roll is its grade's colour; the merged colour below 2 px a bar
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: '확대' }).click();
  await expect(page.getByTestId('tl-stripes').first()).toBeVisible();
  const g = page.getByTestId('tl-stripes').first().locator('rect');
  expect(await g.count()).toBeGreaterThan(1);
  await expect(g.first()).toHaveAttribute('data-grade', 'A');
  await expect(g.first()).toHaveAttribute('fill', '#2E7D32');
  await page.getByTestId('tl-roll').first().hover();
  await expect(page.getByTestId('tl-tip')).toContainText('최종 등급 A');
  await page.getByRole('button', { name: '맞춤' }).click();
  // the shape group still gives the v0.5 colours (no stripes) and is remembered in this browser
  await page.locator('#tl-metric').selectOption('Tilt');
  await expect(page).toHaveURL(/metric=Tilt/);
  await expect(page.getByTestId('tl-stripes')).toHaveCount(0);
  await page.goto('/equipment');
  await expect(page.locator('#tl-metric')).toHaveValue('Tilt');
  await page.locator('#tl-metric').selectOption('final_grade');
  await expect(page).not.toHaveURL(/metric=/);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  expect(problems).toEqual([]);
});

test('the default-change notice shows once per browser', async ({ page }) => {
  await page.goto('/equipment');
  const chip = page.getByTestId('grade-notice');
  await expect(chip).toContainText('기본 색이 Grade 품질');
  await chip.getByRole('button', { name: '안내 닫기' }).click();
  await expect(chip).toHaveCount(0);
  await page.goto('/roll/E2E');
  await expect(page.locator('#metric')).toHaveValue('final_grade');
  await expect(page.getByTestId('grade-notice')).toHaveCount(0);
});

test('③ default = final grade, [최종 등급 | 층 등급 띠], the roll distribution in the summary, layer heatmap "층 등급"', async ({ page }) => {
  const problems = watch(page);
  await grades(page);
  await page.goto('/roll/E2E');
  await expect(page.locator('#metric')).toHaveValue('final_grade');
  await expect(page.locator('#metric optgroup')).toHaveCount(3);
  await expect(page.locator('#metric optgroup[label="품질"] option')).toHaveCount(8);
  await expect(page.locator('#metric optgroup[label="품질"] option').last()).toHaveText('최종 MARGIN');
  if ((await page.getByTestId('mx-legend-fold').getAttribute('open')) == null) await page.getByTestId('mx-legend-fold').locator('summary').click(); // fix 27: folded by default
  await expect(page.getByText('색 범례 — 최종 등급')).toBeVisible();
  const seg = page.getByTestId('cell-mode');
  await expect(seg.getByRole('button', { name: '최종 등급' })).toHaveClass(/on/);
  await seg.getByRole('button', { name: '층 등급 띠' }).click();
  await expect(page).toHaveURL(/cell=band/);
  await expect(page.getByTestId('sum-grade')).toContainText(/bar \d+ · A \d+/);
  await expect(page.getByTestId('sum-grade').getByTestId('grade-le-c')).toHaveText(/^C≤ \d+%$/);
  await expect(page.locator('#lhp option', { hasText: '층 등급' })).toHaveCount(1);
  // a shape index: as in v0.5 (sequential colours, no cell switch, its own legend)
  await page.locator('#metric').selectOption('Tilt');
  await expect(page).toHaveURL(/metric=Tilt/);
  await expect(page.getByTestId('cell-mode')).toHaveCount(0);
  await expect(page.getByText('색 범례 — 최종 등급')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  expect(problems).toEqual([]);
});

test('② 평균 최종 MARGIN and ③ 최종 MARGIN (rc1에서 빠진 지수)', async ({ page }) => {
  await page.goto('/equipment?metric=final_margin');
  await expect(page.locator('#tl-metric')).toHaveValue('final_margin');
  await expect(page.getByTestId('tl-legend')).toContainText('평균 최종 MARGIN');
  await page.goto('/roll/E2E?metric=final_margin');
  await expect(page.locator('#metric')).toHaveValue('final_margin');
});

test('H13 ② [최종 등급 | 층 등급 띠]: same key as ③, remembered; a bar turns at its grade change', async ({ page }) => {
  const problems = watch(page);
  await grades(page);
  await page.goto('/equipment');
  const seg = page.getByTestId('cell-mode');
  await expect(seg.getByRole('button', { name: '최종 등급' })).toHaveClass(/on/);
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: '확대' }).click();
  await seg.getByRole('button', { name: '층 등급 띠' }).click();
  await expect(page).toHaveURL(/cell=band/);
  const st = page.getByTestId('tl-stripes').first();
  await expect(st).toHaveAttribute('data-cell', 'band');
  const turned = st.locator('rect[data-band][data-from="0.5"]').first();
  await expect(turned).toHaveCount(1);
  await expect(page.getByTestId('tl-legend')).toContainText('층 등급 띠');
  // remembered in this browser and shared with ③
  await page.goto('/equipment');
  await expect(page.getByTestId('cell-mode').getByRole('button', { name: '층 등급 띠' })).toHaveClass(/on/);
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('cell-mode').getByRole('button', { name: '층 등급 띠' })).toHaveClass(/on/);
  await page.getByTestId('cell-mode').getByRole('button', { name: '최종 등급' }).click();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  expect(problems).toEqual([]);
});

test('H14 [B | C]: the sort, the equipment column and ③ summary follow; remembered', async ({ page }) => {
  const problems = watch(page);
  await grades(page);
  await page.goto('/equipment');
  await expect(page.locator('#tl-sort')).toHaveValue('le_c');
  await page.getByTestId('cut-mode').getByRole('button', { name: 'B', exact: true }).click();
  await expect(page).toHaveURL(/cut=B/);
  await expect(page.locator('#tl-sort')).toHaveValue('le_b');
  await expect(page.getByTestId('tl-row').first().getByTestId('grade-le-c')).toHaveText(/^B≤ \d+%$/);
  // the rows are in B-or-worse order
  const shares = await page.getByTestId('tl-row').getByTestId('grade-le-c').allTextContents();
  const v = shares.map((t) => Number(t.match(/(\d+)%/)![1]));
  expect([...v].sort((a, b) => b - a)).toEqual(v);
  await page.locator('#tl-metric').selectOption('le_c');
  await expect(page.getByTestId('tl-legend')).toContainText('B 이하 bar 비율');
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('sum-grade').getByTestId('grade-le-c')).toHaveText(/^B≤ \d+%$/);
  await page.goto('/equipment');
  await page.getByTestId('cut-mode').getByRole('button', { name: 'C', exact: true }).click();
  await expect(page).not.toHaveURL(/cut=/);
  await expect(page.locator('#tl-sort')).toHaveValue('le_c');
  await page.locator('#tl-metric').selectOption('final_grade');
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  expect(problems).toEqual([]);
});

test('H15 경사 MD·CD 성분: ② diverging roll means with the direction, ③ the same names', async ({ page }) => {
  await page.goto('/equipment?metric=Tilt_MD');
  await expect(page.locator('#tl-metric')).toHaveValue('Tilt_MD');
  await expect(page.getByTestId('tl-legend')).toContainText('경사 MD 성분 (Tilt MD)');
  await expect(page.getByTestId('tl-legend')).toContainText('발산');
  await page.getByTestId('tl-roll').first().hover();
  await expect(page.getByTestId('tl-tip')).toContainText(/경사 MD 성분 \(Tilt MD\) -?[\d.−-]+ µm\/100층 \([+−]MD 방향\)/);
  await page.goto('/roll/E2E?metric=Tilt_CD');
  await expect(page.locator('#metric')).toHaveValue('Tilt_CD');
  await expect(page.locator('#metric option:checked')).toHaveText('경사 CD 성분 (Tilt CD) ±');
  await page.goto('/equipment');
  await page.locator('#tl-metric').selectOption('final_grade');
});
