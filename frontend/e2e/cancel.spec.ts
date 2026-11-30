// Load cancel on screen (PLAN E4): the click shows "취소 중…(경과 n초) — 무엇을 기다리는지" at once with the
// button locked; a cancelled load says how long it took and, when the socket had to be shut, that the DB may
// still run the statement. The server side (≤ 3 s on both drivers, nothing left on the server, the dataset
// untouched) is backend/tests/test_cancel_db.py; here the job's events are given.
import { expect, type Page, test } from '@playwright/test';

const snap = (status: string, extra: Record<string, unknown> = {}) => ({
  job_id: 'fake', status, stage: 'fetch', source: 'db', site: 'test',
  stages: [{ key: 'connect', title: 'DB 연결', state: 'done', n: null, total: null },
    { key: 'fetch', title: '조회·다운로드', state: status === 'cancelled' ? 'warn' : 'running', n: 0, total: 1 }],
  progress: 0.2, stage_progress: 0, current: '', n: 0, total: 1, elapsed_s: 4, eta_s: null, logs: [], log_count: 0,
  error: null, summary: status === 'cancelled' ? { cancelled: true } : null, uploaded_at: '2026-11-11T23:00:00', queue_position: 0,
  ...extra,
});

async function startFake(page: Page, events: object[]) {
  await page.route('**/api/load', (r) => r.fulfill({ json: { job_id: 'fake' } }));
  await page.route('**/api/load/fake/events', (r) => r.fulfill({
    status: 200, headers: { 'content-type': 'text/event-stream' }, body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''),
  }));
  await page.goto('/data');
  await page.getByTestId('file-load').locator('summary').click();
  await page.locator('input[type=file]').first().setInputFiles({ name: 'EQ01_BAR0001.csv', mimeType: 'text/csv', buffer: Buffer.from('x') });
  await page.getByRole('button', { name: '로드 시작' }).click();
}

test('the click shows 취소 중… at once and locks the button', async ({ page }) => {
  let asked = 0;
  await page.route('**/api/load/fake/cancel', async (r) => { asked++; await new Promise((ok) => setTimeout(ok, 1500)); await r.fulfill({ json: { status: 'cancelling' } }); });
  await startFake(page, [snap('running')]);
  const btn = page.getByTestId('load-cancel');
  await expect(btn).toBeEnabled();
  const t0 = Date.now();
  await btn.click();
  // (S7-31a ③: before the server has it, the window says it is sending — not a stage word the server never said)
  await expect(page.getByTestId('cancelling')).toContainText(/^취소 요청 보내는 중…\(경과 \d+초\)$/);
  expect(Date.now() - t0).toBeLessThan(400); // the click itself, not the server's answer (held 1.5 s here)
  await expect(btn).toBeDisabled();
  await btn.click({ force: true });
  expect(asked).toBe(1);
});

test('FEEDBACK_1127 F10 (가): a cancel while saving is refused — the screen says so (not 취소 중… until the end)', async ({ page }) => {
  await page.route('**/api/load/fake/cancel', (r) => r.fulfill({ json: { status: 'running', not_cancellable: 'saving', stage: 'save' } }));
  await startFake(page, [snap('running', { stage: 'save' })]);
  await page.getByTestId('load-cancel').click();
  await expect(page.getByTestId('not-cancellable')).toContainText('저장 중이라 취소할 수 없음');
  await expect(page.getByTestId('cancelling')).toHaveCount(0);
  await expect(page.getByTestId('load-cancel')).toBeDisabled();
});

test('FEEDBACK_1127 F11 (가): a load of thousands of log lines draws its last 500', async ({ page }) => {
  const logs = Array.from({ length: 1200 }, (_, i) => ({ t: i / 10, level: 'info', msg: `줄 ${i}`, file: null }));
  await startFake(page, [snap('running', { logs, log_count: 1200 })]);
  await expect(page.getByTestId('log-cut')).toContainText('앞의 700줄은 줄임');
  await expect(page.getByTestId('log-line')).toHaveCount(500);
  await expect(page.getByTestId('log-line').last()).toContainText('줄 1199');
});

test('S5-25 §3: the status line\'s stall names the stage (no "DB" while saving) and a refused cancel', async ({ page }) => {
  test.setTimeout(60_000);
  await startFake(page, [snap('running', { stage: 'save', not_cancellable: 'saving' })]);
  const sb = page.getByTestId('sb-stall');
  await expect(sb).toBeVisible({ timeout: 20_000 }); // (the progress has not moved for 10 s)
  await expect(sb).toContainText('저장 중');
  await expect(sb).not.toContainText('DB');
  await expect(page.getByTestId('sb-job')).toContainText('저장 중 — 취소할 수 없음');
});

