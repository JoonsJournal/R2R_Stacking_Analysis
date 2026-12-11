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
    cache_bytes: cache, warn: true, warning: '디스크 여유 2.0 GB (2 %) — 오래된 데이터 세트나 캐시를 정리하세요' } })); // (no cache_dir — S7-182 §2-3)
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
  await page.getByTestId('shared-yes').click(); // (8단계 §3-3: a setting for everyone — asked first)
  await expect(page.getByText('켜려면 사이트와 데이터셋을 고르세요')).toBeVisible(); // the server checks it (422)
  await expect(p).toHaveAttribute('data-enabled', '0');
  await page.route('**/api/accumulate', (r) => r.fulfill({ json: { config: { enabled: true, site: 'test', at: '07:30', dataset: 'd', equips: [], boundary: 'time', max_days: 3 },
    state: { last_ok: '2026-11-14T07:31:02', last_result: '완료', last_to: '2026-11-14T07:10:00' }, next: '2026-11-15T07:30' } }));
  await page.reload();
  await expect(page.getByTestId('accumulate').locator('summary')).toContainText('켜짐 · 매일 07:30 (다음 2026-11-15 07:30) · 마지막 성공 2026-11-14 07:31');
  expect(problems.filter((x) => !x.includes('422'))).toEqual([]); // (the refused save above)
});

test('O4 진단 묶음: the button on ① shows it is working, downloads the zip and says where it went (RC6 #12)', async ({ page }) => {
  await page.goto('/data');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('diag-bundle').click()]);
  expect(dl.suggestedFilename()).toMatch(/^r2r_diagnostic_.*\.zip$/);
  await expect(page.getByTestId('diag-saved')).toContainText('다운로드 폴더');
  await expect(page.getByTestId('diag-saved')).toContainText(dl.suggestedFilename());
  expect(dl.suggestedFilename()).toMatch(/^[\w.-]+\.zip$/); // (S7-180 §2-3: the browser's own name — no folder, no address · port)
  expect(dl.suggestedFilename()).not.toMatch(/127\.0\.0\.1|localhost|:\d{2,5}|[\\/]/);
  const r = await page.request.get('/api/ops/diagnostic.zip');
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toBe('application/zip');
});

test('I7 설비 규격: a bad line named with its number, a good text saved and read back, then cleared', async ({ page }) => {
  await page.goto('/data');
  const p = page.getByTestId('sizes-panel');
  await p.locator('summary').click();
  await p.getByTestId('sizes-text').fill('EQ01 9999\nEQ02');
  await p.getByTestId('sizes-check').click();
  await expect(p.getByTestId('sizes-result')).toContainText('1줄');
  await expect(p.getByTestId('sizes-result')).toContainText('2줄');
  await p.getByTestId('sizes-text').fill('ZZ01\t330\nZZ9*\t220');
  // (8단계 §3-3: a setting for everyone is asked first — [그만둠] writes nothing, [바꿈] writes)
  await p.getByTestId('sizes-save').click();
  await expect(page.getByTestId('shared-confirm')).toContainText('이 서버를 쓰는 모두에게');
  await page.getByTestId('shared-no').click();
  await expect(p.locator('summary')).toContainText('설비 0개 · 규칙 0개');
  await p.getByTestId('sizes-save').click();
  await page.getByTestId('shared-yes').click();
  await expect(p.getByTestId('sizes-result')).toContainText('설비 1개 · 규칙 1개 — 저장함');
  await expect(p.locator('summary')).toContainText('설비 1개 · 규칙 1개');
  await p.getByTestId('sizes-text').fill('');  // leave the e2e server as it was (no sizes)
  await p.getByTestId('sizes-save').click();
  await page.getByTestId('shared-yes').click();
  await expect(p.locator('summary')).toContainText('설비 0개 · 규칙 0개');
});

test('O8 표시 한계: a weight saved, in the history, undone; the floors read-only with the current distribution', async ({ page }) => {
  await page.goto('/data');
  const p = page.getByTestId('display-panel');
  await p.locator('summary').click();
  await expect(p.getByTestId('floors-tool').getByTestId('floor-row').first()).toBeVisible();
  await p.getByTestId('disp-w-B').fill('70');
  await p.getByTestId('disp-save').click();
  await page.getByTestId('shared-yes').click();
  await expect(p.getByTestId('disp-history-row').first()).toContainText('quality_weights.B 75 → 70');
  await p.getByTestId('disp-lv-show_min_bars').fill('999');
  await p.getByTestId('disp-save').click();
  await page.getByTestId('shared-yes').click();
  await expect(p.getByTestId('disp-error')).toContainText('표본 적음 기준 ≤ 판정 기준');
  await p.getByRole('button', { name: '고친 것 버리기' }).click();
  await p.getByTestId('disp-reset').click();  // leave the e2e server as it was
  await page.getByTestId('shared-yes').click();
  await expect(p.locator('summary')).toContainText('화면에서 바꾼 값 없음');
});

test('RC6 [롤 경향 조정 요약]: twelve rows of aggregates on ①, no equipment or model name, [더 계산] when rolls are left', async ({ page }) => {
  await page.goto('/data');
  const box = page.getByTestId('rolltrend-summary');
  await box.locator('summary').click();
  await expect(page.getByTestId('rolltrend-summary-table').locator('tr')).toHaveCount(13); // (RC8 U-18: + 4a the design margin used · the bars without one)
  await expect(page.getByTestId('rts-1')).toContainText('계산한 롤');
  await expect(box).not.toContainText('E2E');
});
