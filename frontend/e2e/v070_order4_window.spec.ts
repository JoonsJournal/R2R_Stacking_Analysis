// v0.7 2판 · 5단계 차례 4 걸음 15 (ARCH_07 6.5 G-e — the windows' scenario): 풀링 추세 · 마진·Grade as 2판 windows on the e2e
// fixture (E2E · P1 · R1 – R3): the model picked → 풀링 draws its lines and says it is not the rolls picked · 마진 says the
// rolls shown and its what-if command is off with its reason · two rolls → 마진 says them, the command is on and pressed asks
// the what-if (its two rows — the fixture has no MARGIN: they say so) · reloaded: the two windows and 풀링's index come back ·
// no page problem. (The numbers against rc8: scripts/order4_same_check on the synthetic data set — the fixture has no grades.)
import { expect, type Page, test } from '@playwright/test';
import { settled, watch } from './util';

const row = (page: Page, level: number, text?: string) =>
  page.locator(`[role=treeitem][aria-level="${level}"]`, text ? { hasText: text } : {}).first();
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

test('2판: 풀링 추세 · 마진·Grade — model · two rolls · the what-if command · reload', async ({ page }) => {
  test.setTimeout(150_000);
  const problems = watch(page);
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
  await page.locator('[data-cmd="arrange.side"]').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.roll"]').click();
  for (const id of ['rollpooled', 'rollmargin']) await page.locator(`.core-ribbon [data-cmd="open.${id}"]`).click();
  const pb = page.getByTestId('pooled-body'), mb = page.getByTestId('margin-body');
  const pw = page.locator('.core-win', { has: pb }), mw = page.locator('.core-win', { has: mb });
  await expect(pb.locator('.chip').first()).toContainText('확정 창', { timeout: 60_000 }); // (the fixture's few bars — its lines may be empty)
  await expect(pw.locator('.core-win-line')).toHaveText('롤 3개 — 고른 롤과 무관');
  // (S5-9 §2 ①: the head says the answer's bar · B 이하 too — waiting for them waits for the answer)
  await expect(mw.locator('.core-win-line')).toHaveText(/^모델의 롤 모두 \(표시 중 3개\) · bar \d+ · B 이하 \d+$/, { timeout: 30_000 });
  const wi = mw.locator('.core-win-tools [data-cmd="margin.whatif"]');
  await expect(wi).toHaveAttribute('aria-disabled', 'true');
  await expect(wi).toHaveAttribute('data-tip-off', '롤을 1 ~ 4개 고르면 계산합니다');
  // 풀링's index from its tool row (the window's option — asked again)
  await pw.locator('.core-win-tools [data-cmd="opt.rollpooled.metric"]').click();
  await page.locator('[data-list="opt.rollpooled.metric"] [data-cmd="opt.rollpooled.metric.tilt"]').click();
  await expect(pb).toHaveAttribute('data-pm', 'tilt');
  await expect(pb.locator('.chip').first()).toContainText('확정 창', { timeout: 60_000 }); // (the fixture's few bars — its lines may be empty)

  // two rolls (the set let go first — a roll inside the model picked is only its current one)
  await page.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click();
  await row(page, 4, 'R1').click();
  await row(page, 4, 'R2').click({ modifiers: [MOD] });
  await expect(mw.locator('.core-win-line')).toHaveText(/^고른 롤 2개 · bar \d+ · B 이하 \d+$/, { timeout: 30_000 });
  await expect(pw.locator('.core-win-line')).toHaveText('롤 3개 — 고른 롤과 무관'); // (not the rolls picked)
  await expect(wi).not.toHaveAttribute('aria-disabled', 'true');
  await wi.click();
  await expect(mb.getByTestId('mg-whatif-row')).toHaveCount(2, { timeout: 60_000 });
  await expect(mb).toHaveAttribute('data-whatif', '1');

  // reloaded: the two windows and 풀링's index come back
  await page.reload();
  await settled(page);
  await expect(page.getByTestId('pooled-body')).toHaveAttribute('data-pm', 'tilt', { timeout: 60_000 });
  await expect(page.getByTestId('margin-body')).toBeVisible({ timeout: 60_000 });
  expect(problems).toEqual([]);
});
