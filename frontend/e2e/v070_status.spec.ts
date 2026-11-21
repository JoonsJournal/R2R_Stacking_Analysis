// v0.7.0 G5 (docs/v070/V070_06 6장): the new frame's status line — ready · the jobs of this dataset (GET /jobs) with stage,
// n / total, time left, [취소]; several → "일 n개 ▴"; ended → "끝남" (3 s) / failed stays; value kind · when received; no DB line.
import { expect, test, type Page, type Route } from '@playwright/test';
import { settled, watch } from './util';

const snap = (id: string, o: Record<string, unknown> = {}) => ({ job_id: id, kind: 'compare', status: 'running', stage: 's1',
  stages: [{ key: 's1', label: '1 % 의 요약 줄', state: 'running', n: 3, total: 10, s: 1 }], n: 3, total: 10, fraction: 0.3, elapsed_s: 2, eta_s: 5, ...o });

async function fakeJobs(page: Page, list: () => unknown[], one: (id: string) => unknown, cancelled: string[] = []) {
  await page.route(/\/api\/jobs(\?|$)/, (r: Route) => r.request().method() === 'GET' ? r.fulfill({ json: list() }) : r.continue());
  await page.route(/\/api\/jobs\/[^/?]+\/cancel/, (r: Route) => { cancelled.push(r.request().url()); return r.fulfill({ json: {} }); });
  await page.route(/\/api\/jobs\/[^/?]+(\?|$)/, (r: Route) => { const id = /jobs\/([^/?]+)/.exec(r.request().url())![1]; return r.fulfill({ json: one(id) }); });
}

test('ready · value kind · when received; no DB round trip line in the new frame', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await expect(page.getByTestId('sl-ready')).toHaveText('준비됨');
  await expect(page.getByTestId('sl-when')).toContainText(/받은 때 \d\d-\d\d \d\d:\d\d/);
  await page.getByTestId('fprun-tools').click({ position: { x: 2, y: 2 } });
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '롤 분석' }).click();
  await page.locator('.ns-ribbon [data-cmd="chart.value.rel"]').click();
  await expect(page.getByTestId('sl-value')).toContainText('Datum 상대값');
  await expect(page.getByTestId('statusline')).not.toContainText('왕복');
  await expect(page.locator('.ns-status').getByTestId('statusbar')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('two jobs: the first with n / total and [취소], "일 2개 ▴" lists both; 취소 asks the server', async ({ page }) => {
  const cancelled: string[] = [];
  let running = [snap('a'), snap('b', { kind: 'more', stages: [{ key: 'x', label: '롤마다 큰 계산', state: 'running', n: null, total: null, s: 1 }], total: null, n: null, fraction: null, eta_s: null })];
  await fakeJobs(page, () => running, (id) => ({ ...snap(id), status: 'cancelled' }), cancelled);
  await page.goto('/equipment?shell=new');
  await settled(page);
  await expect(page.getByTestId('statusline')).toContainText('1 · 2 · 3 % 견주기 — 1 % 의 요약 줄');
  await expect(page.getByTestId('statusline')).toContainText('3 / 10');
  await page.getByTestId('sl-more').click();
  await expect(page.getByTestId('sl-list').getByTestId('sl-job')).toHaveCount(2);
  await expect(page.getByTestId('sl-list')).toContainText('더 계산 — 롤마다 큰 계산'); // (no total: no bar, the time so far)
  await page.getByTestId('sl-cancel').first().click();
  expect(cancelled.length).toBe(1);
  running = [];
  await expect(page.getByTestId('statusline')).toContainText('취소됨', { timeout: 5000 });
  await expect(page.getByTestId('sl-ready')).toBeVisible({ timeout: 6000 }); // (3 s later)
});

test('a failed job stays until 닫기', async ({ page }) => {
  let running = [snap('f')];
  await fakeJobs(page, () => running, (id) => ({ ...snap(id), status: 'failed', error: '서버 오류 — 시험' }));
  await page.goto('/equipment?shell=new');
  await settled(page);
  await expect(page.getByTestId('sl-job')).toHaveAttribute('data-state', 'running');
  running = [];
  await expect(page.getByTestId('sl-job')).toHaveAttribute('data-state', 'failed', { timeout: 5000 });
  await page.waitForTimeout(4000);
  await expect(page.getByTestId('sl-job')).toContainText('실패 — 서버 오류');
  await page.getByTestId('sl-dismiss').click();
  await expect(page.getByTestId('sl-ready')).toBeVisible();
});
