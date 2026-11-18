// RC6 7-1 겹쳐 보기 (RC6_DESIGN_ROLL_TREND 9.2): the tool row's [겹쳐 보기] opens the overlay window — every bar on one layer
// axis, rows by [카메라별 | 모드별]; a click on a line selects that bar in the main view. File fixture.
import { expect, test } from '@playwright/test';
import { watch } from './util';

test('7-1 겹쳐 보기: rows per camera axis or per mode, a line clicked selects its bar', async ({ page }) => {
  const problems = watch(page);
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  await page.getByTestId('fprun-overlay').click();
  const ov = page.getByTestId('overlay');
  await expect(ov).toBeVisible({ timeout: 30000 });
  expect(Number(await ov.getAttribute('data-bars'))).toBeGreaterThan(1);
  expect(Number(await ov.getAttribute('data-rows'))).toBeGreaterThanOrEqual(8);
  const cv = page.getByTestId('overlay-canvas').first();
  const b = (await cv.boundingBox())!;
  let at = -1;
  for (let y = 3; y < b.height - 3; y += 2) {
    await page.mouse.move(b.x + b.width * 0.5, b.y + y);
    await page.waitForTimeout(40); // (the hover drawn for this place, not the last)
    if (await page.getByTestId('overlay-row').first().getByTestId('overlay-hover').count()) { at = y; break; } // (this row's hover only)
  }
  expect(at).toBeGreaterThan(0);
  const name = (await page.getByTestId('overlay-row').first().getByTestId('overlay-hover').textContent())!;
  await page.mouse.click(b.x + b.width * 0.5, b.y + at);
  await expect(page).toHaveURL(/sel=/);
  expect(decodeURIComponent(page.url())).toContain(name);
  await page.getByTestId('fprun-rows-modes').click();
  await expect(ov).toHaveAttribute('data-kind', 'modes');
  await expect(ov).toHaveAttribute('data-rows', '8');
  expect(problems).toEqual([]);
});
