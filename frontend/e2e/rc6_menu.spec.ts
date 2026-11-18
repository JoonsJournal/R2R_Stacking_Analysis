// RC6 3 · 10.1 조작 4 · 5 · 23: the right-click menu of ③ FP 연속 차트 — on a point: that point chosen + ① ; inside a span:
// the span stays + ② / ③ ; outside the span: the span let go, no menu; the value axis ④, a row's name ⑤, a bar's name ⑥;
// every item has a button doing the same; the items in the order open → range → play → analyse → export → let go.
import { expect, type Page, test } from '@playwright/test';

const ORDER = ['open', 'range', 'play', 'analyse', 'export', 'clear'];

async function open(page: Page) {
  await page.goto('/roll/E2E');
  const c = page.getByTestId('fprun-chart').first().locator('canvas').first();
  await expect(c).toBeVisible();
  await c.scrollIntoViewIfNeeded();
  return (await c.boundingBox())!;
}
async function groups(page: Page) {
  return page.getByTestId('ctx-menu').locator('[role=menuitem]').evaluateAll((els) => els.map((e) => e.getAttribute('data-group')!));
}
function inOrder(g: string[]) {
  const idx = g.map((x) => ORDER.indexOf(x));
  return idx.every((v, i) => i === 0 || v >= idx[i - 1]);
}

test('조작 4 · 23: a point, a span (inside / outside), the value axis, a row name, a bar name — each its menu, in order', async ({ page }) => {
  const b = await open(page);
  const menu = page.getByTestId('ctx-menu');
  // on a point: that point chosen, its menu ①
  await page.mouse.click(b.x + b.width * 0.3, b.y + b.height / 2, { button: 'right' });
  await expect(menu).toHaveAttribute('data-kind', 'point');
  await expect(page.getByTestId('fprun-point')).toBeVisible();
  await expect(page.getByTestId('ctx-head')).toContainText('층(');
  expect(inOrder(await groups(page))).toBe(true);
  // 조작 8: the shortcuts in the menu name the zoom key of this computer
  const keys = (await page.getByTestId('ctx-menu').locator('.ctx-key').allTextContents()).join(' ');
  expect(keys).toMatch(process.platform === 'darwin' ? /⌘/ : /Ctrl/);
  expect(keys).not.toMatch(process.platform === 'darwin' ? /Ctrl/ : /⌘/);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId('fprun-point')).toBeVisible(); // Esc closed the menu only
  // a span inside one bar → ② ; a right click inside it keeps it
  await page.mouse.move(b.x + b.width * 0.12, b.y + 40); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.16, b.y + 42, { steps: 4 }); await page.mouse.up();
  await expect(page.getByTestId('fprun-chip-sel')).toBeVisible();
  await page.mouse.click(b.x + b.width * 0.14, b.y + 40, { button: 'right' });
  await expect(menu).toHaveAttribute('data-kind', /^span/);
  await expect(page.getByTestId('ctx-anim')).toBeEnabled(); // (RC6 5-1: the animation is there)
  expect(inOrder(await groups(page))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('fprun-chip-sel')).toBeVisible();
  // outside the span: the span let go, no menu
  await page.mouse.click(b.x + b.width * 0.7, b.y + 40, { button: 'right' });
  await expect(page.getByTestId('fprun-chip-sel')).toHaveCount(0);
  await expect(menu).toHaveCount(0);
  // the value axis (the numbers by the name) → ④ ; the name → ⑤
  const label = page.getByTestId('fprun-label').first();
  await label.locator('.muted').first().click({ button: 'right' });
  await expect(menu).toHaveAttribute('data-kind', 'value_axis');
  await page.keyboard.press('Escape');
  await label.locator('b').click({ button: 'right' });
  await expect(menu).toHaveAttribute('data-kind', 'row_name');
  await page.getByTestId('ctx-hide').click();
  await expect(page.getByTestId('fprun-chart')).toHaveCount((await page.getByTestId('fprun-chip').count()) - 1);
  // a bar's name → ⑥
  const head = page.getByTestId('fprun-head').locator('canvas').first();
  const hb = (await head.boundingBox())!;
  await page.mouse.click(hb.x + 20, hb.y + 6, { button: 'right' });
  await expect(menu).toHaveAttribute('data-kind', 'bar_name');
  expect(inOrder(await groups(page))).toBe(true);
});

