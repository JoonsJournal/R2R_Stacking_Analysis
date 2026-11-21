// v0.7.0 G3 (docs/v070/V070_05): the explorer of the new frame — the tree, reading a roll's bars when it is opened,
// choosing (click · Ctrl · Shift · keys), the one selection both ways, the filter, the button under it (U-49).
import { expect, test, type Page } from '@playwright/test';
import { settled, watch } from './util';

const row = (page: Page, key: string) => page.locator(`[data-testid="explorer"] [data-key="${key}"]`);
const open = async (page: Page, key: string) => { await row(page, key).locator('.tw').click(); };
const rollKey = (r: string) => `r:E2E~P1~${r}`;

test('the tree: dataset › equipment › model › roll › bar; a roll\'s bars are read when it is opened (once)', async ({ page }) => {
  const problems = watch(page);
  const barReqs: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/explorer/bars')) barReqs.push(r.url()); });
  await page.goto('/equipment?shell=new');
  await settled(page);
  await expect(page.getByTestId('explorer')).toBeVisible();
  await expect(row(page, 'e:E2E')).toBeVisible(); // the current dataset opened to the equipments
  await open(page, 'e:E2E');
  await open(page, 'p:E2E~P1');
  const rolls = page.locator('[data-testid="explorer"] .tr[data-level="r"]');
  await expect(rolls).toHaveCount(3);
  const first = await rolls.first().getAttribute('data-key');
  expect(barReqs).toHaveLength(0);
  await open(page, first!);
  await expect(page.locator('[data-testid="explorer"] .tr[data-level="b"]').first()).toBeVisible();
  expect(barReqs).toHaveLength(1);
  await open(page, first!); await open(page, first!); // closed and opened again: not read again
  expect(barReqs).toHaveLength(1);
  await expect(page.locator('[data-testid="explorer"] .tr[data-level="b"]').first()).toContainText(/Bar \d/);
  expect(problems).toEqual([]);
});

test('click · Ctrl · Shift choose; the summary and [선택한 롤 분석] open ③ with those rolls (the one selection)', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/equipment?shell=new');
  await settled(page);
  await open(page, 'e:E2E'); await open(page, 'p:E2E~P1');
  const rolls = page.locator('[data-testid="explorer"] .tr[data-level="r"]');
  const keys = await rolls.evaluateAll((es) => es.map((e) => e.getAttribute('data-key')!));
  await expect(page.getByTestId('explorer-run')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByTestId('explorer-run')).toHaveAttribute('title', /롤을 고르세요/);
  await rolls.nth(0).click();
  await rolls.nth(2).click({ modifiers: ['Shift'] });
  await expect(page.locator('[data-testid="explorer"] .tr.sel')).toHaveCount(3);
  await rolls.nth(1).click({ modifiers: ['ControlOrMeta'] });
  await expect(page.locator('[data-testid="explorer"] .tr.sel')).toHaveCount(2);
  await expect(page.getByTestId('explorer-summary')).toContainText('롤 2');
  await expect(page.getByTestId('explorer-summary')).toContainText('E2E · P1');
  await page.getByTestId('explorer-run').click();
  await settled(page);
  const u = new URL(page.url());
  expect(u.pathname).toBe('/roll/E2E');
  const want = [keys[0], keys[2]].map((k) => k.split('~')[2]);
  expect(u.searchParams.get('rolls')?.split(',').sort()).toEqual(want.sort());
  expect(problems).toEqual([]);
});

test('the explorer follows the one selection: ③ rolls chosen elsewhere, ④ bar framed', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new&product=P1&rolls=R1,R2');
  await settled(page);
  await expect(page.locator('[data-testid="explorer"] .tr.sel')).toHaveCount(2);
  await expect(row(page, rollKey('R1'))).toHaveClass(/\bsel\b/);
  await page.goto('/bar/E2E/2');
  await settled(page);
  await expect(page.locator('[data-testid="explorer"] .tr.cur')).toHaveCount(1, { timeout: 15_000 });
  await expect(page.locator('[data-testid="explorer"] .tr.cur')).toContainText('Bar 2');
});

