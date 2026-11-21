// v0.7.0 G0 (plan 2.2): one mark at the end of the address picks the frame, remembered in this browser; the screens
// under it (address, dataset) stay as they are. The rc8 specs run on the old frame (playwright.config VITE_R2R_SHELL).
import { expect, test } from '@playwright/test';
import { settled, watch } from './util';

test('?shell=new opens the new frame; [옛 틀] goes back and is remembered; ?shell=new comes back', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await expect(page.locator('[data-shell="new"]')).toBeVisible();
  await expect(page.getByTestId('roll-summary-title')).toBeVisible(); // the screen itself is untouched
  await expect(page.getByRole('navigation', { name: '분석 단계' })).toHaveCount(0);

  await page.getByTestId('shell-to-old').click();
  await expect(page.getByRole('navigation', { name: '분석 단계' })).toBeVisible();
  await expect(page.locator('[data-shell="new"]')).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('shell')).toBeNull(); // the stale mark is dropped
  expect(new URL(page.url()).pathname).toBe('/roll/E2E');

  await page.reload();
  await settled(page);
  await expect(page.getByRole('navigation', { name: '분석 단계' })).toBeVisible(); // remembered

  await page.goto('/equipment?shell=new');
  await settled(page);
  await expect(page.locator('[data-shell="new"]')).toBeVisible();
  await page.goto('/cause');
  await settled(page);
  await expect(page.locator('[data-shell="new"]')).toBeVisible(); // remembered the other way
  expect(problems).toEqual([]);
});

test('new frame: the five screens open and the screen buttons go to them', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/data?shell=new');
  await settled(page);
  const tabs = page.getByRole('navigation', { name: '리본 탭' });
  for (const [label, path] of [['설비 분석', '/equipment'], ['롤 분석', '/roll/'], ['Bar 분석', '/bar/'], ['원인 분석', '/cause'], ['데이터', '/data']] as const) {
    await tabs.getByRole('button', { name: label, exact: true }).click();
    await settled(page);
    await expect(page).toHaveURL(new RegExp(path.replace(/\//g, '\\/')));
    await expect(page.locator('[data-shell="new"]')).toBeVisible();
  }
  expect(problems).toEqual([]);
});
