// RC5 2.8 the chart controls: a plain wheel down the page zooms no chart; everything by the buttons alone (zoom → pan →
// select → Bar 보기 → whole range); the tooltips name Ctrl on Windows and ⌘ on a Mac; ③'s FP run chart and ④'s FP
// window have the same tool row (one part, the same buttons in the same order). Fixture: scripts/e2e_fixture.py.
import { type Browser, expect, type Page, test } from '@playwright/test';
import { watch } from './util';

// RC7 5-3: ④'s own FP charts (FP 전체 tab · FP windows, also by ?fp=) are off at first — this file checks them, so on
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { try { localStorage.setItem('r2r.ui.barFp', '1'); } catch { /* none */ } }); });

const BAR = '/bar/u/E2E%7CP1%7C20261023T080000%7CBar1%7CS1';

async function roll(page: Page) {
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
}

test('RC6 조작 1: a plain wheel scrolls the page over every chart; no chart zooms', async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await roll(page);
  const fr = page.getByTestId('fprun');
  const c = page.getByTestId('fprun-chart').first().locator('canvas').first();
  await c.scrollIntoViewIfNeeded();
  const b = (await c.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + 20);
  const y0 = await page.evaluate(() => document.scrollingElement!.scrollTop);
  for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 240); await page.waitForTimeout(60); }
  await expect.poll(() => page.evaluate(() => document.scrollingElement!.scrollTop)).toBeGreaterThan(y0);
  await expect(fr).toHaveAttribute('data-zoom', '');
  for (const l of await page.getByTestId('fprun-label').all()) await expect(l).toHaveAttribute('data-yz', '1');
  // ④: a plain wheel over an FP window leaves its layer range
  await page.goto(`${BAR}?layer=30&fp=FP1`);
  const x = page.getByTestId('fp-window').first().getByTestId('fp-chart-x');
  await expect(x).toBeVisible();
  const r0 = await x.getAttribute('data-range');
  const s = (await x.locator('svg').boundingBox())!;
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, 240);
  await expect(x).toHaveAttribute('data-range', r0!);
  await expect(x).toHaveAttribute('data-vzoom', '0');
  expect(problems).toEqual([]);
});

test('by the buttons alone: zoom → pan → select → Bar 보기 → whole range', async ({ page }) => {
  await roll(page);
  const fr = page.getByTestId('fprun');
  const whole = await fr.getAttribute('data-window');
  const c = page.getByTestId('fprun-chart').first().locator('canvas').first();
  await c.scrollIntoViewIfNeeded();
  const b = (await c.boundingBox())!;
  const at = (f: number) => [b.x + b.width * f, b.y + b.height / 3] as const;
  // [확대·축소]: a click zooms one step about that place
  await page.getByTestId('fprun-tool-zoom').click();
  await page.mouse.click(...at(0.5));
  await expect(fr).not.toHaveAttribute('data-zoom', '');
  const z0 = (await fr.getAttribute('data-zoom'))!;
  // [이동]: a drag moves the window
  await page.getByTestId('fprun-tool-pan').click();
  await page.mouse.move(...at(0.6)); await page.mouse.down(); await page.mouse.move(...at(0.4), { steps: 5 }); await page.mouse.up();
  await expect(fr).not.toHaveAttribute('data-zoom', z0);
  // [구간 선택]: a drag chooses a span (the state line)
  await page.getByTestId('fprun-tool-select').click();
  const c2 = (await c.boundingBox())!;
  await page.mouse.move(c2.x + c2.width * 0.3, c2.y + 30); await page.mouse.down(); await page.mouse.move(c2.x + c2.width * 0.35, c2.y + 30, { steps: 5 }); await page.mouse.up();
  await expect(page.getByTestId('fprun-chip-sel')).toBeVisible();
  // [Bar 보기] (RC6 2: an action on the chosen point · span): a point chosen, then the button
  await page.getByTestId('fprun-sel-clear').click();
  await expect(page.getByTestId('fprun-open-bar')).toBeDisabled(); // nothing chosen
  await page.mouse.click(c2.x + c2.width * 0.5, c2.y + 30);
  await page.getByTestId('fprun-open-bar').click();
  await expect(page).toHaveURL(/\/bar\/.*[?&]layer=\d+/);
  await page.goBack();
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  // [전체 범위]
  await page.getByTestId('fprun-full').click();
  await expect(fr).toHaveAttribute('data-window', whole!);
});

async function tipsOn(browser: Browser, platform: 'Win32' | 'MacIntel') {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((p) => {
    Object.defineProperty(navigator, 'platform', { get: () => p });
    Object.defineProperty(navigator, 'userAgentData', { get: () => ({ platform: p === 'MacIntel' ? 'macOS' : 'Windows' }) });
  }, platform);
  const page = await ctx.newPage();
  await roll(page);
  const tip = await page.getByTestId('fprun-tool-zoom').getAttribute('title');
  const hint = await page.getByTestId('fprun-info').innerText();
  await ctx.close();
  return { tip: tip ?? '', hint };
}

