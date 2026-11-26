// v0.7.0 H7 (docs/v070/V070_06 5 · 7장): 시작 (the four analyses, 모니터링 greyed, the places seen last) and 발표 보기 (explorer ·
// detail folded, ribbon to its tab row, the frame's letters larger, Esc gives back what was open; no zoom on the charts — B-13).
import { expect, test } from '@playwright/test';
import { settled, watch } from './util';

test('시작 on a first visit to /, its four analyses and 모니터링 greyed; again from the tab row', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/?shell=new');
  await settled(page);
  await expect(page.getByTestId('start')).toBeVisible();
  await expect(page.getByTestId('start-mon')).toHaveAttribute('aria-disabled', 'true');
  await page.getByTestId('start-ro').click();
  await expect(page).toHaveURL(/\/roll\/E2E/);
  await expect(page.getByTestId('start')).toHaveCount(0);
  await page.getByTestId('doc-start').click();
  await expect(page.getByTestId('start')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('start')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('a link to a screen does not open 시작', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await expect(page.getByTestId('start')).toHaveCount(0);
});

// (rc1 field F8: 발표 보기 is off in this build — its reason said; these two come back with the fix in 8단계)
test.skip('발표 보기 folds and Esc gives back; the charts are not zoomed (B-13)', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '보기' }).click();
  await page.locator('.ns-ribbon [data-cmd="view.present"]').click();
  await expect(page.getByTestId('explorer')).toBeHidden();
  await expect(page.locator('.ns-ribbon .rbn')).toBeHidden();
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.ns-scroll')!).zoom)).toBe('1');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('explorer')).toBeVisible();
  await expect(page.locator('.ns-ribbon .rbn')).toBeVisible();
});

test('시작 steps aside when another screen is chosen elsewhere (explorer)', async ({ page }) => {
  await page.goto('/?shell=new');
  await settled(page);
  await expect(page.getByTestId('start')).toBeVisible();
  const tree = page.getByTestId('explorer');
  await tree.locator('[data-key="e:E2E"] .tw').click();
  await tree.locator('[data-key="p:E2E~P1"] .tw').click();
  await tree.locator('.tr[data-level="r"]').first().click();
  await page.getByTestId('explorer-run').click();
  await expect(page).toHaveURL(/\/roll\/E2E/);
  await expect(page.getByTestId('start')).toHaveCount(0);
});

test.skip('B-14: a reload in 발표 보기 leaves nothing folded behind', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '보기' }).click();
  await page.locator('.ns-ribbon [data-cmd="view.present"]').click();
  await expect(page.getByTestId('explorer')).toBeHidden();
  await page.reload();
  await settled(page);
  await expect(page.getByTestId('explorer')).toBeVisible();
  await expect(page.locator('.ns-ribbon .rbn')).toBeVisible();
});

test('rc1 field F8: 발표 보기 is off in this build with its reason — pressing it folds nothing', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '보기' }).click();
  const b = page.locator('.ns-ribbon [data-cmd="view.present"]');
  await expect(b).toHaveAttribute('aria-disabled', 'true');
  await expect(b).toHaveAttribute('title', /이번 판에서는 준비 중/);
  await b.click({ force: true });
  await expect(page.getByTestId('explorer')).toBeVisible();
  await expect(page.locator('.ns-ribbon .rbn')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-present'))).toBe(false);
});