test('조작 5: every menu item has a button doing the same (item ↔ button table)', async ({ page }) => {
  const b = await open(page);
  // the point's items
  await page.mouse.click(b.x + b.width * 0.3, b.y + b.height / 2, { button: 'right' });
  const pointItems = await page.getByTestId('ctx-menu').locator('[role=menuitem]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  await page.keyboard.press('Escape');
  const BUTTON: Record<string, string> = { // menu item → its button
    'ctx-open': 'fprun-point-open', 'ctx-open_tab': 'fprun-point-tab', 'ctx-zoom_bar': 'fprun-point-zoom', 'ctx-fit': 'fprun-fit',
    'ctx-full': 'fprun-full', 'ctx-copy': 'fprun-point-copy', 'ctx-clear': 'fprun-point',
    'ctx-rt_bar_out': 'fprun-point-rt', 'ctx-rt_bar_in': 'fprun-point-rt', // (prerelease RF1: 이 bar 를 분석에서 빼기 · 다시 넣기)
  };
  for (const it of pointItems) expect(BUTTON[it!], `${it} has a button`).toBeTruthy();
  for (const id of Object.values(BUTTON)) await expect(page.getByTestId(id)).toBeVisible();
  // the span's items
  await page.mouse.move(b.x + b.width * 0.12, b.y + 40); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.16, b.y + 42, { steps: 4 }); await page.mouse.up();
  await page.mouse.click(b.x + b.width * 0.14, b.y + 40, { button: 'right' });
  const spanItems = await page.getByTestId('ctx-menu').locator('[role=menuitem]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  await page.keyboard.press('Escape');
  const SPAN: Record<string, string> = { 'ctx-open': 'fprun-open', 'ctx-open_chain': 'fprun-open', 'ctx-zoom_span': 'fprun-sel-zoom', 'ctx-fit_span': 'fprun-sel-fit',
    'ctx-stitch': 'fprun-stitch-sel', 'ctx-anim': 'fprun-sel-play', 'ctx-copy': 'fprun-sel-copy', 'ctx-xlsx': 'fprun-sel-xlsx', 'ctx-clear': 'fprun-sel-clear',
    'ctx-rt_only': 'fprun-rt-only', 'ctx-rt_drop': 'fprun-rt-drop', 'ctx-rt_cause': 'fprun-rt-cause' }; // (RC6 4-3 the analysis condition · prerelease RF1 the cause)
  for (const it of spanItems) expect(SPAN[it!], `${it} has a button`).toBeTruthy();
  for (const it of spanItems) await expect(page.getByTestId(SPAN[it!])).toBeVisible();
});

test('the menu key · Shift + F10 open the selection\'s menu; ↑ ↓ Enter choose; 값 맞춤 (이 구간) makes the rows 수동', async ({ page }) => {
  const b = await open(page);
  await page.mouse.move(b.x + b.width * 0.12, b.y + 40); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.16, b.y + 42, { steps: 4 }); await page.mouse.up();
  await page.keyboard.press('Shift+F10');
  await expect(page.getByTestId('ctx-menu')).toHaveAttribute('data-kind', /^span/);
  // ↓ to "값 맞춤 (이 구간)" and Enter
  for (let i = 0; i < 8; i++) { // (opened by a key: nothing chosen until ↓)
    await page.keyboard.press('ArrowDown');
    if ((await page.locator('.ctx-item.cur').getAttribute('data-testid')) === 'ctx-fit_span') break;
  }
  await expect(page.locator('.ctx-item.cur')).toHaveAttribute('data-testid', 'ctx-fit_span');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('ctx-menu')).toHaveCount(0);
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-fit-mode', 'manual');
});