test('RC6 조작 8: the tooltips and the hint line name Ctrl on Windows and ⌘ on a Mac', async ({ browser }) => {
  const win = await tipsOn(browser, 'Win32'), mac = await tipsOn(browser, 'MacIntel');
  expect(win.tip).toContain('Ctrl+휠');
  expect(win.hint).toContain('Ctrl+휠');
  expect(mac.tip).toContain('⌘+휠');
  expect(mac.hint).toContain('⌘+휠');
  expect(mac.tip).not.toContain('Ctrl');
});

test('③ FP 연속 차트 and ④ FP 차트 창: one tool row, the same buttons in the same order', async ({ page }) => {
  await roll(page);
  const row = async (name: string) => {
    const t = page.getByTestId(`${name}-tools`);
    const groups: string[][] = [];
    for (const g of ['value', 'parity', 'tool']) groups.push((await t.getByTestId(`${name}-${g}`).getByRole('button').allInnerTexts()).map((x) => x.split(' · ')[0].trim())); // (the [보정값] note aside)
    groups.push([(await t.getByTestId(`${name}-full`).innerText()).trim(), (await t.getByTestId(`${name}-fit`).innerText()).trim()]);
    return { groups, order: await t.getAttribute('data-order') };
  };
  const a = await row('fprun');
  await page.goto(`${BAR}?layer=30&fp=FP1`);
  await expect(page.getByTestId('fp-window').first()).toBeVisible();
  const b = await row('fp');
  expect(a.groups).toEqual(b.groups);
  expect(a.groups[0]).toEqual(['측정값', '보정값', 'Datum 상대값']);
  expect(a.groups[2]).toEqual(['선택', '이동', '확대·축소']); // RC6 2: three tools; [Bar 보기] is an action (③)
  expect(a.order.replace(',open', '')).toBe(b.order);
});

test('RC5 3 names: 측정값 · 보정값 · Datum 상대값 in that order; [보정값] says "측정값과 같음" when cleaning changed nothing', async ({ page }) => {
  await roll(page);
  await expect(page.getByTestId('fprun-value').getByRole('button')).toHaveText(['측정값', /^보정값/, 'Datum 상대값']);
  await expect(page.getByTestId('fprun-value-actual').getByTestId('corr-note')).toHaveText(/측정값과 같음|보정 \d+층/);
  await page.goto(`${BAR}?layer=30&fp=FP1`);
  const sel = page.getByTestId('ref-select');
  await expect(sel.getByRole('button')).toHaveText(['보정값', 'Datum 상대값', '둘 다']);
  await expect(sel.getByRole('button', { name: '둘 다' })).toHaveAttribute('title', /보정값 \+ Datum 상대값/);
  await expect(page.getByTestId('fp-window').first().getByTestId('corr-note')).toBeVisible();
});

test('RC5 6.2 · 6.4: the values under the mouse on ③ and ④; ④ [분석 표시] and [원인] on the conclusion line', async ({ page }) => {
  await roll(page);
  const c = page.getByTestId('fprun-chart').first().locator('canvas').first();
  await c.scrollIntoViewIfNeeded();
  const b = (await c.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.3, b.y + 40);
  await expect(page.getByTestId('fprun-values')).toContainText(/층\((홀|짝)\).* — FP\d [XY] -?\d/);
  await page.goto(`${BAR}?layer=30&fp=FP1`);
  const row = page.getByTestId('bar-analysis-row');
  await expect(row.getByTestId('analysis-toggle')).toBeVisible();
  await expect(row.getByTestId('cause-toggle')).toBeVisible();
  await row.getByTestId('cause-toggle').click();
  await expect(row.getByTestId('cause-toggle')).toHaveAttribute('aria-expanded', 'true');
  const svg = page.getByTestId('fp-window').first().getByTestId('fp-chart-x').locator('svg');
  const s = (await svg.boundingBox())!;
  await page.mouse.move(s.x + s.width / 2, s.y + s.height * 0.4);
  await expect(page.getByTestId('fp-window').first().getByTestId('fp-hover').first()).toBeVisible();
});

test('RC5 2.5 the other charts: the matrix lets a plain wheel scroll the page; heatmap · chain: click = select, double click = ④', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await roll(page);
  const mx = page.getByTestId('mx-main');
  const b = (await mx.boundingBox())!;
  const y0 = await page.evaluate(() => document.scrollingElement!.scrollTop);
  await page.mouse.move(b.x + b.width / 2, b.y + 10);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => page.evaluate(() => document.scrollingElement!.scrollTop)).toBeGreaterThan(y0);
  await expect(page.getByTestId('mx-hint')).toContainText('휠 = 페이지');
  await page.getByTestId('tab-chain').click();
  const svg = page.getByTestId('chain-svg');
  await svg.scrollIntoViewIfNeeded();
  const s = (await svg.boundingBox())!;
  const x0 = await svg.evaluate((e) => (JSON.parse(e.getAttribute('data-bar-x') || '[]') as [string, number][])[0][1]);
  await page.mouse.click(s.x + x0 + 6, s.y + 12);
  await expect(page).toHaveURL(/\/roll\/.*sel=/);
  await expect(page.getByTestId('chain-sel')).toHaveCount(1);
  await page.mouse.dblclick(s.x + x0 + 6, s.y + 12);
  await expect(page).toHaveURL(/\/bar\//);
});
