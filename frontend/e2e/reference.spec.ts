// Calculation reference and moving-average window (D2 §2.1, per-viewer view settings): one reference,
// the company Datum, with its N (even 4…100, default 20) — the selector holds the label and the N input
// only; rc3 links (?ref=median / mean / raw / early) open as the Datum; N rides in the URL into the ③ layer
// heatmap, and another viewer's choice — or the saved dataset default — never changes an open screen.
// Fixture: scripts/e2e_fixture.py (120 layers).
import { type APIRequestContext, type Browser, expect, type Page, test } from '@playwright/test';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';

async function dataset(request: APIRequestContext) {
  const list = await (await request.get('/api/datasets')).json() as { id: string; name: string }[];
  return list.find((d) => d.name === 'e2e')!.id;
}

async function fresh(browser: Browser, baseURL: string | undefined): Promise<Page> {
  return (await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } })).newPage();
}

const D20 = 'Datum: 처음 20층 홀짝 각각 평균';

test.afterEach(async ({ request }) => {
  await request.put(`/api/datasets/${await dataset(request)}/view_settings`, { data: {} });
});

test('the selector holds only the Datum label and its N; N is even 4…100; rc3 references open as the Datum', async ({ page }) => {
  await page.goto(BAR);
  const sel = page.getByTestId('ref-select');
  await expect(sel.getByTestId('datum-label')).toHaveText('Datum: 처음 N층 홀짝 각각 평균');
  // no 기존 / 회사 Datum / 고급 buttons any more: only the three coordinate modes (lib/coords)
  await expect(sel.getByRole('button')).toHaveText(['Datum 상대좌표', '실제 좌표', '둘 다']);
  await expect(sel.locator('input')).toHaveCount(1);
  await expect(sel.locator('details')).toHaveCount(0);
  await expect(page.getByTestId('cards-ref')).toHaveText(D20);
  const nBox = page.getByLabel('Datum N층');
  await expect(nBox).toHaveAttribute('placeholder', '20');
  await nBox.fill('40');
  await nBox.press('Enter');
  await expect(page).toHaveURL(/n=40/);
  await expect(page.getByTestId('cards-ref')).toHaveText('Datum: 처음 40층 홀짝 각각 평균');
  await expect(page.getByTestId('profile-ref')).toHaveText('Datum: 처음 40층 홀짝 각각 평균');
  for (const [typed, want] of [['7', '6'], ['2', '4'], ['9999', '100']]) {
    await nBox.fill(typed);
    await nBox.press('Enter');
    await expect(nBox).toHaveValue(want);
  }
  await nBox.fill('20');
  await nBox.press('Enter');
  await expect(nBox).toHaveValue(''); // the default
  await expect(page).not.toHaveURL(/n=/);
  for (const old of ['median', 'mean&n=50', 'raw', 'early&n=20']) {
    await page.goto(`${BAR}?ref=${old}`);
    await expect(page.getByTestId('cards-ref')).toHaveText(D20);
    await expect(page).not.toHaveURL(/ref=/);
  }
});

test('an rc3 browser setting ({ref: mean, n: 40}) opens as the Datum 20', async ({ page, request }) => {
  const ds = await dataset(request);
  await page.goto(BAR);
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ ref: 'mean', n: 40, ma: 31 })), `r2r.view.${ds}`);
  await page.reload();
  await expect(page.getByTestId('cards-ref')).toHaveText(D20);
});

test('N rides into the ③ layer heatmap; the moving average N is odd 5–201', async ({ page }) => {
  await page.goto(BAR);
  const nBox = page.getByLabel('Datum N층');
  await nBox.fill('30');
  await nBox.press('Enter');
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
  await page.getByRole('button', { name: '③ 롤 보기로' }).click();
  await expect(page).toHaveURL(/\/roll\/E2E\?.*n=30/);
  await expect(page.getByTestId('heatmap-ref')).toHaveText('Datum: 처음 30층 홀짝 각각 평균');
  await expect(page.getByLabel('Datum N층')).toHaveValue('30');
  await page.getByLabel('Datum N층').fill('');
  await page.getByLabel('Datum N층').press('Enter');
  await expect(page.getByTestId('heatmap-ref')).toHaveText(D20);
});

test('two viewers: B changing N or saving the dataset default never changes A', async ({ browser, baseURL }) => {
  const a = await fresh(browser, baseURL);
  const b = await fresh(browser, baseURL);
  await a.goto(BAR);
  await b.goto(BAR);
  await expect(a.getByTestId('cards-ref')).toHaveText(D20);
  await b.getByLabel('Datum N층').fill('40');
  await b.getByLabel('Datum N층').press('Enter');
  await expect(b.getByTestId('cards-ref')).toHaveText('Datum: 처음 40층 홀짝 각각 평균');
  await a.reload();
  await expect(a.getByTestId('cards-ref')).toHaveText(D20); // A's own choice (URL / browser)
  // B saves its setting as the dataset default — after a confirm that says it changes others' default
  await b.getByRole('button', { name: '이 설정을 데이터셋 기본값으로 저장' }).click();
  await expect(b.getByRole('dialog')).toContainText('다른 사용자의 기본값도 바뀝니다');
  await b.getByRole('dialog').getByRole('button', { name: '저장' }).click();
  await expect(b.getByTestId('toast')).toContainText('저장했습니다');
  await expect(a.getByTestId('cards-ref')).toHaveText(D20); // open screen unchanged
  await a.reload();
  await expect(a.getByTestId('cards-ref')).toHaveText(D20); // A has its own choice
  const c = await fresh(browser, baseURL); // a first-time viewer gets the dataset default
  await c.goto(BAR);
  await expect(c.getByTestId('cards-ref')).toHaveText('Datum: 처음 40층 홀짝 각각 평균');
  for (const p of [a, b, c]) await p.context().close();
});
