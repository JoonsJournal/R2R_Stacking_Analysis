// v0.7.0 H1 (docs/v070/V070_07, U-43): the detail window — closed at first; a double click (explorer row, chart point) opens it
// on the chosen bar or rolls; Enter opens the analysis; it follows the one selection unless pinned; Esc closes it.
// (The old frame's double click = ④ stays: the rc7 · rc8 specs that double-click run on the old frame.)
import { expect, test, type Page } from '@playwright/test';
import { settled, watch } from './util';

const tree = (page: Page) => page.getByTestId('explorer');
async function openRolls(page: Page) {
  await tree(page).locator('[data-key="e:E2E"] .tw').click();
  await tree(page).locator('[data-key="p:E2E~P1"] .tw').click();
}

test('closed at first; a bar\'s double click opens it: path · conclusion · numbers · evidence · next · limits; Enter = ④', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/equipment?shell=new');
  await settled(page);
  await expect(page.getByTestId('detail')).toHaveCount(0);
  await openRolls(page);
  const r1 = tree(page).locator('.tr[data-level="r"]').first();
  await r1.locator('.tw').click();
  const bar = tree(page).locator('.tr[data-level="b"]').nth(1);
  await bar.click();
  await bar.dblclick();
  await expect(page.getByTestId('detail')).toBeVisible();
  await expect(page.getByTestId('detail-path')).toContainText('E2E');
  await expect(page.getByTestId('detail-path')).toContainText(/Bar \d/);
  for (const id of ['detail-conclusion', 'detail-numbers', 'detail-ev-fprun', 'detail-to-bar']) await expect(page.getByTestId(id)).toBeVisible();
  await expect(page).toHaveURL(/\/equipment/); // (U-43: not ④)
  await page.getByTestId('detail-to-bar').click();
  await expect(page).toHaveURL(/\/bar\/u\//);
  await page.goBack();
  await tree(page).getByRole('treeitem').filter({ hasText: /^Bar/ }).first().click();
  await page.getByTestId('explorer-tree').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/bar\/u\//);
  expect(problems).toEqual([]);
});

test('a roll\'s double click: its diagnosis (③\'s panel, [Markdown 받기]); pinned keeps it; Esc closes', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  await openRolls(page);
  const rolls = tree(page).locator('.tr[data-level="r"]');
  await rolls.nth(0).click();
  await rolls.nth(0).dblclick();
  await expect(page.getByTestId('detail-roll')).toBeVisible();
  await expect(page.getByTestId('detail').getByTestId('diag-md')).toBeVisible({ timeout: 20_000 });
  const p1 = (await page.getByTestId('detail-path').textContent()) ?? '';
  await page.getByTestId('detail-pin').click();
  await rolls.nth(1).click();
  await expect(page.getByTestId('detail-path')).toHaveText(p1);
  await page.getByTestId('detail-pin').click();
  await expect(page.getByTestId('detail-path')).not.toHaveText(p1);
  await page.getByTestId('detail').focus();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('detail')).toHaveCount(0);
});

test('B-12: a bar of the dataset looked at before is "not in this dataset", not an error', async ({ page }) => {
  await page.goto('/bar/E2E/2?shell=new');
  await settled(page);
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '보기' }).click();
  await page.locator('.ns-ribbon [data-cmd="view.detail"]').click();
  await expect(page.getByTestId('detail-conclusion')).toBeVisible();
  await page.locator('#ds').selectOption({ index: 1 });
  await settled(page);
  await expect(page.getByTestId('detail')).not.toContainText('읽지 못했습니다');
});
