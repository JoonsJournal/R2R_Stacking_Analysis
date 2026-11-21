// RC6 7 · 7.1 · 10.1 조작 10 · 11 · 6: the separate ③ FP run window never changes its own screen — the ways to Bar 보기
// (double click, [Bar 보기], the state line, the menu) move the main window; with the main window closed a new one opens;
// a span over bars → ④ goes within them. Fixture: scripts/e2e_fixture.py.
import { expect, type Page, test } from '@playwright/test';

async function setup(page: Page) {
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  const [det] = await Promise.all([page.context().waitForEvent('page'), page.getByTestId('fprun-place-detach').click()]);
  await det.waitForLoadState();
  const c = det.getByTestId('fprun-chart').first().locator('canvas').first();
  await expect(c).toBeVisible();
  return { det, c };
}

test('조작 10: from the separate window every way to Bar 보기 moves the main window; the separate window stays', async ({ page }) => {
  const { det, c } = await setup(page);
  const ways: [string, () => Promise<void>][] = [
    ['double click', async () => { const b = (await c.boundingBox())!; await det.mouse.dblclick(b.x + b.width * 0.3, b.y + b.height / 2); }],
    ['[Bar 보기]', async () => { const b = (await c.boundingBox())!; await det.mouse.click(b.x + b.width * 0.35, b.y + b.height / 2); await det.getByTestId('fprun-open-bar').click(); }],
    ['the state line', async () => { const b = (await c.boundingBox())!; await det.mouse.click(b.x + b.width * 0.4, b.y + b.height / 2); await det.getByTestId('fprun-point-open').click(); }],
    ['the menu', async () => { const b = (await c.boundingBox())!; await det.mouse.click(b.x + b.width * 0.45, b.y + b.height / 2, { button: 'right' }); await det.getByTestId('ctx-open').click(); }],
  ];
  for (const [name, act] of ways) {
    await page.goto('/roll/E2E');
    await expect(page.getByTestId('fprun-away')).toBeVisible(); // (the main window is up and listening again; its chart is in the separate window)
    await act();
    await expect(page, name).toHaveURL(/\/bar\//);
    await expect(det, name).toHaveURL(/\/roll-fp/);
    await expect(det.getByTestId('fprun-chart').first(), name).toBeVisible();
  }
});

test('조작 11 · 6: the main window closed → a new main window with ④; a span over bars → ④ goes within them', async ({ page }) => {
  const { det, c } = await setup(page);
  // a span over bars → "Bar 보기에서 차례로 보기": ④ the first bar, 이전 · 다음 within the chosen bars
  const b = (await c.boundingBox())!;
  await det.mouse.move(b.x + b.width * 0.05, b.y + 40); await det.mouse.down(); await det.mouse.move(b.x + b.width * 0.6, b.y + 44, { steps: 6 }); await det.mouse.up();
  await expect(det.getByTestId('fprun-chip-sel')).toContainText('차례로 보기');
  await det.getByTestId('fprun-open').click();
  await expect(page).toHaveURL(/\/bar\//);
  await expect(page.getByTestId('bar-chain')).toContainText('중 1번째');
  await page.getByTestId('bar-next').click();
  await expect(page.getByTestId('bar-chain')).toContainText('중 2번째');
  await expect(det).toHaveURL(/\/roll-fp/);
  // the main window closed: a new one opens with ④, the separate window stays
  await page.close();
  const [fresh] = await Promise.all([det.context().waitForEvent('page'), det.mouse.dblclick(b.x + b.width * 0.3, b.y + b.height / 2)]);
  await fresh.waitForLoadState();
  await expect(fresh).toHaveURL(/\/bar\//);
  await expect(det).toHaveURL(/\/roll-fp/);
});

test('검토 R1-2: the separate window\'s xlsx answered with a server error — a notice, the window keeps its page and chart', async ({ page }) => {
  const { det, c } = await setup(page);
  await det.route(/fp-run\.xlsx|jobs\/xlsx\/fp-run/, (r) => r.fulfill({ status: 500, json: { detail: '시험용 오류' } })); // (RC8 묶음 C: the file is a server job now)
  const url = det.url();
  const b = (await c.boundingBox())!;
  await det.mouse.move(b.x + b.width * 0.1, b.y + 40); await det.mouse.down(); await det.mouse.move(b.x + b.width * 0.15, b.y + 42, { steps: 4 }); await det.mouse.up();
  await det.getByTestId('fprun-sel-xlsx').click();
  await expect(det.getByText(/파일을 받지 못했습니다: 서버 응답 500/)).toBeVisible();
  expect(det.url()).toBe(url);
  await expect(det.getByTestId('fprun-chart').first()).toBeVisible();
  // the menu's xlsx too
  await det.mouse.click(b.x + b.width * 0.12, b.y + 40, { button: 'right' });
  await det.getByTestId('ctx-xlsx').click();
  expect(det.url()).toBe(url);
  await expect(det.getByTestId('fprun-chart').first()).toBeVisible();
});
