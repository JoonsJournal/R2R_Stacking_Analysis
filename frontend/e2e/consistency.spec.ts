// Screen consistency (rc5, 5단계): the analysis settings survive ② → ③ → ④ → ③ through the in-app links
// (badges, parity view, coordinate mode, colour range), and the same bar shows the same number in the ③
// matrix cell tooltip and on the ④ card (one stored value, Datum N = 20). Fixture: scripts/e2e_fixture.py.
import { expect, type Page, test } from '@playwright/test';
import { heatmapFirst } from './util';

heatmapFirst();

async function settled(page: Page) {
  await expect(page.getByText(/불러오는 중/)).toHaveCount(0, { timeout: 15_000 });
}

test('② → ③ → ④ → ③: badges, parity, coordinates and colour range are kept', async ({ page }) => {
  await page.goto('/equipment?range=fixed&parity=odd&coord=abs');
  await settled(page);
  await expect(page.getByTestId('ab-datum').first()).toHaveText('Datum N=20');
  await expect(page.getByTestId('ab-range').first()).toHaveText('색 범위 고정');
  // ② → ③ by the sidebar link
  await page.getByRole('link', { name: /롤 보기/ }).click();
  await expect(page).toHaveURL(/\/roll\//);
  for (const k of ['range=fixed', 'parity=odd', 'coord=abs']) await expect(page).toHaveURL(new RegExp(k));
  await settled(page);
  await expect(page.locator('#range')).toHaveValue('fixed');
  const lh = page.getByTestId('layer-heatmaps');
  await expect(lh.getByTestId('ab-parity')).toHaveText('홀수층만');
  await expect(lh.getByTestId('ab-range')).toHaveText('색 범위 고정');
  // ③ → ④: a cell of the first row (bar 1 at the right end)
  const cv = (await page.getByTestId('mx-main').boundingBox())!;
  await page.mouse.click(cv.x + cv.width - 6, cv.y + 8);
  await expect(page).toHaveURL(/\/bar\/u\//);
  for (const k of ['range=fixed', 'parity=odd', 'coord=abs']) await expect(page).toHaveURL(new RegExp(k));
  await settled(page);
  const bar = page.getByTestId('bar-page');
  await expect(bar.getByTestId('ab-datum')).toHaveText('Datum N=20');
  await expect(bar.getByTestId('ab-parity')).toHaveText('홀수층만');
  await expect(bar.getByTestId('ab-coord')).toHaveText('실제 좌표');
  await expect(bar.getByTestId('ab-range')).toHaveText('색 범위 고정');
  await expect(page.getByTestId('parity-select').getByRole('button', { name: '홀수층' })).toHaveClass(/on/);
  await expect(page.getByRole('group', { name: '좌표 표시' }).getByRole('button', { name: '실제 좌표' })).toHaveClass(/on/);
  await expect(page.locator('#bar-range')).toHaveValue('fixed');
  // ④ → ③
  await page.getByRole('button', { name: '③ 롤 보기로' }).click();
  await expect(page).toHaveURL(/\/roll\//);
  for (const k of ['range=fixed', 'parity=odd', 'coord=abs']) await expect(page).toHaveURL(new RegExp(k));
  await settled(page);
  await expect(page.getByTestId('layer-heatmaps').getByTestId('ab-parity')).toHaveText('홀수층만');
  await expect(page.locator('#range')).toHaveValue('fixed');
});

test('the same bar: ③ matrix cell tooltip = ④ card (Tilt, Bow)', async ({ page }) => {
  for (const [metric, card] of [['Tilt', 'tilt'], ['Bow', 'bow']] as const) {
    await page.goto(`/roll/E2E?metric=${metric}`);
    await settled(page);
    const cv = (await page.getByTestId('mx-main').boundingBox())!;
    await page.mouse.move(cv.x + cv.width - 6, cv.y + 8);
    const tip = page.locator('.mx-tip');
    await expect(tip).toBeVisible();
    const text = await tip.innerText();
    const value = new RegExp(`${metric} [^=]*= (-?\\d+\\.\\d+)`).exec(text)?.[1];
    const label = text.split(' · ')[0];
    expect(value, text).toBeTruthy();
    await page.mouse.click(cv.x + cv.width - 6, cv.y + 8);
    await expect(page).toHaveURL(/\/bar\/u\//);
    await settled(page);
    await expect(page.locator('.bar-head .panel-title')).toHaveText(label);
    await expect(page.getByTestId(`card-${card}`).locator('.v')).toContainText(value!);
  }
});
