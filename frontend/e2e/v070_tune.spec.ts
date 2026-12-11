// 8단계 §2-5 (시안 7): 조정 요약 — the 2판 modal from the ribbon: ① 받을 때 한 일 as the 시안's cards (the load's own record — no
// new reckoning) and the two reading boxes, or "no record" for a data set loaded before the record · ② 기준 조정용 수 · [닫기].
import { expect, test } from '@playwright/test';
import { settled } from './util';

test('조정 요약: the cards from the load record (or none) · the reading boxes · the second tab · 닫기', async ({ page }) => {
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.tool"]').click();
  await page.locator('.core-ribbon [data-cmd="baro.tool.tune"]').first().click();
  const m = page.getByTestId('tune');
  await expect(m).toBeVisible();
  await expect(m.getByTestId('tune-load').or(m.getByTestId('tune-none'))).toBeVisible({ timeout: 20_000 });
  if (await m.getByTestId('tune-load').count()) {
    for (const k of ['bars', 'dup', 'layers', 'ng']) await expect(m.getByTestId(`tune-card-${k}`)).toBeVisible();
    await expect(m.getByTestId('tune-help-read')).toBeVisible();
    await expect(m.getByTestId('tune-help-change')).toBeVisible();
  }
  await m.getByTestId('tune-tab-tune').click();
  await expect(m.getByTestId('tune-tune')).toBeVisible();
  await m.getByTestId('tune-close').click();
  await expect(page.getByTestId('tune')).toHaveCount(0);
});
