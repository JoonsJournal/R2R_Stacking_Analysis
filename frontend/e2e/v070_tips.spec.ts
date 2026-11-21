// v0.7.0 H3 (docs/v070/V070_08 3장): the frame's tooltips (0.3 s, name · what · why off) and the first line 설비 · 제품 모델 of the
// chart tooltips that exist (roll matrix · layer heatmap); the old frame's tooltips stay rc8's.
import { expect, test } from '@playwright/test';
import { settled } from './util';

test('a ribbon button says its name · what it does, an off one why; wheel and pointer-down close it', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.locator('.ns-ribbon [data-cmd="roll.trend"]').hover();
  await expect(page.getByTestId('frame-tip')).toContainText('롤 경향');
  await page.mouse.wheel(0, 100);
  await expect(page.getByTestId('frame-tip')).toHaveCount(0);
  await page.locator('.ns-ribbon [data-rtab="home"]').click();
  await page.locator('.ns-ribbon [data-cmd="ws.save"]').hover();
  await expect(page.getByTestId('frame-tip')).toContainText('시연 뒤');
  await expect(page.locator('.ns-ribbon [data-cmd="ws.save"]')).not.toHaveAttribute('title', /.+/); // (no second browser balloon)
});

test('the roll matrix tooltip starts with 설비 · 제품 모델 in the new frame only', async ({ page }) => {
  for (const [mark, who] of [['new', true], ['old', false]] as const) {
    await page.goto(`/roll/E2E?shell=${mark}`);
    await settled(page);
    const r = (await page.getByTestId('mx-main').first().boundingBox())!;
    await page.mouse.move(r.x + 30, r.y + 12);
    await page.mouse.move(r.x + 32, r.y + 14);
    await expect(page.locator('.mx-tip').first()).toBeVisible();
    if (who) await expect(page.getByTestId('tip-who')).toHaveText('E2E · P1');
    else await expect(page.getByTestId('tip-who')).toHaveCount(0);
  }
});
