// Shared server, per-viewer choices (D1 §14): two browsers on two datasets, URL restore on reload,
// sidebar round trips keep the dataset and settings, and a failing / slow request shows an error
// with [다시 시도] instead of an endless "불러오는 중…". Fixture: scripts/e2e_fixture.py ('e2e' =
// default with E2E/P1, 'e2e-b' with E2F/P2).
import { type APIRequestContext, type Browser, expect, type Page, test } from '@playwright/test';
import { heatmapFirst } from './util';

heatmapFirst();

async function ids(request: APIRequestContext) {
  const list = await (await request.get('/api/datasets')).json() as { id: string; name: string; default: boolean }[];
  return { a: list.find((d) => d.name === 'e2e')!.id, b: list.find((d) => d.name === 'e2e-b')!.id };
}

async function viewer(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  return ctx.newPage();
}

test('two viewers: A switching dataset never changes what B sees', async ({ browser, request, baseURL }) => {
  const { a, b } = await ids(request);
  const pa = await viewer(browser, baseURL);
  const pb = await viewer(browser, baseURL);
  await pa.goto('/roll/E2E');
  await pb.goto('/roll/E2E');
  await expect(pa.locator('#ds')).toHaveValue(a); // first visit: the server default
  await expect(pb.locator('#ds')).toHaveValue(a);
  await pa.locator('#ds').selectOption(b);
  await expect(pa).toHaveURL(new RegExp(`dataset=${b}`));
  await expect(pa.locator('#eq')).toHaveValue('E2F');
  await pb.reload();
  await expect(pb.locator('#ds')).toHaveValue(a);
  await expect(pb.locator('#eq')).toHaveValue('E2E');
  await expect(pb.getByTestId('roll-summary-title')).toBeVisible();
  // A's choice survives its own reload and a fresh visit without ?dataset= (this browser remembers)
  await pa.reload();
  await expect(pa.locator('#eq')).toHaveValue('E2F');
  await pa.goto('/roll');
  await expect(pa).toHaveURL(new RegExp(`dataset=${b}`));
  await pa.context().close();
  await pb.context().close();
});

test('reload restores the roll view from the URL (dataset, model, metric, columns, rolls, tabs)', async ({ page, request }) => {
  const { a } = await ids(request);
  await page.goto(`/roll/E2E?dataset=${a}&product=P1&metric=Bow&col=cum&sort=mean&range=fixed&dim=0&rolls=R1,R2&hm_v=single&hm_m=odd`);
  const check = async () => {
    await expect(page.locator('#metric')).toHaveValue('Bow');
    await expect(page.locator('#col')).toHaveValue('cum');
    await expect(page.locator('#sort')).toHaveValue('mean');
    await expect(page.locator('#range')).toHaveValue('fixed');
    await expect(page.getByLabel('유의하지 않은 값 흐리게')).not.toBeChecked();
    await expect(page.getByTestId('roll-summary-title')).toContainText('R1');
    await expect(page.getByRole('group', { name: '보기 방식' }).getByRole('button', { name: '한 장씩' })).toHaveClass(/on/);
    await expect(page.getByRole('group', { name: '층 선택' }).getByRole('button', { name: '홀수층' })).toHaveClass(/on/);
  };
  await check();
  await page.reload();
  await check();
});

test('sidebar round trip keeps dataset, equipment, model and settings (client-side, no reload)', async ({ page, request }) => {
  const { a } = await ids(request);
  await page.goto(`/roll/E2E?dataset=${a}&product=P1&metric=Bow`);
  await expect(page.locator('#metric')).toHaveValue('Bow');
  await page.evaluate(() => { (window as unknown as { __mark: number }).__mark = 1; }); // gone on a full page load
  await page.getByRole('link', { name: /Bar 보기/ }).click();
  await expect(page).toHaveURL(/\/bar\//);
  await expect(page).toHaveURL(new RegExp(`dataset=${a}`));
  await page.getByRole('link', { name: /데이터 로드/ }).click();
  await expect(page).toHaveURL(new RegExp(`/data\\?.*dataset=${a}`));
  await page.getByRole('link', { name: /롤 보기/ }).click();
  await expect(page).toHaveURL(/\/roll\/E2E\?/);
  await expect(page.locator('#metric')).toHaveValue('Bow');
  await expect(page.locator('#ds')).toHaveValue(a);
  expect(await page.evaluate(() => (window as unknown as { __mark?: number }).__mark)).toBe(1);
});

test('a failing request shows status, path and request ID with [다시 시도]', async ({ page }) => {
  let fail = true;
  await page.route('**/api/equipments/E2E/bars**', (route) => (fail
    ? route.fulfill({ status: 500, contentType: 'application/json', headers: { 'X-Request-ID': 'e2e500abc' },
      body: JSON.stringify({ detail: '서버 오류', request_id: 'e2e500abc', path: '/equipments/E2E/bars' }) })
    : route.continue()));
  await page.goto('/roll/E2E');
  const box = page.getByTestId('load-error').first();
  await expect(box).toContainText('500');
  await expect(box).toContainText('/api/equipments/E2E/bars');
  await expect(box).toContainText('e2e500abc');
  fail = false;
  await box.getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByTestId('load-error')).toHaveCount(0);
  await expect(page.getByTestId('roll-summary-title')).toBeVisible();
});

test('a slow request waits with "계산 중 (n초)" and [취소] instead of failing; after a minute [계속 기다리기 | 취소] (PLAN P5)', async ({ page }) => {
  test.setTimeout(40_000);
  await page.clock.install();
  await page.route('**/api/equipments/E2E/matrix**', () => { /* never answered */ });
  await page.goto('/roll/E2E');
  await expect(page.getByText('롤 매트릭스를 불러오는 중…')).toBeVisible();
  await page.clock.fastForward(4_000);
  await expect(page.getByTestId('load-wait')).toContainText('계산 중');
  await expect(page.getByTestId('load-cancel')).toBeVisible(); // (RC7 1-1: a wait over 3 s can be cancelled)
  await page.clock.fastForward(12_000);  // past the old 10 s limit: still waiting, no error
  await expect(page.getByTestId('load-error')).toHaveCount(0);
  await expect(page.getByTestId('load-wait')).toBeVisible();
  await page.clock.fastForward(50_000);
  const ask = page.getByTestId('load-ask');
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: '계속 기다리기' }).click();
  await expect(ask).toHaveCount(0);
  await page.clock.fastForward(61_000);
  await page.getByTestId('load-ask').getByRole('button', { name: '취소' }).click();
  await expect(page.getByTestId('load-cancelled')).toContainText('취소했습니다'); // (검토 R5-3: a cancel is not "불러오기 실패")
  await expect(page.getByTestId('load-error')).toHaveCount(0);
  await page.unroute('**/api/equipments/E2E/matrix**');
  await page.getByTestId('load-cancelled').getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByTestId('load-cancelled')).toHaveCount(0);
  await expect(page.getByTestId('load-error')).toHaveCount(0);
});

test('a deleted or unknown dataset in the URL falls back with a notice', async ({ page, request }) => {
  const { a } = await ids(request);
  await page.goto('/roll/E2E?dataset=gone123');
  await expect(page.getByTestId('toast')).toContainText('gone123');
  await expect(page).toHaveURL(new RegExp(`dataset=${a}`));
  await expect(page.locator('#eq')).toHaveValue('E2E');
});