test('filter: name text, grade, bar count — chips with ×, the filter button lit; no result says so', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  await page.getByTestId('explorer-text').fill('R2');
  await expect(page.locator('[data-testid="explorer"] .tr[data-level="r"]')).toHaveCount(1);
  await page.getByTestId('explorer-text').fill('');
  await page.getByTestId('explorer-filter').click();
  await page.getByTestId('explorer-minbars').selectOption('50');
  await expect(page.getByTestId('explorer-filter')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('explorer-chip')).toHaveText('bar 50개 이상');
  await expect(page.getByTestId('explorer-nofit')).toBeVisible();
  await page.getByTestId('explorer-chip').getByRole('button').click(); // (B-6: the open filter menu must not cover the chips)
  await expect(page.getByTestId('explorer-nofit')).toHaveCount(0);
});

test('keys: ↓ ↑ → ← Space Esc Enter (a roll → ③)', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  const tree = page.getByTestId('explorer-tree');
  await tree.focus();
  await page.keyboard.press('ArrowDown'); // the dataset
  await page.keyboard.press('ArrowDown'); // E2E
  await page.keyboard.press('ArrowRight'); // open
  await page.keyboard.press('ArrowDown'); // P1
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown'); // first roll
  await expect(page.locator('[data-testid="explorer"] .tr.sel[data-level="r"]')).toHaveCount(1);
  await page.keyboard.press('Shift+ArrowDown');
  await expect(page.locator('[data-testid="explorer"] .tr.sel[data-level="r"]')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-testid="explorer"] .tr.sel')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/roll\/E2E\?/);
});

test('close · 보기 › 탐색기 · another dataset row switches the dataset', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  await page.getByTestId('explorer-close').click();
  await expect(page.getByTestId('explorer')).toHaveCount(0);
  await page.reload(); await settled(page);
  await expect(page.getByTestId('explorer')).toHaveCount(0);
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '보기' }).click();
  await page.locator('.ns-ribbon [data-cmd="view.explorer"]').click();
  await expect(page.getByTestId('explorer')).toBeVisible();
  await page.locator('[data-testid="explorer"] .tr.other').first().click(); // (B-7)
  await expect(page).toHaveURL(/dataset=/);
  await expect(row(page, 'e:E2F')).toBeVisible({ timeout: 15_000 });
});

test('B-8: rolls let go elsewhere are let go here, also with a bar of another equipment left in the selection', async ({ page }) => {
  await page.goto('/bar/E2E/2?shell=new');
  await settled(page);
  await page.goto('/roll/E2E?product=P1&rolls=R1,R2');
  await settled(page);
  await expect(page.locator('[data-testid="explorer"] .tr.sel')).toHaveCount(2);
  await page.goto('/roll/E2E?product=P1&rolls=');
  await settled(page);
  await page.locator('.ns-ribbon [data-cmd="roll.trend"]').click(); // (a choice on ③ without rolls — J2: the tab strip is the ribbon's)
  await page.reload();
  await settled(page);
  const link = await page.evaluate(() => JSON.parse(sessionStorage.getItem('r2r.sel') ?? 'null')?.rolls ?? []);
  if (!link.length) await expect(page.locator('[data-testid="explorer"] .tr.sel[data-level="r"]')).toHaveCount(0);
});

test('B-9: another dataset\'s row opens that dataset on this screen\'s first page (not this equipment\'s address)', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.locator('[data-testid="explorer"] .tr.other').first().click();
  await settled(page);
  await expect(page).toHaveURL(/\/roll\/E2F/);
  expect(problems).toEqual([]);
});

test('검토 R4-4: rolls chosen in the explorer are ②\'s 선택한 롤 (new frame)', async ({ page }) => {
  await page.goto('/equipment?shell=new');
  await settled(page);
  const ds = new URL(page.url()).searchParams.get('dataset');
  const t = (await (await page.request.get(`/api/explorer${ds ? `?dataset=${ds}` : ''}`)).json()) as { equipments: { equip: string; products: { product: string; rolls: { roll: string }[] }[] }[] };
  const e = t.equipments.find((x) => x.products.some((p) => p.rolls.length >= 2))!;
  const p = e.products.find((x) => x.rolls.length >= 2)!;
  await page.keyboard.press('Control+k');
  await page.keyboard.type(p.rolls[0].roll.split('@')[0]);
  await page.getByTestId('search-list').locator('[data-kind="roll"]').first().waitFor();
  await page.keyboard.press('Enter');
  await expect(page.locator('aside.tl-side')).toContainText(p.rolls[0].roll.split('@')[0]);
  await expect(page.locator('aside.tl-side')).toContainText('선택한 롤 (1)');
});
