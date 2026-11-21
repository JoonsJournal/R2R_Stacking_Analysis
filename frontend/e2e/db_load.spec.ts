// ① DB load against the seeded test SQL Server (make db-up && make db-seed; skipped when it is not
// running): site status, catalogue, presets, preview, load with transfer progress → a site dataset.
import { expect, type Page, test } from '@playwright/test';
import { heatmapFirst } from './util';

heatmapFirst();

// a failing step must not leave its dataset behind as everybody's default
test.afterEach(async ({ request }) => {
  const list = (await (await request.get('/api/datasets')).json()) as { id: string; name: string }[];
  for (const d of list.filter((x) => x.name.startsWith('e2e-db-'))) await request.delete(`/api/datasets/${d.id}`);
});

async function dbOn(page: Page) {
  const r = await page.request.get('/api/sites');
  return ((await r.json()) as { sites: unknown[] }).sites.length > 0;
}

test('① DB: connection, filters, preview and a load into a new site dataset', async ({ page }) => {
  test.skip(!(await dbOn(page)), 'test SQL Server not running');
  test.setTimeout(120_000);
  await page.goto('/data');
  await expect(page.getByTestId('db-status')).toContainText('연결됨', { timeout: 15_000 });
  // the list = the hour before the newest row (seed: SEQ6 only) — the day is a background job
  await expect(page.getByRole('group', { name: '설비' })).toContainText('SEQ6');
  await expect(page.getByTestId('catalog-note')).toContainText('최근 1시간 (마지막 행');
  await page.getByRole('button', { name: '최근 1일로 넓히기' }).click();
  await expect(page.getByRole('group', { name: '설비' })).toContainText('SEQ5', { timeout: 30_000 });
  await expect(page.getByTestId('catalog-note')).toContainText('최근 1일');
  await expect(page.getByTestId('file-load')).not.toHaveAttribute('open', ''); // files are the secondary way, folded
  // presets (site local, 24-hour): −1w = 7 days ago 00:00:00 ~ yesterday 23:59:59, and the preview starts by itself
  await page.getByRole('group', { name: '기간 프리셋' }).getByRole('button', { name: '−1w' }).click();
  const [a, b] = [await page.getByLabel('조회 시작').inputValue(), await page.getByLabel('조회 끝').inputValue()];
  expect(a).toMatch(/^\d{4}-\d{2}-\d{2} 00:00:00$/);
  expect(b).toMatch(/^\d{4}-\d{2}-\d{2} 23:59:59$/);
  expect(Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86400_000)).toBe(6);
  await expect(page.getByTestId('db-preview')).toBeVisible();
  // 24-hour only: '오전 12:01' or an end before the start is stopped next to the box (no request sent)
  await page.getByLabel('조회 끝').fill('2026-11-03 오전 12:01');
  await expect(page.getByTestId('period-err')).toContainText('24시간');
  await page.getByLabel('조회 시작').fill('2026-11-03 08:00');
  await page.getByLabel('조회 끝').fill('2026-11-03 00:01');
  await expect(page.getByTestId('period-err')).toHaveText('끝 시각이 시작보다 앞입니다');
  await expect(page.getByRole('button', { name: '조회 미리보기' })).toBeDisabled();
  // the seeded period, SEQ4 + SEQ5, models containing "MODEL"
  await page.getByLabel('조회 시작').fill('2026-11-03T00:00');
  await page.getByLabel('조회 끝').fill('2026-11-03T23:59');
  await page.getByRole('group', { name: '설비' }).getByLabel('SEQ4').check();
  await page.getByRole('group', { name: '설비' }).getByLabel('SEQ5').check();
  await page.getByLabel('제품 모델 (부분 일치').fill('MODEL');
  await expect(page.getByTestId('db-load-go')).toHaveText('미리보기 후 로드'); // conditions changed: no plan
  await page.getByRole('button', { name: '조회 미리보기' }).click();
  await expect(page.getByTestId('db-preview')).toContainText(/행 · 롤 3 · 설비 2/);
  await expect(page.getByTestId('db-preview')).toContainText(/예상 약 \d+초/); // login + aggregation + rows ÷ rows/s
  // roll complete (advanced): the preview says how many more rows it reads than the time cut
  await page.getByText('고급 (시험 중').click();
  await page.getByLabel('롤 완결 (고급 · 시험 중)').check();
  await page.getByRole('button', { name: '조회 미리보기' }).click();
  await expect(page.getByTestId('rc-ratio')).toContainText(/시각으로 자르기 [\d,]+행 → 롤 완결 시 약 [\d,]+행 \([\d.]+배\)/);
  await page.getByLabel('시각으로 자르기 (권장)').check();
  await page.getByRole('button', { name: '조회 미리보기' }).click();
  await expect(page.getByTestId('db-preview')).toContainText(/행 · 롤 3 · 설비 2/); // roll starts: SEQ4 × 2, SEQ5 × 1
  await page.getByLabel('DB 데이터셋 이름').fill(`e2e-db-${Date.now()}`);
  // E6: after a preview the button loads with that result (no preview queries again); a change asks for a new preview
  await expect(page.getByTestId('db-load-go')).toHaveText('이 결과로 로드');
  await expect(page.getByTestId('db-load-go')).toHaveAttribute('data-plan', '1');
  await page.getByTestId('db-load-go').click();
  await expect(page.getByText('데이터 로드 — 완료')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByLabel('실시간 로그')).toContainText(/미리보기 재사용\(\d+분 전\)/);
  await page.getByRole('button', { name: '여기 머물기' }).click(); // the summary stays (else it moves on after 3 s)
  await expect(page.getByTestId('auto-move')).toContainText('설비 2대 → ②');
  await expect(page.getByText(/1\) DB 연결/)).toBeVisible();
  await expect(page.getByTestId('margin-check')).toContainText('GRADE 일치율 100.0%');
  // where the time went: the DB part and the analysis part, during and after the load
  await expect(page.getByTestId('time-split')).toHaveText(/^다운로드 [\d.]+초 \/ 분석 [\d.]+초$/);
  await expect(page.getByText(/소요 [\d.]+초 \(다운로드 [\d.]+초 \/ 분석 [\d.]+초\)/)).toBeVisible();
  await page.getByRole('button', { name: '지금 이동' }).click(); // two equipments → ②
  await expect(page).toHaveURL(/\/equipment\?dataset=/);
  await expect(page.getByTestId('toast')).toContainText('최근 로드');
  await expect(page.getByTestId('tl-roll')).toHaveCount(3); // SEQ4 × 2 (one began the evening before), SEQ5 × 1
  // ③ for rolls on two equipments: a folding section each; the first is open
  const rollsOn = page.getByTestId('tl-roll');
  for (let i = 0; i < 3; i++) await rollsOn.nth(i).click();
  await page.getByTestId('tl-open').click();
  await expect(page.getByTestId('pick-section')).toHaveCount(2);
  await expect(page.getByTestId('pick-section').first().getByTestId('mx-head')).toBeVisible();
  await expect(page.getByTestId('pick-section').nth(1).getByTestId('mx-head')).toHaveCount(0); // folded = not drawn
  await page.getByTestId('pick-section').nth(1).getByTestId('pick-toggle').click();
  await expect(page.getByTestId('pick-section').nth(1).getByTestId('mx-head')).toBeVisible();
  await expect(page.getByTestId('pick-section').first()).toContainText(/롤 \d · 평균 /);
  // one equipment in detail: the DB roll rule, ◀ ▶ between the equipments
  await page.getByTestId('pick-section').first().getByRole('button', { name: '이 설비만 자세히 →' }).click();
  await expect(page.getByTestId('roll-badge')).toHaveText('롤 구분 = DB(롤 코드·연속성)');
  await expect(page.getByTestId('roll-rule')).toContainText('bar 사이 180분 넘게 비면 새 롤');
  const first = await page.locator('#eq').inputValue();
  await expect(page.getByTestId('eq-prev')).toBeDisabled();
  await page.getByTestId('eq-next').click();
  await expect(page.locator('#eq')).not.toHaveValue(first);
  await expect(page.getByTestId('eq-next')).toBeDisabled(); // two equipments in this dataset
  await page.getByTestId('eq-prev').click();
  await expect(page.locator('#eq')).toHaveValue(first);
  // leave the shared fixture as it was: the default goes back to the previous one
  const id = new URL(page.url()).searchParams.get('dataset')!;
  expect((await page.request.delete(`/api/datasets/${id}`)).ok()).toBeTruthy();
});

