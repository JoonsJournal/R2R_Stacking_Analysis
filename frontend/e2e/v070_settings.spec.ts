// 8단계 §2-4 (시안 6): the 2판 frame's 설정 — a modal from the ribbon: 내 위치 (this browser's) changes the title chip at once and
// [처음 값으로] puts it back · 분석 기준 read only (no input) · 표시 · 설비 규격 (the shared ones — asked before a save) · 이 PC.
import { expect, test } from '@playwright/test';
import { settled } from './util';

test('내 위치 · the criteria read only · the shared panels · this PC', async ({ page }) => {
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.tool"]').click();
  await page.locator('.core-ribbon [data-cmd="baro.tool.settings"]').first().click();
  const m = page.getByTestId('setp');
  await expect(m).toBeVisible();
  await expect(m.getByRole('group', { name: '언어' }).getByRole('button')).toHaveCount(3);
  await expect(m.getByTestId('setp-lang-ko')).toHaveAttribute('aria-pressed', 'true');
  await expect(m.getByTestId('setp-foot')).toContainText('이 PC');
  await m.getByTestId('setp-where').selectOption('PH');
  await expect(page.getByTestId('where-me')).toHaveText('PH');
  await m.getByTestId('setp-defaults').click();
  await expect(m.getByTestId('setp-where')).toHaveValue('');
  await m.getByTestId('setp-criteria').click();
  await expect(m.getByTestId('setp-criteria-body').locator('tr').first()).toBeVisible();
  await expect(m.getByTestId('setp-criteria-body').locator('input, select, textarea')).toHaveCount(0);
  await m.getByTestId('setp-shared').click();
  await expect(m.getByTestId('setp-foot')).toContainText('모두에게');
  await expect(m.getByTestId('display-panel')).toBeVisible();
  await expect(m.getByTestId('sizes-panel')).toBeVisible();
  await m.getByTestId('setp-pc').click();
  await expect(m.getByTestId('setp-pc-body')).toContainText(/화면 \d+ × \d+ · 배율 \d\.\d/);
});
