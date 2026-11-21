// v0.7.0 H2 (docs/v070/V070_08 1 · 2장): the new frame's quick menus — one order, 상세 보기 first, the explorer's rows, the
// document tabs, every other place our menu (a text field keeps the browser's). The old frame's menus stay rc8's.
import { expect, test } from '@playwright/test';
import { settled, watch } from './util';

const items = (page: import('@playwright/test').Page) => page.getByTestId('ctx-menu').locator('[role="menuitem"]');

test('explorer row: chosen first, then 상세 보기 · 분석 · 고르기 · 편집(숨기기 · 삭제 흐림 + 까닭) · 속성', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/equipment?shell=new');
  await settled(page);
  const tree = page.getByTestId('explorer');
  await tree.locator('[data-key="e:E2E"] .tw').click();
  await tree.locator('[data-key="p:E2E~P1"] .tw').click();
  const roll = tree.locator('.tr[data-level="r"]').first();
  await roll.click({ button: 'right' });
  await expect(roll).toHaveClass(/\bsel\b/);
  await expect(items(page).first()).toHaveText('상세 보기두 번 클릭');
  await expect(items(page).filter({ hasText: '목록에서 숨기기' })).toBeDisabled();
  await expect(items(page).filter({ hasText: '데이터 세트에서 삭제' })).toHaveAttribute('title', /U-45/);
  await items(page).filter({ hasText: 'FP 연속 차트에서 열기' }).click();
  await expect(page).toHaveURL(/\/roll\/E2E/);
  expect(problems).toEqual([]);
});

test('document tab menu; any other place gives our menu; a text field keeps the browser\'s', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  await page.goto('/roll/E2E');
  await settled(page);
  await page.locator('.ns-dtabs .dt').first().click({ button: 'right' });
  await expect(items(page)).toHaveText(['닫기가운데 클릭', '다른 탭 닫기', '오른쪽 탭 닫기', '이 탭 하나 더', '별도 창으로']);
  await items(page).filter({ hasText: '다른 탭 닫기' }).click();
  await expect(page.locator('.ns-dtabs .dt')).toHaveCount(1);
  await page.locator('.ns-status').click({ button: 'right', position: { x: 5, y: 5 } });
  await expect(page.getByTestId('ctx-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('explorer-text').click({ button: 'right' });
  await expect(page.getByTestId('ctx-menu')).toHaveCount(0);
});