test('a cancelled load: the time it took, and the note when the socket was shut', async ({ page }) => {
  await startFake(page, [snap('cancelling', { cancel: { elapsed_s: 1.2, waiting_for: 'DB 조회를 멈추는 중', cancel_s: null, forced: false } }),
    snap('cancelled', { cancel: { elapsed_s: 2.1, waiting_for: null, cancel_s: 2.1, forced: true } })]);
  await expect(page.getByText('데이터 로드 — 취소됨')).toBeVisible();
  await expect(page.getByTestId('cancelled-note')).toHaveText('취소됨 — 기존 데이터셋은 그대로입니다 · 취소에 2.1초 · DB 쪽 조회가 잠시 더 돌 수 있음(결과는 쓰지 않음)');
});

test('E5a: a DB wait shows the phase, three lamps against the usual values, the cause, and 남은 시간 계산 중지', async ({ page }) => {
  const wait = {
    phase: 'first_row', what: 'page', waited_s: 18, rate: null, ping: { ok: true, rtt_ms: 14 },
    usual: { ping_ms: 15, first_row_s: 2, rows_per_s: 50000 },
    lights: { network: 'ok', db: 'slow', transfer: 'idle' },
    cause: { code: 'db_busy', title: 'DB 처리 중', text: 'DB 가 조회를 처리하는 중 — 평소의 9배, 18초째(평소 2.0초). 네트워크 정상(핑 14 ms, 평소 15) → DB 서버 부하나 무거운 조회일 가능성이 큼' },
  };
  await startFake(page, [snap('running', { wait, eta_stopped: true })]);
  const w = page.getByTestId('wait-panel');
  await expect(w.getByTestId('wait-phase')).toHaveText('첫 행 대기 · 다운로드 조각 18초');
  await expect(w.getByTestId('lamp-network')).toHaveAttribute('data-state', 'ok');
  await expect(w.getByTestId('lamp-network')).toContainText('네트워크 핑 14 ms (평소 15 ms)');
  await expect(w.getByTestId('lamp-db')).toHaveAttribute('data-state', 'slow');
  await expect(w.getByTestId('wait-cause')).toContainText('DB 처리 중 — DB 가 조회를 처리하는 중');
  await expect(w.getByTestId('wait-cause')).toContainText('가능성이 큼');
  await expect(page.getByTestId('eta')).toHaveText('남은 시간 계산 중지(DB 대기)');
});

test('E5a: the summary of a finished load counts the waits', async ({ page }) => {
  await startFake(page, [snap('cancelled', { summary: { cancelled: true, waits: { n: 2, total_s: 31, main: 'DB 처리 중' } },
    cancel: { elapsed_s: 0.1, waiting_for: null, cancel_s: 0.1, forced: false } })]);
  await expect(page.getByTestId('wait-summary')).toHaveText('대기 2회 · 총 31초 · 주된 원인 DB 처리 중');
});

