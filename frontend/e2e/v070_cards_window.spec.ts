// v0.7 2판 · 5단계 차례 2 걸음 14 (ARCH_07 6.5 G-e — the windows' scenario): ③ cards as 2판 windows on the e2e fixture
// (E2E · P1 · R1 – R3): the model picked → 롤 요약 says the rolls shown · two rolls → 롤 요약 says them and its one line (C-18
// G9: 1 ~ 5 rolls) · the index changed in one window → the three follow (the group's option) · 롤 비교 the same whatever is
// picked (C-18 O ②) and its head says so · reloaded: the windows and the index come back · no page problem.
import { expect, type Page, test } from '@playwright/test';
import { settled, watch } from './util';

const row = (page: Page, level: number, text?: string) =>
  page.locator(`[role=treeitem][aria-level="${level}"]`, text ? { hasText: text } : {}).first();
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

test('2판: ③ cards — model · two rolls · 롤 비교 apart · the index for the three · reload', async ({ page }) => {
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
  await page.locator('[data-cmd="arrange.tile"]').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.roll"]').click();
  for (const id of ['rollsum', 'rollcmp', 'rollstats']) await page.locator(`.core-ribbon [data-cmd="open.${id}"]`).click();
  const sum = page.getByTestId('cards-body-sum'), cmp = page.getByTestId('rollcmp-body') /* (rc5 #4: 프로파일 비교 is a 2판 body) */, st = page.getByTestId('cards-body-stats');
  await expect(sum.getByTestId('roll-summary-title')).toHaveText(/^표시 중 롤 3개 요약$/, { timeout: 60_000 });
  // the index from one window's tool row — the group's option: the three follow (Tilt: the fixture has no final grades —
  // 롤 비교 needs two rolls with values)
  const w0 = page.locator('.core-win', { has: cmp });
  await w0.locator('.core-win-tools [data-cmd="opt.rollcmp.metric"]').click();
  await page.locator('[data-list="opt.rollcmp.metric"] [data-cmd="opt.rollcmp.metric.Tilt"]').click();
  for (const b of [sum, cmp, st]) await expect(page.locator('.core-win', { has: b }).locator('.core-win-tools')).toContainText('Tilt', { timeout: 30_000 });
  await expect(st.getByTestId('roll-stats')).toContainText('Tilt', { timeout: 30_000 });
  const share = await st.getByTestId('roll-stats').getAttribute('data-share-roll');
  await expect(page.locator('.core-win', { has: st }).locator('.core-win-line')).toHaveText('롤 3개 — 고른 롤과 무관');

  // two rolls (the set let go first — a roll inside the model picked is only its current one)
  await page.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click();
  await row(page, 4, 'R1').click();
  await row(page, 4, 'R2').click({ modifiers: [MOD] });
  await expect(sum.getByTestId('roll-summary-title')).toHaveText(/^선택 롤 R1·R2 요약$/, { timeout: 30_000 });
  await expect(sum.getByTestId('roll-conclusion')).toBeVisible({ timeout: 30_000 }); // (G9: one line for 1 ~ 5 rolls)
  await expect(cmp.locator('[data-testid=rollcmp-line]')).toHaveCount(2, { timeout: 30_000 });
  expect(await st.getByTestId('roll-stats').getAttribute('data-share-roll')).toBe(share); // (O ②: not the rolls picked)

  // reloaded: the windows and the index come back
  await page.reload();
  await settled(page);
  await expect(page.getByTestId('cards-body-stats').getByTestId('roll-stats')).toContainText('Tilt', { timeout: 60_000 });
  expect(await page.locator('.core-win:has(.baro-cards-body), .core-win:has([data-testid=rollcmp-body])').count()).toBe(3); // (rc5 #4: 프로파일 비교's 2판 body)
  expect(problems).toEqual([]);
});
