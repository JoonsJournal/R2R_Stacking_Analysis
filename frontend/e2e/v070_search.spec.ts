// v0.7.0 J3 (docs/v070/V070_10 1.1): the title bar's search box — Ctrl + K, groups (기능 · 설비 · 제품 모델 · 롤 · Bar), Enter =
// chosen in the explorer (no analysis opened), Ctrl + Enter = opened, Tab = the explorer's filter, Esc; the old frame has none.
import { expect, type Page, test } from '@playwright/test';
import { settled } from './util';

type Tree = { equipments: { equip: string; products: { product: string; rolls: { roll: string }[] }[] }[] };
const first = async (page: Page) => {
  const ds = new URL(page.url()).searchParams.get('dataset');
  const t = (await (await page.request.get(`/api/explorer${ds ? `?dataset=${ds}` : ''}`)).json()) as Tree;
  const e = t.equipments[0]; const p = e.products[0];
  return { eq: e.equip, product: p.product, roll: p.rolls[0].roll };
};

test('Ctrl + K → an equipment → Enter chooses it in the explorer; the address stays', async ({ page }) => {
  await page.goto('/data?shell=new');
  await settled(page);
  const { eq } = await first(page);
  const before = page.url();
  await page.keyboard.press('Control+k');
  await expect(page.getByTestId('search-input')).toBeFocused();
  await page.keyboard.type(eq);
  await expect(page.getByTestId('search-list').locator('[data-group="eq"]')).toContainText(eq);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('search-list')).toHaveCount(0);
  await expect(page.locator('[data-testid="explorer"] .tr.sel').first()).toContainText(eq);
  expect(page.url()).toBe(before);
});

test('a roll → Enter chooses it; then "bar 1" finds that roll\'s Bar 1; Ctrl + Enter opens the roll', async ({ page }) => {
  await page.goto('/data?shell=new');
  await settled(page);
  const { roll } = await first(page);
  const code = roll.split('@')[0];
  await page.getByTestId('search-input').click();
  await page.keyboard.type(code);
  await page.getByTestId('search-list').locator('[data-kind="roll"]').first().waitFor();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-testid="explorer"] .tr.sel').first()).toContainText(code);
  await page.getByTestId('search-input').fill('bar 1');
  await expect(page.getByTestId('search-list').locator('[data-kind="bar"]').first()).toContainText('Bar 1');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-testid="explorer"] .tr.sel').first()).toContainText(/Bar\s*1\b/);
  await page.getByTestId('search-input').fill(code);
  await page.getByTestId('search-list').locator('[data-kind="roll"]').first().waitFor();
  await page.keyboard.press('Control+Enter');
  await expect(page).toHaveURL(/\/roll\/.*rolls=/);
});

test('a function by its name or an English word runs as the ribbon button; Tab filters; nothing found; Esc', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('heat');
  await expect(page.getByTestId('search-list').locator('[data-kind="cmd"]').first()).toContainText('층히트맵');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/tab=layers/);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('없는것zzzz');
  await expect(page.getByTestId('search-none')).toBeVisible();
  await page.keyboard.press('Enter'); // (nothing happens)
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('search-input')).toHaveValue('');
  await expect(page.getByTestId('search-list')).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('bar 3');
  await expect(page.getByTestId('search-list')).toBeVisible();
  await page.getByTestId('search-input').fill('E2E');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('explorer-text')).toHaveValue('E2E');
});

test('Ctrl + K from another input; the old frame has no search box', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.getByTestId('explorer-text').click();
  await page.keyboard.press('Control+k');
  await expect(page.getByTestId('search-input')).toBeFocused();
  await page.goto('/roll/E2E?shell=old');
  await settled(page);
  await expect(page.getByTestId('search-input')).toHaveCount(0);
});
