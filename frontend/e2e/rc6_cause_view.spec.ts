// RC6 6 ⑤ 원인 분석 (RC6_CAUSE_ANALYSIS 2 · 3 · 6): the sidebar name, the empty page, ③'s diagnosis line [원인 분석 ▸] → ⑤ with
// the same equipment and rolls, the target line (rolls · level), the roll list, the nine tabs. Values: backend
// test_cause_analysis_scenes · test_rolltrend_heavy::test_cause_api. File fixture.
import { expect, test } from '@playwright/test';
import { watch } from './util';

// (S8-1 rc8: the cause analysis · diagnosis one pages are on by default — this spec reads the old body: both off in its pages)
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { for (const k of ['cause', 'diag']) { try { localStorage.setItem(`anda.baro.cardPlate.${k}`, '0'); } catch { /* */ } } }); }); // onePagesOff

test('⑤ 원인 분석: from ③ the diagnosis line hands over equipment and rolls; target line, roll list, tabs', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = watch(page);
  await page.goto('/cause');
  await expect(page.getByTestId('cause-empty')).toBeVisible();
  await expect(page.locator('nav.nav a[title="원인 분석"]')).toHaveCount(1);
  await page.goto('/roll/E2E?tab=trend');
  await page.getByTestId('rt-diag-cause').click();
  await expect(page).toHaveURL(/\/cause\?eq=E2E&rolls=/);
  const cv = page.getByTestId('cause');
  await expect(cv).not.toHaveAttribute('data-level', '', { timeout: 60000 });
  await expect(page.getByTestId('cause-level')).toContainText('근거 수준');
  await page.getByTestId('cause-rolls-open').click();
  await expect(page.getByTestId('cause-roll-list').locator('input').first()).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('cause-tabs').getByRole('tab')).toHaveCount(10);
  await page.getByTestId('cause-tab-data').click();
  await expect(page.getByTestId('cause-data')).toBeVisible();
  expect(problems).toEqual([]);
});
