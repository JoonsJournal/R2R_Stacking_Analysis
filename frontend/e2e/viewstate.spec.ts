// 화면 상태 유지 (PLAN common 1장, S1 · S2 · S3): ③ → ④ → back by the menu, by "③ 롤 보기로" and by the browser's back;
// the settings stay, the selection follows the bar seen on ④ (outlined), following can be turned off, the notice
// after following to another equipment and its way back, an address with values wins, [처음 상태로], ② keeps its zoom,
// a reload keeps all of it (this browser tab). The address logic itself: src/lib/viewState.test.ts.
import { expect, type Page, test } from '@playwright/test';
import { settled, watch, heatmapFirst } from './util';

heatmapFirst();

async function openACell(page: Page) {
  const cv = page.getByTestId('mx-main');
  await cv.scrollIntoViewIfNeeded();
  let k = 0;
  await expect(async () => {
    const b = (await cv.boundingBox())!;
    await page.mouse.click(k % 2 ? b.x + 8 + 12 * (k >> 1) : b.x + b.width - 8 - 12 * (k >> 1), b.y + 10);
    k++;
    await expect(page).toHaveURL(/\/bar\/u\//, { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByTestId('bar-pos')).toBeVisible(); // the bar seen (it becomes the target once drawn)
}
const uidOf = (url: string) => decodeURIComponent(new URL(url).pathname.replace('/bar/u/', ''));
const menu = (page: Page, label: string) => page.getByRole('navigation', { name: '분석 단계' }).getByRole('link', { name: label });

test('③ → ④ → ③ (menu · link · back): settings kept, the bar followed and outlined; following off keeps the old one', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?metric=Tilt&tab=chain');
  await settled(page);
  await expect(page.locator('#metric')).toHaveValue('Tilt');
  await openACell(page);
  const first = uidOf(page.url());
  await menu(page, '롤 보기').click();
  await expect(page).toHaveURL(/\/roll\/E2E\?/);
  let q = new URL(page.url()).searchParams;
  expect([q.get('metric'), q.get('tab'), q.get('sel')]).toEqual(['Tilt', 'chain', first]);
  await expect(page.getByTestId('mx-main')).toHaveAttribute('data-sel', first);
  await expect(page.getByTestId('tab-chain')).toHaveAttribute('aria-selected', 'true');
  // ④ next bar → "③ 롤 보기로": the outline moves to it
  await page.goBack();
  await expect(page).toHaveURL(/\/bar\/u\//);
  await expect(page.getByTestId('bar-pos')).toBeVisible();
  await page.getByTestId('bar-next').click();
  await expect.poll(() => uidOf(page.url())).not.toBe(first);
  const second = uidOf(page.url());
  await expect(page.getByTestId('bar-pos')).toBeVisible();
  await page.getByTestId('to-roll').click();
  await expect(page.getByTestId('mx-main')).toHaveAttribute('data-sel', second);
  q = new URL(page.url()).searchParams;
  expect([q.get('metric'), q.get('tab')]).toEqual(['Tilt', 'chain']);
  // following off: back from another bar, ③ as it was left
  await page.getByTestId('follow-toggle').uncheck();
  await openACell(page);
  for (let i = 0; i < 3 && uidOf(page.url()) === second; i++) {  // another bar than the one ③ shows
    await page.getByTestId('bar-next').click();
    await expect(page.getByTestId('bar-pos')).toBeVisible();
  }
  expect(uidOf(page.url())).not.toBe(second);
  await menu(page, '롤 보기').click();
  await expect(page.getByTestId('mx-main')).toHaveAttribute('data-sel', second);
  await page.getByTestId('follow-toggle').check();
  expect(problems).toEqual([]);
});

test('the notice after following to another equipment, and its way back; an address with values wins; 처음 상태로', async ({ page }) => {
  await page.goto('/roll/E2E?metric=Bow');
  await settled(page);
  await expect(page.locator('#metric')).toHaveValue('Bow'); // the address wins over a kept state
  await page.evaluate(() => sessionStorage.setItem('r2r.vs.notice', JSON.stringify({ to: 'E2F · R1 · Bar1', from: 'E2E', back: '/roll/E2E?metric=Twist' })));
  await page.reload();
  const n = page.getByTestId('follow-notice');
  await expect(n).toContainText('E2F · R1 · Bar1');
  await n.getByTestId('follow-back').click();
  await expect(page).toHaveURL(/\/roll\/E2E\?metric=Twist/);
  await expect(page.getByTestId('follow-notice')).toHaveCount(0);
  await page.getByTestId('reset-view').click();
  await expect(page).not.toHaveURL(/metric=/);
});

test('② keeps its zoom and settings when coming back by the menu, also after a reload', async ({ page }) => {
  await page.goto('/equipment?sort=name&metric=Tilt');
  await settled(page);
  await page.getByRole('button', { name: '확대' }).click();
  await expect(page.getByRole('button', { name: '축소' })).toBeEnabled();
  await menu(page, '롤 보기').click();
  await settled(page);
  await page.reload();
  await settled(page);
  await menu(page, '적층 설비 보기').click();
  await expect(page).toHaveURL(/sort=name/);
  await expect(page).toHaveURL(/metric=Tilt/);
  await expect(page.getByTestId('mx-main')).toHaveCount(0); // (the address changes ≈ 0.1 s before ③ leaves the page — RC8: a busy machine caught ③'s 축소 too)
  await expect(page.getByRole('button', { name: '축소' })).toBeEnabled(); // zoom kept
  await page.getByTestId('reset-view').click();
  await expect(page).not.toHaveURL(/sort=name/);
  await expect(page.getByRole('button', { name: '축소' })).toBeDisabled();
});

test('roll 1.2: left = stacked first (bar 1), right = the latest — matrix and layer heatmap', async ({ page }) => {
  await page.goto('/roll/E2E?metric=Tilt');
  await settled(page);
  const cv = page.getByTestId('mx-main');
  const b = (await cv.boundingBox())!;
  await page.mouse.click(b.x + 8, b.y + 10); // the first roll's leftmost cell
  await expect(page).toHaveURL(/\/bar\/u\/E2E%7CP1%7C20261023T080000%7CBar1%7CS1|\/bar\/u\/E2E\|P1\|20261023T080000\|Bar1\|S1/);
  await page.goBack();
  await settled(page);
  await expect(page.getByTestId('layer-heatmaps')).toContainText('bar 1 왼쪽');
});

test('S4 최근 본 위치: a bar and a roll recorded (a layer move is not), a click goes back there', async ({ page }) => {
  await page.goto('/bar/u/E2E|P1|20261023T080000|Bar1|S1?layer=30');
  await expect(page.getByTestId('bar-pos')).toBeVisible();
  await page.getByTestId('bar-next').click();
  await expect(page.getByTestId('bar-pos')).toContainText('2/');
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('mx-row').first()).toBeVisible();
  const r = page.getByTestId('recent');
  await r.locator('summary').click();
  const items = r.getByTestId('recent-item');
  await expect(items.first()).toContainText('③ E2E');
  await expect(items.nth(1)).toContainText('Bar2');
  await expect(items.nth(2)).toContainText('Bar1');
  await items.nth(2).click();
  await expect(page.getByTestId('bar-pos')).toContainText('1/');
});