test('① after a load: one equipment moves to ③ by itself, several to ② unless "항상 ③"; the summary stays in 최근 로드', async ({ page }) => {
  test.skip(!(await dbOn(page)), 'test SQL Server not running');
  test.setTimeout(150_000);
  await page.goto('/data');
  await expect(page.getByTestId('db-status')).toContainText('연결됨', { timeout: 15_000 });
  await page.getByLabel('조회 시작').fill('2026-11-03T00:00');
  await page.getByLabel('조회 끝').fill('2026-11-03T23:59');
  await page.getByRole('group', { name: '설비' }).getByLabel('SEQ5').check();
  await page.getByLabel('DB 데이터셋 이름').fill(`e2e-db-${Date.now()}`);
  await page.getByTestId('db-load-go').click();
  await expect(page.getByText('데이터 로드 — 완료')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId('auto-move')).toContainText(/\d초 뒤 ③ 롤 보기로 이동/);
  await expect(page).toHaveURL(/\/roll\/SEQ5\?/, { timeout: 10_000 }); // nobody clicked
  await expect(page.getByTestId('roll-lower')).toBeVisible(); // ③ after a load: the lower panels are there
  await expect(page.getByTestId('layer-heatmaps')).toBeVisible();
  await expect(page.getByText('데이터 로드 — 완료')).toHaveCount(0); // the modal closed
  // the summary is in ① 최근 로드 (newest first): counts, time split, warnings and details
  await page.getByRole('navigation', { name: '분석 단계' }).getByRole('link', { name: '데이터 로드' }).click();
  const row = page.getByTestId('recent-load').first();
  await expect(row).toContainText('DB test');
  await expect(row.getByTestId('recent-merge')).toHaveText(/^\d+ \/ 0 \/ 0$/);
  await expect(row).toContainText(/\(\d+\.\d초 \/ \d+\.\d초\)/);
  await row.click();
  await expect(page.getByTestId('recent-detail')).toContainText('설비 1대');
  await expect(page.getByTestId('recent-detail')).toContainText('마진율 재현');
  // several equipments with "항상 ③": ③
  // the form of this site comes back as it was left (this browser): period, equipments
  await expect(page.getByLabel('조회 시작')).toHaveValue('2026-11-03T00:00');
  await expect(page.getByLabel('조회 끝')).toHaveValue('2026-11-03T23:59');
  await expect(page.getByTestId('form-memo')).toBeVisible();
  await expect(page.getByRole('group', { name: '설비' }).getByLabel('SEQ5')).toBeChecked();
  // the same hour again comes from the server cache: nothing left to read from the DB
  await page.getByRole('button', { name: '조회 미리보기' }).click();
  await expect(page.getByTestId('cache-chip')).toHaveText('캐시 100% · DB 조회 필요 0행', { timeout: 20_000 });
  await expect(page.getByTestId('cache-status')).toContainText(/서버 캐시: 10분 조각 \d+개/);
  await page.getByRole('group', { name: '설비' }).getByLabel('SEQ4').check();
  await page.getByRole('combobox', { name: '추가할 데이터셋' }).selectOption('new'); // the default is now the one just loaded
  await page.getByLabel('DB 데이터셋 이름').fill(`e2e-db-${Date.now()}`);
  await page.getByTestId('db-load-go').click();
  await expect(page.getByText('데이터 로드 — 완료')).toBeVisible({ timeout: 90_000 });
  await page.getByRole('button', { name: '여기 머물기' }).click();
  await expect(page.getByTestId('auto-move')).toContainText('설비 2대 → ②');
  await expect(page.getByTestId('cache-summary')).toContainText(/기간의 [\d,]+행 = 캐시 [\d,]+행 \+ DB [\d,]+행/);
  await page.getByLabel('로드 후 항상 ③ 롤 보기').check();
  await page.getByRole('button', { name: '지금 이동' }).click();
  await expect(page).toHaveURL(/\/roll\//);
  // [다음 1시간 →]: start = the end + 1 s, end = start + 1 h − 1 s, and the preview starts
  await page.getByRole('navigation', { name: '분석 단계' }).getByRole('link', { name: '데이터 로드' }).click();
  await expect(page.getByTestId('db-status')).toContainText('연결됨', { timeout: 15_000 });
  await page.getByTestId('next-hour').click();
  await expect(page.getByLabel('조회 시작')).toHaveValue('2026-11-04 00:00:00');
  await expect(page.getByLabel('조회 끝')).toHaveValue('2026-11-04 00:59:59');
  await expect(page.getByTestId('db-preview')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('cut-note')).toHaveCount(0); // long before now − 20 min
});