// S7-31a (현장 rc3): the event stream cut once — rc3 closed it for good and showed '취소 중…' for ever while the server had
// cancelled in a second. Now (a) the stream is opened again and says what the job is now, (b) while it does not come back
// the job is asked (GET /load/{id}) — either way '취소됨' within 3 s.
for (const way of ['the stream comes back', 'the stream stays down']) {
  test(`S7-31a: the stream cut, ${way} — 취소됨 within 3 s`, async ({ page }) => {
    let cancelled = false, streams = 0;
    const now = () => (cancelled ? snap('cancelled', { cancel: { elapsed_s: 0.4, waiting_for: null, cancel_s: 0.4, forced: false } }) : snap('running'));
    await page.route('**/api/load', (r) => r.fulfill({ json: { job_id: 'fake' } }));
    await page.route(/\/api\/load\/fake\/events/, (r) => { streams++;
      if (streams > 1 && way === 'the stream stays down') return r.abort('connectionrefused');
      return r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify(now())}\n\n` }); }); // (one snapshot, then the stream ends — cut)
    await page.route('**/api/load/fake/cancel', (r) => { cancelled = true; return r.fulfill({ json: { status: 'cancelling' } }); });
    await page.route(/\/api\/load\/fake\?since=/, (r) => r.fulfill({ json: now() }));
    await page.goto('/data');
    await page.getByTestId('file-load').locator('summary').click();
    await page.locator('input[type=file]').first().setInputFiles({ name: 'EQ01_BAR0001.csv', mimeType: 'text/csv', buffer: Buffer.from('x') });
    await page.getByRole('button', { name: '로드 시작' }).click();
    await page.waitForTimeout(2500); // (cut: the stream has ended — and, the second way, cannot come back)
    const t0 = Date.now();
    await page.getByTestId('load-cancel').click();
    await expect(page.getByTestId('cancelled-note')).toBeVisible({ timeout: 3000 });
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(streams).toBeGreaterThan(1); // (it tried to open the stream again — rc3 never did)
  });
}

test('S7-31a: no answer to the cancel for 5 s — said so, with [다시 보내기]', async ({ page }) => {
  let asked = 0;
  await page.route('**/api/load/fake/cancel', async (r) => { asked++; if (asked === 1) { await new Promise((ok) => setTimeout(ok, 60_000)); } await r.fulfill({ json: { status: 'cancelling' } }).catch(() => {}); });
  await startFake(page, [snap('running')]);
  await page.getByTestId('load-cancel').click();
  await expect(page.getByTestId('cancelling')).toContainText('취소 요청 보내는 중');
  await expect(page.getByTestId('cancelling')).toContainText(/서버가 답하지 않습니다\(경과 [5-9]초\)/, { timeout: 8000 });
  await page.getByTestId('cancel-resend').click();
  await expect.poll(() => asked).toBe(2);
});

// S7-31a ④ — the ways out: (가) a page opened again finds the running load (its pill → the window → [취소]) · (나) with no
// answer, [버리고 닫기] gives the load up on the server and closes the window (a new load can start).
test('S7-31a ④ (가): a page opened again comes back to the running load', async ({ page }) => {
  await page.route('**/api/loads/running', (r) => r.fulfill({ json: [{ job_id: 'fake', status: 'running', stage: 'fetch', source: 'db' }] }));
  await page.route(/\/api\/load\/fake\/events/, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify(snap('running'))}\n\n` }));
  await page.route(/\/api\/load\/fake\?since=/, (r) => r.fulfill({ json: snap('running') }));
  await page.goto('/data');
  const pill = page.locator('.load-pill');
  await expect(pill).toBeVisible({ timeout: 5000 });
  await pill.getByRole('button', { name: '열기' }).click();
  await expect(page.getByTestId('load-cancel')).toBeEnabled();
});

test('S7-31a ④ (나): no answer for 30 s — [버리고 닫기] gives the load up and closes the window', async ({ page }) => {
  let abandoned = 0;
  await page.route('**/api/load/fake/cancel', async (r) => { await new Promise((ok) => setTimeout(ok, 60_000)); await r.fulfill({ json: { status: 'cancelling' } }).catch(() => {}); });
  await page.route('**/api/load/fake/abandon', (r) => { abandoned++; return r.fulfill({ json: { status: 'cancelled' } }); });
  await startFake(page, [snap('running')]);
  test.setTimeout(60_000);
  await page.getByTestId('load-cancel').click();
  await page.waitForTimeout(6000);
  await expect(page.getByTestId('cancel-resend')).toBeVisible(); // (5 s unheard: [다시 보내기])
  await expect(page.getByTestId('cancel-abandon')).toHaveCount(0); // (S7-32 §1 ③: the way out only after 30 s)
  await expect(page.getByTestId('cancel-abandon')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('cancel-abandon').click();
  await expect.poll(() => abandoned).toBe(1);
  await expect(page.getByTestId('load-cancel')).toHaveCount(0); // (the window closed — a new load can be started)
});

// S7-32 §1 ④: while nothing is heard (the stream down · the job not answering) the window says the connection is cut — it
// does not count the time as a DB wait on the screen's clock (rc3: 'DB 응답 대기 중(경과 551 초)' may have been that).
test('S7-32 §1 ④: cut — "서버와 연결이 끊겼습니다", not a DB wait', async ({ page }) => {
  let streams = 0;
  await page.route('**/api/load', (r) => r.fulfill({ json: { job_id: 'fake' } }));
  await page.route(/\/api\/load\/fake\/events/, (r) => (++streams > 1 ? r.abort('connectionrefused')
    : r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify(snap('running'))}\n\n` })));
  await page.route(/\/api\/load\/fake\?since=/, (r) => r.abort('connectionrefused'));
  await page.goto('/data');
  await page.getByTestId('file-load').locator('summary').click();
  await page.locator('input[type=file]').first().setInputFiles({ name: 'EQ01_BAR0001.csv', mimeType: 'text/csv', buffer: Buffer.from('x') });
  await page.getByRole('button', { name: '로드 시작' }).click();
  await expect(page.getByTestId('load-cut')).toContainText('서버와 연결이 끊겼습니다', { timeout: 8000 });
  await page.waitForTimeout(8000); // (past the stall's 10 s)
  await expect(page.getByTestId('stall')).toHaveCount(0);
  await expect(page.getByTestId('load-cut')).toBeVisible();
});
