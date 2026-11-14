// E5b on screen: a DB wait of 10 s or more offers [일시정지 · 상황 점검 · 범위 나누기]; paused = [재개] and the time,
// past 30 min "받은 n 조각 유지 중"; 상황 점검 shows the four steps against the usual values; 범위 나누기 fills the ①
// form (the load is not started). The server side: backend/tests/test_db_plans.py. Here the job's events are given.
import { expect, type Page, test } from '@playwright/test';

const FILTER = { from: '2026-11-03T00:00:00', to: '2026-11-03T05:59:59', equips: ['SEQ1', 'SEQ2', 'SEQ3', 'SEQ4'], models: [], boundary: 'time' };
const wait = (s: number) => ({ phase: 'first_row', what: 'page', waited_s: s, rate: null, ping: { ok: true, rtt_ms: 14 },
  usual: { ping_ms: 15, first_row_s: 2, rows_per_s: 50000 }, lights: { network: 'ok', db: 'slow', transfer: 'idle' },
  cause: { code: 'db_busy', title: 'DB 처리 중', text: 'DB 가 조회를 처리하는 중' } });
const snap = (extra: Record<string, unknown>) => ({
  job_id: 'fake', status: 'running', stage: 'fetch', source: 'db', site: 'test', filter: FILTER,
  stages: [{ key: 'connect', title: 'DB 연결', state: 'done', n: null, total: null }, { key: 'fetch', title: '조회·다운로드', state: 'running', n: 0, total: 1 }],
  progress: 0.2, stage_progress: 0, current: '', n: 0, total: 1, elapsed_s: 40, eta_s: null, logs: [], log_count: 0,
  error: null, summary: null, uploaded_at: '2026-11-12T23:00:00', queue_position: 0, ...extra,
});

async function start(page: Page, events: object[]) {
  await page.route('**/api/load', (r) => r.fulfill({ json: { job_id: 'fake' } }));
  await page.route('**/api/load/fake/events', (r) => r.fulfill({
    status: 200, headers: { 'content-type': 'text/event-stream' }, body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''),
  }));
  await page.goto('/data');
  await page.getByTestId('file-load').locator('summary').click();
  await page.locator('input[type=file]').first().setInputFiles({ name: 'EQ01_BAR0001.csv', mimeType: 'text/csv', buffer: Buffer.from('x') });
  await page.getByRole('button', { name: '로드 시작' }).click();
}

test('under 10 s of waiting: no choices yet', async ({ page }) => {
  await start(page, [snap({ wait: wait(6) })]);
  await expect(page.getByTestId('wait-panel')).toBeVisible();
  await expect(page.getByTestId('wait-choices')).toHaveCount(0);
});

test('from 10 s the three choices; 일시정지 asks the server', async ({ page }) => {
  let paused = 0;
  await page.route('**/api/load/fake/pause', (r) => { paused++; return r.fulfill({ json: { paused: true } }); });
  await start(page, [snap({ wait: wait(12) })]);
  const c = page.getByTestId('wait-choices');
  await expect(c.getByTestId('pause')).toBeVisible();
  await expect(c.getByTestId('quick-check')).toBeVisible();
  await expect(c.getByTestId('split-range')).toBeVisible();
  await c.getByTestId('pause').click();
  await expect.poll(() => paused).toBe(1);
});

test('paused: 재개, the time, and past 30 min the pages kept', async ({ page }) => {
  let resumed = 0;
  await page.route('**/api/load/fake/resume', (r) => { resumed++; return r.fulfill({ json: { paused: false } }); });
  await start(page, [snap({ wait: { ...wait(0), phase: 'paused', lights: null, cause: null }, eta_stopped: true,
    pause: { paused_s: 1830, holding: true, pages: 7, rows: 350000 } })]);
  await expect(page.getByTestId('wait-phase')).toContainText('일시정지');
  await expect(page.getByTestId('paused-note')).toContainText('일시정지 30분 30초 · 연결은 풀에 반납, 핑은 계속');
  await expect(page.getByTestId('paused-long')).toHaveText(' · 받은 7 조각 유지 중 (350,000행)');
  await expect(page.getByTestId('eta')).toHaveText('남은 시간 계산 중지(DB 대기)');
  await page.getByTestId('resume').click();
  await expect.poll(() => resumed).toBe(1);
});

test('상황 점검: four steps next to the usual values; 범위 나누기 fills the ① form', async ({ page }) => {
  await page.route('**/api/sites/test/quick-check', (r) => r.fulfill({ json: { steps: [
    { key: 'login', title: '로그인 (새 연결)', ms: 180, ok: true, note: null }, { key: 'ping', title: '핑 (SELECT 1)', ms: 12, ok: true, note: null },
    { key: 'one_row', title: '1행 읽기 (TOP 1)', ms: 25, ok: true, note: '마지막 행 2026-11-03 05:59:58' },
    { key: 'count_1h', title: '최근 1시간 행 수 (COUNT)', ms: null, ok: false, note: '시간 초과' }],
  elapsed_s: 5.0, timed_out: true, limit_s: 5, usual: { ping_ms: 15, first_row_s: 2, rows_per_s: 50000, login_ms: 160 } } }));
  await start(page, [snap({ wait: wait(15) })]);
  await page.getByTestId('quick-check').click();
  const t = page.getByTestId('quick-check-result');
  await expect(t.locator('tr[data-ok]')).toHaveCount(4);
  await expect(t).toContainText('180 ms (평소 160 ms)');
  await expect(t).toContainText('12 ms (평소 15 ms)');
  await expect(t.locator('tr[data-ok="0"]')).toContainText('시간 초과');
  await page.getByTestId('split-range').click();
  await expect(page.getByTestId('split-equips')).toHaveText('설비 절반씩 (2대 + 2대) → ① 폼 채우기');
  await expect(page.getByTestId('split-hours')).toHaveText('1시간 단위 (6개) → ① 폼 채우기');
  await page.getByTestId('split-hours').click();
  await page.getByRole('button', { name: '최소화' }).click();
  await expect(page.getByLabel('조회 시작')).toHaveValue('2026-11-03 00:00:00');
  await expect(page.getByLabel('조회 끝')).toHaveValue('2026-11-03 00:59:59');
});
