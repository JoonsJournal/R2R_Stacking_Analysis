// Parity view (D2 2.8): 홀수층 / 짝수층 shows only that parity's layers — ④ 3D keeps their slots (same height and
// outline), steps go over them, [나머지 층 흐리게 겹치기] brings the others back faint; the profiles draw that
// parity's points; the ③ layer heatmap redraws with only those rows. Fixture: scripts/e2e_fixture.py (120 layers).
import { expect, type Page, test } from '@playwright/test';
import { heatmapFirst } from './util';

heatmapFirst();

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';

async function box(page: Page) {
  const v = page.getByTestId('bar-3d');
  await expect(v).toHaveAttribute('data-box-top', /\d/);
  await page.waitForTimeout(400);
  return [Number(await v.getAttribute('data-box-top')), Number(await v.getAttribute('data-box-bottom'))];
}

test.use({ viewport: { width: 1440, height: 900 } });

test('④ 홀수층: 60 of 120 layers drawn in their own slots, the same outline as 전체; ghost brings the even ones back faint', async ({ page }) => {
  await page.goto(`${BAR}?layer=60`);
  const v = page.getByTestId('bar-3d');
  await expect(v).toHaveAttribute('data-drawn', '120');
  const all = await box(page);
  await expect(page.getByTestId('ghost')).toBeDisabled(); // 전체: nothing to ghost
  await page.getByTestId('parity-select').getByRole('button', { name: '홀수층' }).click();
  await expect(v).toHaveAttribute('data-drawn', '60');
  await expect(v).toHaveAttribute('data-faint', '0');
  const odd = await box(page);
  expect(odd[0]).toBeCloseTo(all[0], 0); // the stack keeps its height: hidden layers leave their slots empty
  expect(odd[1]).toBeCloseTo(all[1], 0);
  await expect(page.getByLabel('층 번호 (Enter)')).toHaveValue('59'); // layer 60 was hidden → 59 (a tie goes down)
  await expect(page.getByTestId('ab-parity')).toHaveAttribute('title', /지수는 이 홀짝 층만으로 계산/);
  // the profiles: odd points only
  for (const col of ['tx', 'ty', 's', 'theta']) await expect(page.getByTestId(`profile-${col}`)).toHaveAttribute('data-points', '60');
  // ghost on: the even layers faint in the 3D and the profiles; the indices do not change
  const tilt = await page.getByTestId('card-tilt').locator('.v').innerText();
  await page.getByTestId('ghost').check();
  await expect(page).toHaveURL(/ghost=1/);
  await expect(v).toHaveAttribute('data-drawn', '120');
  await expect(v).toHaveAttribute('data-faint', '60');
  await expect(page.getByTestId('card-tilt').locator('.v')).toHaveText(tilt);
  await page.getByTestId('parity-select').getByRole('button', { name: '전체' }).click();
  await expect(page.getByTestId('ghost')).toBeDisabled();
  await expect(v).toHaveAttribute('data-faint', '0');
});

test('④ steps go over the shown layers: ↑/↓, slider, "홀수층 k / 60"; the next bar (PageDown) keeps 홀수층', async ({ page }) => {
  await page.goto(`${BAR}?layer=59&parity=odd`);
  const num = page.getByLabel('층 번호 (Enter)');
  await expect(num).toHaveValue('59');
  await expect(page.getByTestId('layer-count')).toHaveText('/ 120층 · 홀수층 30 / 60');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ArrowUp');
  await expect(num).toHaveValue('61');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(num).toHaveValue('41');
  await expect(page.getByTestId('layer-count')).toHaveText('/ 120층 · 홀수층 21 / 60');
  await expect(page.getByLabel('층 k 슬라이더')).toHaveAttribute('max', '59');
  await num.fill('80');
  await num.press('Enter');
  await expect(num).toHaveValue('79'); // a hidden layer typed → the nearest shown one (tie: the lower)
  await page.getByLabel('위 층').click();
  await expect(num).toHaveValue('81');
  // PageDown = the next bar (as before); the layer number and 홀수층 stay
  await page.keyboard.press('PageDown');
  await expect(page.locator('.bar-head .panel-title')).toHaveText('Bar2');
  await expect(page).toHaveURL(/parity=odd/);
  await expect(num).toHaveValue('81');
  await expect(page.getByTestId('bar-3d')).toHaveAttribute('data-drawn', '60');
});

