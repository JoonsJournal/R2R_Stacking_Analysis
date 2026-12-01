// v0.7 2판 · G4 (ARCH_시험 G4 · ARCH_10 S-1 · S-6 · S-8) on the e2e fixture (equipment E2E · model P1 · rolls R1 – R3):
// S-1 three bars Ctrl + clicked → the right click → FP 연속 차트 (the bars' roll — one) · S-6 the window and its option come
// back after a reload · S-8 an analysis not moved opens in the old frame (rc8's) — its door comes back to the 2판 frame with
// its windows and the choice as they were (review G4 §2 ②).
import { expect, type Page, test } from '@playwright/test';
import { settled, watch } from './util';

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
async function frame(page: Page) {
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
}
async function openTo(page: Page, names: string[]) {
  for (const [i, name] of names.entries()) {
    const r = page.locator(`[role=treeitem][aria-level="${i + 2}"]`).filter({ has: page.locator('.core-row-label', { hasText: new RegExp(`^${name}$`) }) }).first();
    await expect(r).toBeVisible({ timeout: 30_000 });
    if ((await r.getAttribute('aria-expanded')) !== 'true') await r.locator('.core-fold').click();
  }
}
const bar = (page: Page, name: string) => page.locator('[role=treeitem][aria-level="5"]').filter({ has: page.locator('.core-row-label', { hasText: new RegExp(`^${name}$`) }) }).first();
const foot = (page: Page) => page.getByTestId('explorer-foot').innerText().then((x) => x.split('\n')[0]);

test('S-1: three bars Ctrl + clicked → the right click → FP 연속 차트 — their roll, the three bars', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  await frame(page);
  await openTo(page, ['E2E', 'P1', 'R1']);
  await bar(page, 'Bar 1').click();
  await bar(page, 'Bar 2').click({ modifiers: [MOD] });
  await bar(page, 'Bar 3').click({ modifiers: [MOD] });
  expect(await foot(page)).toBe('선택 bar 3');
  await bar(page, 'Bar 3').click({ button: 'right' });
  const menu = page.getByTestId('quick-menu');
  await expect(menu).toBeVisible();
  // (the 12-line menu — 차례 0: the roll windows are under '롤 분석 ▸' (open.in.tab.roll); bars picked read up to their roll — U-153)
  await menu.locator('[data-cmd="open.in.tab.roll"]').hover();
  await page.locator('[data-cmd="open.fprun"]:visible').first().click();
  const body = page.getByTestId('fprun-body').first();
  await expect(body.getByTestId('fprun-chart').first()).toBeVisible({ timeout: 60_000 });
  const win = page.locator('.core-win', { has: body }).first();
  await expect(win.locator('.core-win-count')).toHaveText('1개'); // (the bars' roll — one; a single roll draws no roll label)
  expect(await foot(page)).toBe('선택 bar 3'); // (the choice stays three bars)
  expect(problems).toEqual([]);
});

test('S-6: closed and opened again — the window and its value kind come back', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  await frame(page);
  await openTo(page, ['E2E', 'P1']);
  await page.locator('[role=treeitem][aria-level="4"]').first().click();
  await page.locator('.core-rbtn[data-cmd="open.fprun"]').first().click();
  const tools = () => page.locator('.core-win:has([data-testid=fprun-body]) .core-win-tools [data-cmd="opt.fprun.value"]');
  await expect(page.getByTestId('fprun-body').first().getByTestId('fprun-chart').first()).toBeVisible({ timeout: 60_000 });
  await tools().click();
  await page.locator('[data-list="opt.fprun.value"] [data-cmd="opt.fprun.value.raw"]').click();
  await expect(tools()).toContainText('측정값');
  await page.reload();
  await settled(page);
  await expect(page.getByTestId('fprun-body').first().getByTestId('fprun-chart').first()).toBeVisible({ timeout: 60_000 });
  await expect(tools()).toContainText('측정값');
  expect(await page.locator('.core-win:has([data-testid=fprun-body])').count()).toBe(1);
  expect(problems).toEqual([]);
});

test('S-8: to the old frame for an analysis not moved — the door back: the windows and the choice as they were', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  await frame(page);
  await openTo(page, ['E2E', 'P1']);
  await page.locator('[role=treeitem][aria-level="4"]').first().click();
  await page.locator('.core-rbtn[data-cmd="open.fprun"]').first().click();
  await expect(page.getByTestId('fprun-body').first().getByTestId('fprun-chart').first()).toBeVisible({ timeout: 60_000 });
  const before = await foot(page);
  await page.locator('.core-ribbon-tabs [data-tab="tab.roll"]').click();
  await page.locator('.core-ribbon [data-cmd="baro.roll.side"]').click(); // (not moved — rc8's roll screen in the old frame; 5단계 차례 7: 층 히트맵 · 애니메이션 are kinds now — 나란히 is the old row)
  await expect(page.getByTestId('frame-door')).toBeVisible({ timeout: 30_000 });
  expect(new URL(page.url()).pathname).toMatch(/^\/roll/);
  await page.getByTestId('frame-door').click();
  await expect(page.getByTestId('fprun-body').first().getByTestId('fprun-chart').first()).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => foot(page), { timeout: 15_000 }).toBe(before); // (the explorer's counts come a moment after the window — "bar 0" until then)
  expect(await page.locator('.core-win:has([data-testid=fprun-body])').count()).toBe(1);
  expect(problems).toEqual([]);
});
