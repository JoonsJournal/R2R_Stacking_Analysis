// rc8 첫날(S7-198 §3 ① ③): the two one pages behind their switches ('현장 카드를 판 대로' › 진단 한 장 · 원인 분석 한 장) on the e2e
// fixture — on: 진단 draws its one page (head · panels · the evidence as many as the answer's lines) and [자세히 ▸] gives the old
// panel; 원인 분석 draws its one page (a tile a finding, or the folded line when none) and [자세히 ▸] gives the old body. Off is
// v070_order5_window (diag) and the old cause specs — they pin the switches to '0'.
import { expect, type Page, test } from '@playwright/test';
import { settled, watch } from './util';

const row = (page: Page, level: number, text?: string) =>
  page.locator(`[role=treeitem][aria-level="${level}"]`, text ? { hasText: text } : {}).first();

async function start(page: Page, on: string[]) {
  await page.addInitScript((keys: string[]) => { for (const k of keys) localStorage.setItem(`anda.baro.cardPlate.${k}`, '1'); }, on);
  await page.goto('/?shell=v07');
  await settled(page);
  const s = page.getByTestId('start');
  if (await s.count()) await s.locator('[data-cmd="dialog.close"]').click();
  for (const [level, name] of [[2, 'E2E'], [3, 'P1']] as const) {
    const r = row(page, level, name);
    await expect(r).toBeVisible({ timeout: 30_000 });
    if ((await r.getAttribute('aria-expanded')) !== 'true') await r.locator('.core-fold').click();
  }
}

test('진단 한 장(켬): 머리 · 패널 넷 · 근거 = 답의 줄 수 · [자세히 ▸] → 옛 패널', async ({ page }) => {
  test.setTimeout(180_000);
  const problems = watch(page);
  await start(page, ['diag']);
  await row(page, 3, 'P1').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.roll"]').click();
  await page.locator('.core-ribbon [data-cmd="open.rolldiag"]').click();
  const d1 = page.getByTestId('d1');
  await expect(d1).toBeVisible({ timeout: 120_000 });
  for (const t of ['d1-head', 'd1-film', 'd1-along', 'd1-margin', 'd1-where', 'd1-evidence', 'd1-foot']) await expect(d1.getByTestId(t)).toHaveCount(1);
  const n = await d1.getByTestId('d1-ev').count();
  await expect(d1.getByTestId('d1-evidence')).toContainText(`근거 ${n} 줄`);
  await d1.getByTestId('d1-old').click();
  await expect(page.locator('[data-testid=diag-panel][data-level]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('d1')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('원인 분석 한 장(켬): 타일 또는 접힌 한 줄 · [자세히 ▸] → 옛 몸', async ({ page }) => {
  test.setTimeout(240_000);
  const problems = watch(page);
  await start(page, ['cause']);
  await row(page, 2, 'E2E').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.cause"]').click();
  await page.locator('.core-ribbon [data-cmd="open.causean"]').click();
  const c1 = page.getByTestId('c1');
  await expect(c1).toBeVisible({ timeout: 180_000 });
  await expect(c1.getByTestId('c1-head')).toHaveCount(1);
  const tiles = await c1.getByTestId('c1-tile').count(), folded = await c1.getAttribute('data-folded');
  expect(tiles > 0 || folded === '1').toBe(true);
  if (tiles > 0) { await expect(c1.getByTestId('c1-where')).toHaveCount(1); await expect(c1.getByTestId('c1-grade')).toHaveCount(0); }
  await c1.getByTestId('c1-old').click();
  await expect(page.getByTestId('cause-found')).toBeVisible({ timeout: 30_000 });
  expect(problems).toEqual([]);
});
