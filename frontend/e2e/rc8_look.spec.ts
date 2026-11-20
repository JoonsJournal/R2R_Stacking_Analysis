// RC8 묶음 A (U-8 · 회사 B2 · B15 · rc6 #23): one set looked at — the rolls chosen on ③ or ⑤ and the bar chosen in any
// view are what the menu opens on every screen; ⑤'s choice is ③'s (no [따로 두기]). File fixture (E2E: rolls R1 · R2).
import { expect, type Page, test } from '@playwright/test';
import { watch } from './util';

const menu = (page: Page, label: string) => page.getByRole('navigation', { name: '분석 단계' }).getByRole('link', { name: label });
const q = (page: Page, k: string) => new URL(page.url()).searchParams.get(k);

test('회사 B2: ③ two rolls → ⑤ shows both → ⑤ one roll → ③ by the menu shows that one; ⑤ by the menu keeps it (rc6 #23)', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  await page.goto('/roll/E2E?rolls=R1,R2&tab=fprun');
  await expect(page.locator('[data-testid="fprun-marks"]').first()).toBeVisible({ timeout: 30000 });
  await menu(page, '원인 분석').click();
  await expect(page).toHaveURL(/\/cause\?/);
  expect(q(page, 'eq')).toBe('E2E');
  expect(q(page, 'rolls')).toBe('R1,R2');
  await expect(page.getByTestId('cause-rolls')).toContainText('외 1개');
  await expect(page.getByTestId('cause-missing')).toHaveCount(0); // (before: rolls of the set could be "이 설비에 없는 롤")
  await page.getByTestId('cause-rolls-open').click();
  await page.getByTestId('cause-roll-list').locator('label', { hasText: 'R2' }).locator('input').uncheck();
  await expect.poll(() => q(page, 'rolls')).toBe('R1');
  await menu(page, '롤 보기').click();
  await expect(page).toHaveURL(/\/roll\/E2E\?/);
  expect(q(page, 'rolls')).toBe('R1'); // (before: ③'s own last rolls, R1,R2)
  await expect(page.getByTestId('tab-fprun')).toHaveAttribute('aria-selected', 'true'); // (③'s own settings kept)
  await menu(page, '원인 분석').click();
  await expect.poll(() => q(page, 'rolls')).toBe('R1'); // (before: no rolls in the address)
  await page.reload();
  await expect(page.getByTestId('cause-rolls')).toContainText('R1');
  expect(problems).toEqual([]);
});

test('회사 B15: a point chosen on ③ → ④ by the menu opens that bar and layer (not ④\'s last bar); ④ → ③ keeps the rolls', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/bar/E2E/1'); // (④ has a last bar of its own)
  await expect(page.getByTestId('bar-pos')).toBeVisible({ timeout: 30000 });
  await page.goto('/roll/E2E?rolls=R1,R2&tab=fprun');
  const cv = page.locator('[data-testid="fprun-marks"]').first();
  await expect(cv).toBeVisible({ timeout: 30000 });
  await cv.scrollIntoViewIfNeeded();
  const b = (await cv.boundingBox())!;
  await page.mouse.click(b.x + b.width * 0.7, b.y + b.height / 2);
  const m = /(Bar\d+)[^\d]*(\d+)층/.exec(await page.getByTestId('fprun-point').innerText())!;
  await menu(page, 'Bar 보기').click();
  await expect(page).toHaveURL(new RegExp(`/bar/u/[^?]*${m[1]}[^?]*\\?.*layer=${m[2]}`));
  await expect(page.getByTestId('bar-sel-layer')).toHaveAttribute('data-layer', m[2]);
  await page.getByTestId('to-roll').click();
  await expect(page).toHaveURL(/\/roll\/E2E\?/);
  expect(q(page, 'rolls')).toBe('R1,R2');
});

test('U-27: ③ 보정값 → ④ opens in 보정값; ④ Datum 상대값 → back on ③ the run chart shows Datum 상대값', async ({ page }) => {
  test.setTimeout(120_000);
  const pressed = async () => (await page.locator('[aria-pressed="true"], .seg .on').allInnerTexts()).filter((x) => /^(보정값|Datum 상대값|둘 다)$/.test(x.trim()));
  await page.goto('/roll/E2E?rolls=R1,R2&tab=fprun');
  const cv = page.locator('[data-testid="fprun-marks"]').first();
  await expect(cv).toBeVisible({ timeout: 30000 });
  await page.getByTestId('fprun').locator('button', { hasText: 'Datum 상대값' }).first().click();
  await page.getByTestId('fprun').locator('button', { hasText: '보정값' }).first().click();
  await cv.scrollIntoViewIfNeeded();
  const b = (await cv.boundingBox())!;
  await page.mouse.click(b.x + b.width * 0.4, b.y + b.height / 2);
  await page.getByRole('navigation', { name: '분석 단계' }).getByRole('link', { name: 'Bar 보기' }).click();
  await expect(page).toHaveURL(/\/bar\/u\//);
  await expect.poll(pressed).toEqual(['보정값']); // (before: ④'s own kind, Datum 상대값)
  await page.locator('button', { hasText: /^Datum 상대값$/ }).first().click();
  await page.getByTestId('to-roll').click();
  await expect(page).toHaveURL(/\/roll\/E2E/);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('r2r.vs.roll.fprun.value'))).toBe('"rel"');
});