test('③ layer heatmap 홀수층: 60 rows of odd layer numbers (no blank rows), hover and click give the real layer', async ({ page }) => {
  await page.goto('/roll/E2E?rolls=R1&parity=odd');
  const panel = page.getByTestId('lh-panel').first();
  await expect(panel).toHaveAttribute('data-rows', '60');
  await expect(panel).toHaveAttribute('data-first', '1');
  await expect(panel).toHaveAttribute('data-last', '119');
  await expect(panel.locator('.lh-axis')).toContainText('119층');
  await panel.locator('canvas').first().scrollIntoViewIfNeeded();
  const cv = (await panel.locator('canvas').first().boundingBox())!;
  for (const fy of [0.11, 0.37, 0.53, 0.83]) { // off the row boundaries
    await page.mouse.move(cv.x + cv.width - 6, cv.y + cv.height * fy);
    await page.waitForTimeout(150); // the tooltip follows the pointer on the next render
    const tip = await panel.locator('.mx-tip').innerText();
    const layer = Number(/ · (\d+)층 · /.exec(tip)?.[1]);
    expect(layer % 2, tip).toBe(1);
  }
  await page.mouse.move(cv.x + cv.width - 6, cv.y + cv.height * 0.53);
  await page.waitForTimeout(150);
  const tip = await panel.locator('.mx-tip').innerText();
  const layer = /(\d+)층/.exec(tip.split(' · ')[1])![1];
  await page.mouse.dblclick(cv.x + cv.width - 6, cv.y + cv.height * 0.53); // RC5 2.2: a double click opens ④ at that layer
  await expect(page).toHaveURL(new RegExp(`/bar/u/.*layer=${layer}`));
  await expect(page.getByLabel('층 번호 (Enter)')).toHaveValue(layer);
  // 짝수층 and 전체
  await page.goto('/roll/E2E?rolls=R1&parity=even');
  await expect(page.getByTestId('lh-panel').first()).toHaveAttribute('data-rows', '60');
  await expect(page.getByTestId('lh-panel').first()).toHaveAttribute('data-first', '2');
  await page.goto('/roll/E2E?rolls=R1,R2&parity=odd&hm_v=diff');
  await expect(page.getByTestId('lh-panel').first()).toHaveAttribute('data-rows', '60'); // 차이: the same layers
  await page.goto('/roll/E2E?rolls=R1&parity=all');
  await expect(page.getByTestId('lh-panel').first()).toHaveAttribute('data-rows', '120');
});

test('③ → ④ → ③ keeps 홀수층 and the ghost box; the heatmap never ghosts', async ({ page }) => {
  await page.goto(`${BAR}?layer=59&parity=odd&ghost=1`);
  await expect(page.getByTestId('ghost')).toBeChecked();
  await page.getByRole('button', { name: '③ 롤 보기로' }).click();
  await expect(page).toHaveURL(/parity=odd/);
  await expect(page).toHaveURL(/ghost=1/);
  await expect(page.getByTestId('lh-panel').first()).toHaveAttribute('data-rows', '60'); // ghost does not apply here
  const panel = page.getByTestId('lh-panel').first();
  await panel.locator('canvas').first().scrollIntoViewIfNeeded();
  const cv = (await panel.locator('canvas').first().boundingBox())!;
  await page.mouse.dblclick(cv.x + cv.width - 6, cv.y + cv.height * 0.53); // RC5 2.2: a double click opens ④ (a click selects)
  await expect(page).toHaveURL(/\/bar\/u\/.*parity=odd/);
  await expect(page.getByTestId('ghost')).toBeChecked();
  await expect(page.getByTestId('bar-3d')).toHaveAttribute('data-faint', '60');
  expect(Number(await page.getByLabel('층 번호 (Enter)').inputValue()) % 2).toBe(1);
});
