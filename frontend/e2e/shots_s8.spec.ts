// 검토 S7-175 §4: the step-8 modals made again on the 시안 — pictures to set beside docs/v070/ui/S8_시안 (dark · 1440 × 900 · scale 2 ·
// seed data). Runs only when SHOTS=<folder> is given (not part of the gate's run). [옵션 ≫] closed and open where there is one.
import { expect, test, type Page } from '@playwright/test';
import { settled } from './util';

const OUT = process.env.SHOTS;
test.skip(!OUT, 'pictures only when SHOTS is given');
const W = Number(process.env.SHOTS_W ?? 1440); // (S7-177: 1440 and 1366 — the 1366 names end in _1366)
test.use({ viewport: { width: W, height: 900 }, deviceScaleFactor: 2, colorScheme: 'dark' });

async function frame(page: Page) {
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
}
async function ribbon(page: Page, tab: string, cmd: string) {
  await page.locator(`.core-ribbon-tabs [data-tab="${tab}"]`).click();
  await page.locator(`.core-ribbon [data-cmd="${cmd}"]`).first().click();
}
const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}${W === 1440 ? '' : `_${W}`}.png` });

test('S8_1 · S8_2 · S8_3 — DB 연결', async ({ page }) => {
  test.setTimeout(240_000);
  await frame(page);
  await ribbon(page, 'tab.home', 'baro.data.db');
  const m = page.getByTestId('dbc');
  await page.getByTestId('dbc-site-test').click();
  await expect(m.getByTestId('dbc-band')).toHaveAttribute('data-ok', '1', { timeout: 20_000 });
  await shot(page, 'S8_1_server');
  await m.getByTestId('dbc-go').click();
  await expect(m.getByLabel('조회 시작')).toHaveValue(/^\d{4}-/); // (the form's own values land first)
  await expect(async () => { // (the test DB's day — as the dbconnect spec; the start was seen put back to today once: NOW 12/11 15:20)
    await m.getByLabel('조회 시작').fill('2026-11-03 00:00');
    await m.getByLabel('조회 끝').fill('2026-11-03 23:59');
    await page.waitForTimeout(700);
    await expect(m.getByLabel('조회 시작')).toHaveValue('2026-11-03 00:00', { timeout: 100 });
  }).toPass({ timeout: 20_000 });
  await m.getByRole('group', { name: '설비' }).getByLabel('SEQ4').check({ timeout: 60_000 });
  await m.getByRole('button', { name: '조회 미리보기' }).click();
  await expect(m.getByTestId('db-preview')).toBeVisible({ timeout: 60_000 });
  await shot(page, 'S8_2_range');
  await m.getByTestId('dbs-more-btn').click();
  await shot(page, 'S8_2_range_options');
  await m.getByTestId('dbs-more-btn').click(); // (closed again — the load as in the dbconnect spec)
  await m.getByLabel('DB 데이터셋 이름').fill('shots-s8');
  await m.getByTestId('db-load-go').click();
  await expect(m.getByTestId('dbs-progress')).toBeVisible({ timeout: 30_000 });
  await m.locator('[data-testid=dbs-step][data-state=done]').first().waitFor({ timeout: 15_000 }).catch(() => {}); // (some steps passed — not at 0 s)
  await shot(page, 'S8_3_progress');
  await expect(m.getByTestId('dbs-done')).toBeVisible({ timeout: 150_000 });
  await shot(page, 'S8_3_done');
  await m.getByTestId('dbs-open').click(); // (the loaded set has a load record — 조정 요약's cards, S8_7)
  await expect(page.getByTestId('dbc')).toHaveCount(0);
  await page.waitForTimeout(1500);
  await ribbon(page, 'tab.tool', 'baro.tool.tune');
  await expect(page.getByTestId('tune-load')).toBeVisible({ timeout: 20_000 });
  await shot(page, 'S8_7_tune');
  await page.keyboard.press('Escape');
  const list = await (await page.request.get('/api/datasets')).json() as { id: string; name: string }[];
  for (const d of list.filter((x) => x.name === 'shots-s8')) await page.request.delete(`/api/datasets/${d.id}`);
});

test('S8_4 · S8_5 · S8_8 · 단축키', async ({ page }) => {
  await frame(page);
  await ribbon(page, 'tab.home', 'baro.data.file');
  await page.getByTestId('filem').locator('input[type=file]').first().setInputFiles({ name: 'StackerLayerData_E2S_P9_2026-10-26 09_00_00_Bar1_FPValue.csv', mimeType: 'text/csv', buffer: Buffer.from('LayerNum\r\n') });
  await shot(page, 'S8_4_file');
  await page.keyboard.press('Escape');
  await ribbon(page, 'tab.file', 'baro.go.data');
  await expect(page.getByTestId('dsp-side')).toBeVisible();
  await shot(page, 'S8_5_datasets');
  await page.getByTestId('dsp-more').locator('summary').click();
  await shot(page, 'S8_5_datasets_options');
  await page.getByTestId('dsp-history').locator('summary').click(); // (§9-2 F60 ~ F68 · the disk line in the head — C32)
  await page.waitForTimeout(800);
  await shot(page, 'S8_5_datasets_history');
  await page.keyboard.press('Escape');
  await page.getByTestId('where-there-chip').click();
  await shot(page, 'S8_8_chips');
  await page.keyboard.press('Escape');
  await page.locator('body').click({ position: { x: 5, y: 400 } });
  await page.keyboard.press('?');
  await expect(page.getByTestId('keys')).toBeVisible();
  await shot(page, 'U203_keys');
});

test('S8_6 — 설정', async ({ page }) => {
  await frame(page);
  await ribbon(page, 'tab.tool', 'baro.tool.settings');
  await expect(page.getByTestId('setp-region-body')).toBeVisible();
  await shot(page, 'S8_6_settings');
  await page.getByTestId('setp-criteria').click();
  await shot(page, 'S8_6_settings_criteria');
});

test('S8_9 — 모두 이 판에 맞추기(계획표 · 도는 중 · 끝의 보고)', async ({ page }) => {
  test.setTimeout(360_000); // (S7-182b §2: three pictures — 1920 and 1366)
  await frame(page);
  await ribbon(page, 'tab.file', 'baro.go.data');
  await expect(page.getByTestId('dsp-align-band')).toBeVisible();
  await shot(page, 'S8_9_band');
  await page.getByTestId('dsp-align').click();
  const plan = page.getByTestId('align-plan');
  await expect(plan.getByTestId('align-plan-line').first()).toBeVisible({ timeout: 120_000 });
  await shot(page, 'S8_9_plan');
  await plan.getByTestId('align-start').click();
  const run = page.getByTestId('align-run');
  await expect(run.locator('[data-testid="align-line"][data-state="running"]').first()).toBeVisible({ timeout: 60_000 });
  await shot(page, 'S8_9_running');
  await expect(run).toHaveAttribute('data-status', 'done', { timeout: 300_000 });
  await shot(page, 'S8_9_report');
});
