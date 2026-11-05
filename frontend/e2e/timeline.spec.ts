// ② 적층 설비 보기 on the fixture (E2E: rolls R1 · R2 on 10/23, R3 on 10/24): roll bars per equipment,
// hover summary, picking two rolls → ③ with only those rows; the first page after loading is ②.
import { expect, test } from '@playwright/test';

test('② shows the rolls on the time axis, hover summary, two picked rolls open in ③', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/equipment/);
  const bars = page.getByTestId('tl-roll');
  await expect(bars).toHaveCount(3);
  await bars.nth(0).hover();
  await expect(page.getByTestId('tl-tip')).toContainText('E2E · 롤 R1');
  await expect(page.getByTestId('tl-tip')).toContainText('bar 6');
  await bars.nth(0).click();
  await bars.nth(2).click();
  await expect(page.getByRole('complementary', { name: '선택한 롤' })).toContainText('선택한 롤 (2)');
  await page.getByTestId('tl-open').click();
  await expect(page).toHaveURL(/\/roll\/E2E\?.*only=R1%2CR3/);
  await expect(page.getByTestId('only-rolls')).toContainText('2개만');
  await expect(page.getByTestId('roll-summary-title')).toContainText('R1');
  await page.getByTestId('only-rolls').getByRole('button', { name: '전체 보기' }).click();
  await expect(page.getByTestId('only-rolls')).toHaveCount(0);
});

test('② colour metric and model filter live in the URL', async ({ page }) => {
  await page.goto('/equipment?metric=Bow&model=P1');
  await expect(page.locator('#tl-metric')).toHaveValue('Bow');
  await expect(page.locator('#tl-model')).toHaveValue('P1');
  await expect(page.getByTestId('tl-roll')).toHaveCount(3);
  await page.locator('#tl-model').selectOption('');
  await expect(page).not.toHaveURL(/model=/);
});
