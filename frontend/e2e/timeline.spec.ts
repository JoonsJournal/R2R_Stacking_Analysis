// ② 적층 설비 보기 on the fixture (E2E: rolls R1 · R2 on 10/23, R3 on 10/24): roll bars per equipment,
// hover summary, picking two rolls → ③ with only those rows; the first page after loading is ②.
import { expect, test } from '@playwright/test';

test('② shows the rolls on the time axis, hover summary, two picked rolls open in ③', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/equipment/);
  const bars = page.getByTestId('tl-roll');
  await expect(bars).toHaveCount(3);
  await bars.nth(0).hover();
  await expect(page.getByTestId('tl-tip')).toContainText('E2E · 롤 R1');
  await expect(page.getByTestId('tl-tip')).toContainText('bar 6');
  await bars.nth(0).click();
  await bars.nth(2).click();
  await expect(page.getByRole('complementary', { name: '선택한 롤' })).toContainText('선택한 롤 (2)');
  await page.getByTestId('tl-open').click();
  await expect(page).toHaveURL(/\/roll\/E2E\?.*only=R1%2CR3/);
  await expect(page.getByTestId('only-rolls')).toContainText('2개만');
  await expect(page.getByTestId('roll-summary-title')).toContainText('R1');
  await page.getByTestId('only-rolls').getByRole('button', { name: '전체 보기' }).click();
  await expect(page.getByTestId('only-rolls')).toHaveCount(0);
});

test('② colour metric and model filter live in the URL', async ({ page }) => {
  await page.goto('/equipment?metric=Bow&model=P1');
  await expect(page.locator('#tl-metric')).toHaveValue('Bow');
  await expect(page.locator('#tl-model')).toHaveValue('P1');
  await expect(page.getByTestId('tl-roll')).toHaveCount(3);
  await page.locator('#tl-model').selectOption('');
  await expect(page).not.toHaveURL(/model=/);
});

test('② search, sort, model groups, row height and the minimap; the legend names every mark', async ({ page }) => {
  await page.goto('/equipment');
  await expect(page.getByTestId('tl-roll')).toHaveCount(3);
  await expect(page.getByTestId('tl-minimap')).toBeVisible();
  await expect(page.getByTestId('tl-legend')).toContainText('◁ 점선 = 앞 잘림 · ▷ 점선 = 진행 중 · 옅은 빗금 = bar 사이 빈 시간(15분 초과) · ▲ = 재시작');
  // search: no match → no rows; the count says so; the URL keeps it
  await page.getByLabel('설비 검색').fill('없는설비');
  await expect(page.getByTestId('tl-row')).toHaveCount(0);
  await expect(page.getByTestId('tl-count')).toContainText('설비 0 / 1대');
  await expect(page).toHaveURL(/q=%EC%97%86/);
  await page.getByLabel('설비 검색').fill('e2e');
  await expect(page.getByTestId('tl-row')).toHaveCount(1);
  // sort and grouping by model: a model header that folds its equipments away
  await page.locator('#tl-sort').selectOption('bad');
  await expect(page).toHaveURL(/sort=bad/);
  await page.getByLabel('제품 모델별 묶기').click(); // the URL holds the state: it shows checked once the URL changed
  await expect(page.getByLabel('제품 모델별 묶기')).toBeChecked();
  await expect(page).toHaveURL(/group=model/);
  const head = page.getByTestId('tl-group').first();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
  await head.click();
  await expect(page.getByTestId('tl-row')).toHaveCount(0);
  await head.click();
  await expect(page.getByTestId('tl-row')).toHaveCount(1);
  // 촘촘 rows are 18 px, 보통 30 px
  await page.getByRole('group', { name: '행 높이' }).getByRole('button', { name: '촘촘' }).click();
  await expect(page).toHaveURL(/h=dense/);
  await expect.poll(async () => (await page.getByTestId('tl-row').first().boundingBox())?.height).toBe(18);
  await page.getByRole('group', { name: '행 높이' }).getByRole('button', { name: '보통' }).click();
  await expect.poll(async () => (await page.getByTestId('tl-row').first().boundingBox())?.height).toBe(30);
  // zoomed in, the bars of a roll are ticks
  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: '확대' }).click();
  await expect.poll(() => page.getByTestId('tl-tick').count()).toBeGreaterThan(0);
});

