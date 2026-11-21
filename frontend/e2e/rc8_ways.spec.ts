// RC8 F · I6 · I15 (U-26: no dead end): a failure that trying again cannot change (404 not found · 409) gives places to go
// instead of [다시 시도].
import { expect, test } from '@playwright/test';

test('④ with a bar that is not in this dataset: no [다시 시도], places to go (I6 · I15)', async ({ page }) => {
  await page.goto('/bar/u/NOPE%7CP1%7C20260101T000000%7CBar1%7CS1');
  const e = page.getByTestId('load-error');
  await expect(e).toBeVisible({ timeout: 30_000 });
  await expect(e).toHaveAttribute('data-same', '1');
  await expect(e.getByRole('button', { name: '다시 시도' })).toHaveCount(0);
  await expect(page.getByTestId('load-ways')).toContainText('다시 해도 같습니다');
  await page.getByTestId('way-equipment').click();
  await expect(page).toHaveURL(/\/equipment/);
});

test('⑤ says what its percentages are, under the verdict (rc6 #15)', async ({ page }) => {
  test.setTimeout(120_000);
  // (the file fixture's rolls show no family: one is put into the server's own answer, so the verdict panel is drawn)
  await page.route('**/api/equipments/E2E/cause?**', async (route) => {
    const r = await route.fetch();
    const d = await r.json();
    const fam = { key: 'settle', title: '시험용 현상', per_roll: [], share: { share: null }, facts: {}, tests: {}, candidates: [], verdict: '설비 쪽에 가까움',
      sides: { equip: { p: 0.5, pct: '50 %', range: ['40 %', '60 %'] }, roll: { p: 0.3, pct: '30 %', range: ['20 %', '40 %'] } }, other: '20 %', undecided: null };
    await route.fulfill({ response: r, json: { ...d, families: [fam], verdict: fam.verdict } });
  });
  await page.goto('/cause?eq=E2E');
  await page.getByTestId('cause-norolls-recent').click();
  await expect(page.getByTestId('cause-pct-line').first()).toContainText('한 쪽의 % = 아래 그 쪽 후보들의 % 의 합', { timeout: 90_000 });
  await expect(page.getByTestId('cause-pct-line').first()).toContainText('더하면 100 %');
});
