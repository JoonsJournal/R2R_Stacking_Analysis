// ① 데이터셋 관리 (PLAN O2 · O3): the list shows layer rows and size; [모두 다시 계산] runs in the background and says
// how many were already current; while running its progress and [취소]; the disk line and [캐시 정리] (confirmed).
// Real answers for the fixture; the running job and a full cache are given (backend test_ops has the numbers).
import { expect, test } from '@playwright/test';
import { watch } from './util';

test('rows and size per dataset; recompute-all on current datasets ends at once; the disk line', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/data');
  await expect(page.getByTestId('ds-size').first()).toHaveText(/MB|GB/);
  await expect(page.getByTestId('ds-rows').first()).toHaveText(/\d/);
  await expect(page.getByTestId('disk-line')).toContainText('데이터셋');
  await page.getByTestId('recompute-all').click();
  await expect(page.getByTestId('recompute-result')).toContainText('완료', { timeout: 60_000 });
  expect(problems).toEqual([]);
});

test('a running job shows its progress and can be cancelled; the cache is cleared after the confirmation', async ({ page }) => {
  let state = { status: 'running', total: 3, done: 1, current: 'day-11-05', skipped: 2, results: [], cancel: false };
  await page.route('**/datasets/recompute-all', (r) => {
    if (r.request().method() === 'DELETE') state = { ...state, cancel: true };
    return r.fulfill({ json: state });
  });
  let cache = 50 * 1024 ** 2;
  await page.route('**/datasets/disk', (r) => r.fulfill({ json: { free_bytes: 2 * 1024 ** 3, total_bytes: 100 * 1024 ** 3, datasets_bytes: 1024 ** 3,
    cache_bytes: cache, cache_dir: '/x/cache', warn: true, warning: '디스크 여유 2.0 GB (2 %) — 오래된 데이터셋이나 캐시를 정리하세요' } }));
  await page.route('**/datasets/cache/clear', (r) => { const c = cache; cache = 0; return r.fulfill({ json: { cleared_bytes: c } }); });
  await page.goto('/data');
  await expect(page.getByTestId('recompute-progress')).toContainText('1/3 — day-11-05');
  await page.getByTestId('recompute-cancel').click();
  await expect(page.getByTestId('recompute-cancel')).toHaveText('다음 전에 멈춤…');
  await expect(page.getByTestId('disk-line')).toContainText('디스크 여유 2.0 GB');
  await page.getByTestId('cache-clear').click();
  await page.getByRole('button', { name: '정리', exact: true }).click();
  await expect(page.getByTestId('cache-clear')).toBeDisabled();
});

test('O6 자동 누적: off by default; turning it on needs a site and a dataset; the state line', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/data');
  const p = page.getByTestId('accumulate');
  await expect(p).toHaveAttribute('data-enabled', '0');
  await expect(p.locator('summary')).toContainText('꺼짐');
  await p.locator('summary').click();
  await expect(p.getByTestId('accumulate-state')).toContainText('아직 회차 없음');
  await p.getByTestId('accumulate-on').check();
  await p.getByTestId('accumulate-save').click();
  await expect(page.getByText('켜려면 사이트와 데이터셋을 고르세요')).toBeVisible(); // the server checks it (422)
  await expect(p).toHaveAttribute('data-enabled', '0');
  await page.route('**/api/accumulate', (r) => r.fulfill({ json: { config: { enabled: true, site: 'test', at: '07:30', dataset: 'd', equips: [], boundary: 'time', max_days: 3 },
    state: { last_ok: '2026-11-14T07:31:02', last_result: '완료', last_to: '2026-11-14T07:10:00' }, next: '2026-11-15T07:30' } }));
  await page.reload();
  await expect(page.getByTestId('accumulate').locator('summary')).toContainText('켜짐 · 매일 07:30 (다음 2026-11-15 07:30) · 마지막 성공 2026-11-14 07:31');
  expect(problems.filter((x) => !x.includes('422'))).toEqual([]); // (the refused save above)
});

test('O4 진단 묶음: the link on ① answers a zip', async ({ page }) => {
  await page.goto('/data');
  const a = page.getByTestId('diag-bundle');
  await expect(a).toHaveAttribute('href', '/api/ops/diagnostic.zip');
  const r = await page.request.get('/api/ops/diagnostic.zip');
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toBe('application/zip');
});