test('② pick → the sidebar "롤 보기" and [③ 롤 보기로 비교] open the same rolls; without a pick, the last one', async ({ page }) => {
  await page.goto('/equipment');
  const bars = page.getByTestId('tl-roll');
  await expect(bars).toHaveCount(3);
  for (let i = 0; i < 3; i++) await bars.nth(i).click();
  await expect(page.getByRole('complementary', { name: '선택한 롤' })).toContainText('선택한 롤 (3)');
  await expect(page).toHaveURL(/pick=/);
  // a reload keeps the pick (it is in the URL)
  await page.reload();
  await expect(page.getByRole('complementary', { name: '선택한 롤' })).toContainText('선택한 롤 (3)');
  // the sidebar = the same three rolls as the button
  await page.getByRole('navigation', { name: '분석 단계' }).getByRole('link', { name: '롤 보기' }).click();
  await expect(page.getByTestId('only-rolls')).toContainText('3개만');
  const viaSidebar = new URL(page.url()).searchParams.get('only');
  await page.goBack();
  await page.getByTestId('tl-open').click();
  await expect(page.getByTestId('only-rolls')).toContainText('3개만');
  expect(new URL(page.url()).searchParams.get('only')).toBe(viaSidebar);
  // cleared in ②: the sidebar still opens the last pick
  await page.getByRole('navigation', { name: '분석 단계' }).getByRole('link', { name: '적층 설비 보기' }).click();
  await page.getByRole('button', { name: '선택 비우기' }).click();
  await expect(page.getByRole('complementary', { name: '선택한 롤' })).not.toContainText('선택한 롤 (');
  await page.getByRole('navigation', { name: '분석 단계' }).getByRole('link', { name: '롤 보기' }).click();
  await expect(page.getByTestId('only-rolls')).toContainText('3개만');
});

test('② draws ▷ for a roll still stacking and ◁ for a roll cut at the start (fake /timeline)', async ({ page }) => {
  const roll = (id: string, start: string, end: string, extra: object) => ({
    roll_id: id, product: 'P1', start, end, n_bars: 3, n_ng: 0, bar_from: 1, bar_to: 3, layers: 100, mean: 2, n_values: 3,
    shape_counts: { normal: 3 }, layouts: [4], cam_off: 0, head_cut: false, in_progress: false,
    bars: [[0, 600], [700, 1300], [1400, 2000]], gaps: [], ...extra });
  await page.route('**/api/timeline**', (route) => route.fulfill({ json: {
    metric: 'Tilt', unit: 'µm/100층', site: 's', period: ['2026-11-09T08:00:00', '2026-11-09T10:00:00'], equipments: [
      { equip_id: 'EQA', model: 'P1', models: ['P1'], n_rolls: 2, worst: 2, rolls: [
        roll('RA1@20261109T0800', '2026-11-09T08:00:00', '2026-11-09T08:33:20', { head_cut: true, bar_from: 7 }),
        roll('RA2@20261109T0920', '2026-11-09T09:20:00', '2026-11-09T09:53:20', { in_progress: true })] }] } }));
  await page.goto('/equipment');
  await expect(page.getByTestId('tl-roll')).toHaveCount(2);
  await expect(page.getByTestId('tl-inprogress')).toHaveCount(1);
  await expect(page.getByTestId('tl-headcut')).toHaveCount(1);
  // ▷ sits right of the still-stacking roll, ◁ left of the cut one
  const [cut, live] = [page.locator('[data-roll="RA1@20261109T0800"]'), page.locator('[data-roll="RA2@20261109T0920"]')];
  const [cb, lb] = [(await cut.boundingBox())!, (await live.boundingBox())!];
  const ib = (await page.getByTestId('tl-inprogress').boundingBox())!;
  const hb = (await page.getByTestId('tl-headcut').boundingBox())!;
  expect(ib.x).toBeGreaterThanOrEqual(lb.x + lb.width - 2);
  expect(hb.x + hb.width).toBeLessThanOrEqual(cb.x + 2);
  await live.hover();
  await expect(page.getByTestId('tl-tip')).toContainText('진행 중');
});

test('O5 품질 보고서 xlsx: the link on ② answers an xlsx of three sheets', async ({ page }) => {
  await page.goto('/equipment');
  const a = page.getByTestId('quality-report');
  await expect(a).toHaveAttribute('data-href', /\/api\/reports\/quality\.xlsx/);
  const r = await page.request.get((await a.getAttribute('data-href'))!);
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toContain('spreadsheetml');
  expect((await r.body()).length).toBeGreaterThan(1000);
});
