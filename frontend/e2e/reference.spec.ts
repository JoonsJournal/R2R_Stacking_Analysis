// Calculation reference and moving-average window (D2 §2.1, per-viewer view settings): the selector
// shows [기존 | 1~N층 평균] with the rest under 고급, N defaults to all layers and is capped, the
// choice rides in the URL into the ② layer heatmap, and another viewer's choice — or the saved
// dataset default — never changes an open screen. Fixture: scripts/e2e_fixture.py (120 layers).
import { type APIRequestContext, type Browser, expect, type Page, test } from '@playwright/test';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';

async function dataset(request: APIRequestContext) {
  const list = await (await request.get('/api/datasets')).json() as { id: string; name: string }[];
  return list.find((d) => d.name === 'e2e')!.id;
}

async function fresh(browser: Browser, baseURL: string | undefined): Promise<Page> {
  return (await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } })).newPage();
}

const refGroup = (page: Page) => page.getByRole('group', { name: '계산 기준' });

test.afterEach(async ({ request }) => {
  await request.put(`/api/datasets/${await dataset(request)}/view_settings`, { data: {} });
});

test('기존 by default; 1~N층 평균 with N = all, typed N, N beyond the bar = all; 고급 holds the rest', async ({ page }) => {
  await page.goto(BAR);
  await expect(refGroup(page).getByRole('button', { name: '기존 (bar 중앙값 기준)' })).toHaveClass(/on/);
  await expect(refGroup(page).getByRole('button', { name: '기존 (bar 중앙값 기준)' })).toHaveAttribute('title', /기존 = 지금까지의 계산 방식/);
  await expect(page.getByTestId('cards-ref')).toHaveText('기준 = 기존 (bar 중앙값)');
  await expect(page.getByRole('button', { name: '측정값 그대로 (1층 기준)' })).toBeHidden(); // folded under 고급
  await refGroup(page).getByRole('button', { name: '1~N층 평균' }).click();
  await expect(page).toHaveURL(/ref=mean/);
  await expect(page.getByTestId('cards-ref')).toHaveText('기준 = 1~전체층 평균');
  const nBox = page.getByLabel('기준 N층');
  await expect(nBox).toHaveAttribute('placeholder', '120 (전체)');
  await nBox.fill('50');
  await nBox.press('Enter');
  await expect(page).toHaveURL(/n=50/);
  await expect(page.getByTestId('cards-ref')).toHaveText('기준 = 1~50층 평균');
  await expect(page.getByTestId('profile-ref')).toHaveText('기준 = 1~50층 평균');
  await nBox.fill('9999');
  await nBox.press('Enter');
  await expect(page.getByTestId('cards-ref')).toHaveText('기준 = 1~전체층 평균');
  await expect(nBox).toHaveValue('');
  await page.getByText('고급', { exact: true }).click();
  await page.getByRole('button', { name: '측정값 그대로 (1층 기준)' }).click();
  await expect(page.getByTestId('cards-ref')).toHaveText('기준 = 측정값 그대로 (지수는 1층 대비)');
  await page.reload();
  await expect(page.getByTestId('cards-ref')).toHaveText('기준 = 측정값 그대로 (지수는 1층 대비)');
  await expect(page.getByRole('group', { name: '고급 계산 기준' }).getByRole('button', { name: '측정값 그대로 (1층 기준)' })).toHaveClass(/on/);
});

test('the reference rides into the ② layer heatmap; the moving average N is odd 5–201', async ({ page }) => {
  await page.goto(BAR);
  await refGroup(page).getByRole('button', { name: '1~N층 평균' }).click();
  const ma = page.getByLabel('이동평균 N층');
  await ma.fill('40');
  await ma.press('Enter');
  await expect(ma).toHaveValue('41');
  await expect(page).toHaveURL(/ma=41/);
  await expect(page.getByText('41층 이동평균')).toBeVisible();
  await ma.fill('2');
  await ma.press('Enter');
  await expect(ma).toHaveValue('5');
  await ma.fill('999');
  await ma.press('Enter');
  await expect(ma).toHaveValue('201');
  await page.getByRole('button', { name: '② 롤 보기로' }).click();
  await expect(page).toHaveURL(/\/roll\/E2E\?.*ref=mean/);
  await expect(page.getByTestId('heatmap-ref')).toHaveText('기준 = 1~전체층 평균');
  await expect(refGroup(page).getByRole('button', { name: '1~N층 평균' })).toHaveClass(/on/);
  await refGroup(page).getByRole('button', { name: '기존 (bar 중앙값 기준)' }).click();
  await expect(page.getByTestId('heatmap-ref')).toHaveText('기준 = 기존 (bar 중앙값)');
});

test('two viewers: B changing the reference or saving the dataset default never changes A', async ({ browser, baseURL }) => {
  const a = await fresh(browser, baseURL);
  const b = await fresh(browser, baseURL);
  await a.goto(BAR);
  await b.goto(BAR);
  await expect(a.getByTestId('cards-ref')).toHaveText('기준 = 기존 (bar 중앙값)');
  await refGroup(b).getByRole('button', { name: '1~N층 평균' }).click();
  await expect(b.getByTestId('cards-ref')).toHaveText('기준 = 1~전체층 평균');
  await a.reload();
  await expect(a.getByTestId('cards-ref')).toHaveText('기준 = 기존 (bar 중앙값)'); // A's own choice (URL / browser)
  // B saves its setting as the dataset default — after a confirm that says it changes others' default
  await b.getByRole('button', { name: '이 설정을 데이터셋 기본값으로 저장' }).click();
  await expect(b.getByRole('dialog')).toContainText('다른 사용자의 기본값도 바뀝니다');
  await b.getByRole('dialog').getByRole('button', { name: '저장' }).click();
  await expect(b.getByTestId('toast')).toContainText('저장했습니다');
  await expect(a.getByTestId('cards-ref')).toHaveText('기준 = 기존 (bar 중앙값)'); // open screen unchanged
  await a.reload();
  await expect(a.getByTestId('cards-ref')).toHaveText('기준 = 기존 (bar 중앙값)'); // A has its own choice
  const c = await fresh(browser, baseURL); // a first-time viewer gets the dataset default
  await c.goto(BAR);
  await expect(c.getByTestId('cards-ref')).toHaveText('기준 = 1~전체층 평균');
  for (const p of [a, b, c]) await p.context().close();
});
