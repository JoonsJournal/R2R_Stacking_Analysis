// v0.7 2판 · 5단계 차례 5 걸음 15 (ARCH_07 6.5 G-e — the windows' scenario): 품질 사슬 · 롤 경향 · 진단 as 2판 windows on the
// e2e fixture (E2E · P1 · R1 – R3): the model picked → the three draw the period's first roll and say so on their heads ·
// rc8's own tool rows not drawn (the window's: 전체 범위 · 값 맞춤) · two rolls → 품질 사슬's conclusion the first picked, 롤
// 경향 over both, 진단 over both · reloaded: the three windows come back · no page problem. (The numbers against rc8:
// scripts/order5_same_check on the synthetic data set.)
import { expect, type Page, test } from '@playwright/test';
import { settled, watch } from './util';

const row = (page: Page, level: number, text?: string) =>
  page.locator(`[role=treeitem][aria-level="${level}"]`, text ? { hasText: text } : {}).first();
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

test('2판: 품질 사슬 · 롤 경향 · 진단 — model · two rolls · reload', async ({ page }) => {
  test.setTimeout(240_000);
  const problems = watch(page);
  await page.addInitScript(() => { for (const k of ['diag', 'cause']) localStorage.setItem(`anda.baro.cardPlate.${k}`, '0'); }); // (rc8 S7-198 ③: the old panel's lines — the one pages have their own spec)
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
  for (const [level, name] of [[2, 'E2E'], [3, 'P1']] as const) {
    const r = row(page, level, name);
    await expect(r).toBeVisible({ timeout: 30_000 });
    if ((await r.getAttribute('aria-expanded')) !== 'true') await r.locator('.core-fold').click();
  }
  await row(page, 3, 'P1').click(); // (the model)
  await page.locator('.core-ribbon-tabs [data-tab="tab.home"]').click();
  await page.locator('[data-cmd="arrange.tile"]').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.roll"]').click();
  for (const id of ['rollchain', 'rolltrend', 'rolldiag']) await page.locator(`.core-ribbon [data-cmd="open.${id}"]`).click();
  const cb = page.getByTestId('chain-body'), tb = page.getByTestId('trend-body'), db = page.getByTestId('diag-body');
  const head = (b: typeof cb) => page.locator('.core-win', { has: b }).locator('.core-win-line');
  await expect(cb.getByTestId('chain-svg')).toBeVisible({ timeout: 90_000 });
  await expect(tb.getByTestId('rt-rows')).toBeVisible({ timeout: 120_000 });
  await expect(db.locator('[data-testid=diag-panel][data-level]')).toBeVisible({ timeout: 120_000 });
  for (const b of [cb, tb, db]) {
    await expect(b).toHaveAttribute('data-rolls', /^[^,]+$/); // (Q4: the period's first roll)
    await expect(head(b)).toHaveText(/^첫 롤 — 롤을 고르면 그 롤들/);
  }
  // rc8's own tool rows not drawn — the window's 전체 범위 · 값 맞춤 instead
  await expect(cb.getByTestId('chain-tool')).toHaveCount(0);
  await expect(tb.getByTestId('rolltrend-tool')).toHaveCount(0);
  await expect(page.locator('.core-win', { has: cb }).locator('.core-win-tools [data-cmd="chain.full"]')).toBeVisible();
  await expect(page.locator('.core-win', { has: tb }).locator('.core-win-tools [data-cmd="trend.valueFit"]')).toBeVisible();

  // two rolls (the set let go first — a roll inside the model picked is only its current one)
  await page.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click();
  await row(page, 4, 'R1').click();
  await row(page, 4, 'R2').click({ modifiers: [MOD] });
  await expect(head(cb)).toHaveText(/^결론: R1 \(고른 롤의 첫\)/, { timeout: 60_000 });
  for (const b of [tb, db]) await expect(b).toHaveAttribute('data-rolls', /,/, { timeout: 60_000 });
  await expect(db.locator('[data-testid=diag-panel][data-level]')).toBeVisible({ timeout: 120_000 });

  // reloaded: the three windows come back
  await page.reload();
  await settled(page);
  await expect(page.getByTestId('chain-body').getByTestId('chain-svg')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId('trend-body').getByTestId('rt-rows')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId('diag-body')).toBeVisible({ timeout: 60_000 });
  expect(problems).toEqual([]);
});
