// W FP 차트 창 · FP 전체 탭 (PLAN bar 3장): opened by a camera chip's chart icon, a camera name of the layer detail and
// [3D 표시 ▾] (모두 열기 / 모두 닫기 / 정렬); moved, sized (≥ 280 × 220), brought to the front, closed by ✕ and Esc;
// its place kept after a reload; 📌 keeps it on its bar when ④ moves on; the two charts with the odd / even lines; a
// click selects the layer (shared, both ways); the value kind (측정값); the All FP tab (overlay / split, a title
// opens the window); PNG / xlsx export controls. The values: backend test_decisive (fp-series, xlsx) and
// test_consistency (limits, raw on DB bars). File fixture bar.
import { expect, test } from '@playwright/test';
import { watch, ZOOM_KEY } from './util';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';

test('a window per camera: open, move, size, front, Esc / ✕, kept place, pin, the charts and the shared layer', async ({ page }) => {
  const problems = watch(page);
  await page.goto(`${BAR}?layer=30`);
  await expect(page.getByTestId('bar-pos')).toBeVisible();
  if ((await page.getByTestId('cam-panel').getAttribute('data-open')) !== '1') await page.getByTestId('cam-toggle').click();
  const icons = page.getByTestId('cam-fp');
  await icons.first().click();
  const win = page.getByTestId('fp-window');
  await expect(win).toHaveCount(1);
  const cam = await win.getAttribute('data-cam');
  // fix 1: the first place is over the 3D, never over the right panel
  const w0 = (await win.boundingBox())!, a3 = (await page.getByTestId('bar-3d').boundingBox())!;
  expect(w0.x + w0.width).toBeLessThanOrEqual(a3.x + a3.width + 1);
  await expect(icons.first()).toHaveAttribute('data-open', '1');
  await expect(win.getByTestId('fp-chart-x')).toBeVisible();
  await expect(win.getByTestId('fp-chart-y')).toBeVisible();
  // points + the moving average by default; A · B · C on the limits, the axis name, the top layer
  await expect(win.getByTestId('fp-dots-odd').first()).toBeVisible();
  await expect(win.getByTestId('fp-ma').first()).toHaveAttribute('stroke-width', '2');
  await expect(win.getByTestId('fp-axis-name').first()).toHaveText('층');
  if (await win.getByTestId('fp-limit').count()) await expect(win.getByTestId('fp-limit-label').first()).toHaveText(/[ABC]/);
  await win.getByTestId('fp-show').locator('summary').click();
  await win.getByTestId('fp-mark-line').click();
  await expect(win.getByTestId('fp-line-odd').first()).toBeVisible();
  await expect(win.getByTestId('fp-line-odd').first()).toHaveAttribute('stroke-width', '1');
  await expect(win.getByTestId('fp-line-even').first()).toBeVisible();
  await win.getByTestId('fp-mark-dot').click();
  await win.getByTestId('fp-show').locator('summary').click();
  await expect(win.getByTestId('fp-selected')).toHaveCount(2); // layer 30 selected on ④ (a line in each chart)
  // move by the title, size by the corner
  const b0 = (await win.boundingBox())!;
  const t = (await win.getByTestId('fp-title').boundingBox())!;
  await page.mouse.move(t.x + 20, t.y + 8); await page.mouse.down(); await page.mouse.move(t.x + 120, t.y + 68, { steps: 4 }); await page.mouse.up();
  const b1 = (await win.boundingBox())!;
  expect(Math.round(b1.x - b0.x)).toBe(100);
  const r = (await win.getByTestId('fp-resize').boundingBox())!;
  await page.mouse.move(r.x + 5, r.y + 5); await page.mouse.down(); await page.mouse.move(r.x - 400, r.y - 400, { steps: 4 }); await page.mouse.up();
  const b2 = (await win.boundingBox())!;
  expect(b2.width).toBeGreaterThanOrEqual(280); expect(b2.height).toBeGreaterThanOrEqual(220); // the minimum
  // a click on a chart selects that layer on ④
  const ch = (await win.getByTestId('fp-chart-x').locator('svg').boundingBox())!;
  await page.mouse.click(ch.x + ch.width / 2, ch.y + ch.height * 0.3);
  await expect(page).not.toHaveURL(/layer=30(&|$)/);
  // the place is kept after a reload (this browser)
  await page.reload();
  await expect(page.getByTestId('bar-pos')).toBeVisible();
  await expect(page.getByTestId('cam-panel')).toHaveAttribute('data-open', '0'); // fix 23: a bar opens with the camera menu closed
  await page.getByTestId('cam-toggle').click();
  await page.getByTestId('cam-fp').first().click();
  const b3 = (await page.getByTestId('fp-window').boundingBox())!;
  expect(Math.abs(b3.x - b2.x)).toBeLessThan(2);
  // 📌 keeps it on this bar when ④ moves on; a second window of the camera follows ④
  await page.getByTestId('fp-pin').click();
  await expect(page.getByTestId('fp-window')).toHaveAttribute('data-pinned', '1');
  await page.getByTestId('bar-next').click();
  await expect(page.getByTestId('bar-pos')).toContainText('2/');
  await expect(page.getByTestId('fp-window')).toHaveCount(1);
  await expect(page.getByTestId('fp-window')).toContainText('📌 Bar1');
  await page.getByTestId('cam-toggle').dispatchEvent('click'); // (closed on the next bar; the pinned window may cover the chip)
  await page.getByTestId('cam-fp').first().dispatchEvent('click');
  await expect(page.getByTestId('fp-window')).toHaveCount(2);
  // Esc closes the focused one, ✕ the other
  await page.getByTestId('fp-window').last().click({ position: { x: 30, y: 60 } });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('fp-window')).toHaveCount(1);
  await page.getByTestId('fp-close').click();
  await expect(page.getByTestId('fp-window')).toHaveCount(0);
  expect(cam).toBeTruthy();
  expect(problems).toEqual([]);
});

test('[3D 표시 ▾] opens all, places them, closes all; 측정값; a layer detail camera name opens its window; export controls', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('r2r.ui.barFp', '1'); } catch { /* none */ } }); // (RC7 5-3: ④'s own FP charts are off at first)
  await page.goto(`${BAR}?layer=30`);
  await expect(page.getByTestId('bar-pos')).toBeVisible();
  await page.getByTestId('display-menu').click();
  await page.getByTestId('fp-open-all').click();
  const n = await page.getByTestId('fp-window').count();
  expect(n).toBeGreaterThanOrEqual(4);
  await page.getByTestId('fp-arrange').click();
  const boxes = await Promise.all((await page.getByTestId('fp-window').all()).map((w) => w.boundingBox()));
  expect(new Set(boxes.map((b) => `${Math.round(b!.x)},${Math.round(b!.y)}`)).size).toBeGreaterThanOrEqual(4); // placed apart
  const w = page.getByTestId('fp-window').first();
  await w.getByTestId('fp-value-raw').click();
  await expect(w.getByTestId('fp-chart-x').locator('circle').first()).toBeVisible(); // the measured values as points
  await expect(w.getByTestId('fp-png')).toBeVisible();
  await expect(w.getByTestId('fp-xlsx')).toHaveAttribute('data-href', /fp-series\.xlsx\?dataset=/);
  if (!(await page.getByTestId('fp-close-all').isVisible())) await page.getByTestId('display-menu').click(); // (a click in a window closes the menu)
  await page.getByTestId('fp-close-all').click();
  await expect(page.getByTestId('fp-window')).toHaveCount(0);
  await page.keyboard.press('Escape');
  const name = page.getByTestId('cam-row-fp').first();
  await name.click();
  await expect(page.getByTestId('fp-window')).toHaveCount(1);
  await expect(page.getByTestId('fp-window')).toHaveAttribute('data-cam', (await name.innerText()).trim());
});

test('FP 전체 tab: every camera, X and Y on one axis or split, a title opens the window', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('r2r.ui.barFp', '1'); } catch { /* none */ } }); // (RC7 5-3: ④'s own FP charts are off at first)
  await page.goto(`${BAR}?layer=30`);
  await expect(page.getByTestId('bar-pos')).toBeVisible();
  await page.getByTestId('prof-tab-fp').click();
  const all = page.getByTestId('fp-all');
  await expect(all).toHaveAttribute('data-layout', 'overlay');
  const nCams = await all.getByTestId('fp-all-col').count();
  expect(nCams).toBeGreaterThanOrEqual(4);
  await all.getByTestId('fp-all-split').click();
  await expect(all.getByTestId('fp-all-col')).toHaveCount(nCams * 2);
  await all.getByTestId('fp-col-title').first().click();
  await expect(page.getByTestId('fp-window')).toHaveCount(1);
  await page.getByTestId('prof-tab-layer').click();
  await expect(page.getByTestId('profile-tx')).toBeVisible();
});

test('W6 · W7: the value axis modes, the overlays, the value zoom (zoom key + wheel on the numbers, [값 맞춤]); W1 the chip cycle mode', async ({ page }) => {
  const problems = watch(page);
  await page.goto(`${BAR}?layer=30`);
  await expect(page.getByTestId('bar-pos')).toBeVisible();
  if ((await page.getByTestId('cam-panel').getAttribute('data-open')) !== '1') await page.getByTestId('cam-toggle').click();
  await page.getByTestId('cam-fp').first().click();
  const win = page.getByTestId('fp-window');
  await expect(win.getByTestId('fp-chart-x')).toBeVisible();
  // [표시 ▾]: X·Y 공통 = the two charts one span
  await win.getByTestId('fp-show').locator('summary').click();
  await win.getByTestId('fp-xscale').selectOption('xy');
  await expect.poll(async () => (await win.getByTestId('fp-chart-x').getAttribute('data-span')) === (await win.getByTestId('fp-chart-y').getAttribute('data-span'))).toBe(true);
  await win.getByTestId('fp-xscale').selectOption('auto');
  // overlays
  await win.getByTestId('fp-ov-others').check();
  await expect(win.getByTestId('fp-chart-x').getByTestId('fp-overlay').first()).toBeAttached();
  await win.getByTestId('fp-ov-others').uncheck();
  await win.getByTestId('fp-ov-comp').check();
  await expect(win.getByTestId('fp-chart-x').locator('[data-testid="fp-overlay"][data-label^="층 성분"]')).toHaveCount(1);
  await win.getByTestId('fp-ov-comp').uncheck();
  await win.getByTestId('fp-ov-segs').check();
  await expect(win.getByTestId('fp-chart-x').locator('[data-testid="fp-overlay"][data-label^="이 카메라"]')).toHaveCount(1);
  await win.getByTestId('fp-ov-segs').uncheck();
  await win.getByTestId('fp-show').locator('summary').click();
  // RC5 2.2: the zoom key + wheel over the value numbers zooms the values; [값 맞춤] puts them back
  const svg = win.getByTestId('fp-chart-x').locator('svg');
  const b = (await svg.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.5, b.y + b.height - 8);
  await page.keyboard.down(ZOOM_KEY); await page.mouse.wheel(0, -200); await page.keyboard.up(ZOOM_KEY);
  await expect(win.getByTestId('fp-chart-x')).toHaveAttribute('data-vzoom', '1');
  await win.getByTestId('fp-fit').click();
  await expect(win.getByTestId('fp-chart-x')).toHaveAttribute('data-vzoom', '0');
  await win.getByTestId('fp-close').click();
  // the chip cycle mode: off → line → line + window
  await page.getByTestId('display-menu').click();
  await page.getByTestId('chip-mode').selectOption('cycle');
  await page.getByTestId('display-menu').click();
  const chip = page.getByTestId('cam-chip').first();
  await expect(chip).toHaveAttribute('data-on', '1');
  await chip.dispatchEvent('click');  // (an opened window may lie over the chips)
  await expect(page.getByTestId('fp-window')).toHaveCount(1);  // line → line + window
  await chip.dispatchEvent('click');  // (an opened window may lie over the chips)
  await expect(page.getByTestId('fp-window')).toHaveCount(0);
  await expect(chip).toHaveAttribute('data-on', '0');  // → off
  await chip.dispatchEvent('click');  // (an opened window may lie over the chips)
  await expect(chip).toHaveAttribute('data-on', '1');  // → line
  await page.getByTestId('display-menu').click();
  await page.getByTestId('chip-mode').selectOption('icon');
  expect(problems).toEqual([]);
});

test('a link with fp= and no layer= opens that camera\'s window (③ run chart → ④ "…?events=1&fp=FP3")', async ({ page }) => {
  const problems = watch(page);
  await page.goto(`${BAR}?events=1&fp=FP3`);
  await expect(page.getByTestId('bar-pos')).toBeVisible();
  const win = page.getByTestId('fp-window');
  await expect(win).toHaveCount(1);
  await expect(win).toHaveAttribute('data-cam', 'FP3');
  await expect(win.getByTestId('fp-chart-x')).toBeVisible();
  await page.goto(`${BAR}?fp=FP1,FP2`);  // two cameras
  await expect(page.getByTestId('fp-window')).toHaveCount(2);
  expect(problems).toEqual([]);
});

test('rc4 10: the band\'s height dragged at its top edge, folded to its head (the 3D gets the room), both remembered', async ({ page }) => {
  const problems = watch(page);
  await page.goto(`${BAR}?layer=30&fp=FP1`);
  await page.getByTestId('fp-window').first().getByTestId('fp-place-dock').click();
  const dock = page.getByTestId('fp-dock');
  await expect(dock).toHaveAttribute('data-h', '340');
  const canvas = page.getByTestId('bar-3d');
  const h3d = async () => (await canvas.boundingBox())?.height ?? 0;
  const before = await h3d();
  const bar = (await dock.getByTestId('fp-dock-drag').boundingBox())!;
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2 - 100, { steps: 5 });  // up = taller
  await page.mouse.up();
  await expect(dock).toHaveAttribute('data-h', '440');
  expect(Math.round((await dock.getByTestId('fp-window').boundingBox())!.height)).toBe(440);
  await page.reload();
  await expect(page.getByTestId('fp-dock')).toHaveAttribute('data-h', '440');
  // folded: the head row only, the 3D taller than with the band open
  await page.getByTestId('fp-dock-fold').click();
  await expect(page.getByTestId('fp-dock')).toHaveAttribute('data-fold', '1');
  await expect(page.getByTestId('fp-dock').getByTestId('fp-window')).toHaveCount(0);
  await expect.poll(h3d).toBeGreaterThan(before);
  await page.reload();
  await expect(page.getByTestId('fp-dock')).toHaveAttribute('data-fold', '1');
  await page.getByTestId('fp-dock-fold').click();
  await expect(page.getByTestId('fp-dock').getByTestId('fp-window')).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('rc4 10: 아래에 붙이기 (tabs · side by side) and 별도 창 (linked both ways), the choice remembered', async ({ page, context }) => {
  const problems = watch(page);
  await page.goto(`${BAR}?layer=30&fp=FP1,FP2`);
  await expect(page.getByTestId('fp-window')).toHaveCount(2);
  // the band under the profiles: tabs by default, side by side on choice
  await page.getByTestId('fp-window').first().getByTestId('fp-place-dock').click();
  const dock = page.getByTestId('fp-dock');
  await expect(dock).toBeVisible();
  await expect(dock.getByTestId('fp-window')).toHaveCount(1);
  await expect(dock.getByTestId('fp-window')).toHaveAttribute('data-place', 'dock');
  await dock.locator('[data-testid="fp-dock-tab"][data-cam="FP2"]').click();
  await expect(dock.getByTestId('fp-window')).toHaveAttribute('data-cam', 'FP2');
  await dock.getByTestId('fp-dock-side').check();
  await expect(dock.getByTestId('fp-window')).toHaveCount(2);
  await page.reload();  // remembered in this browser
  await expect(page.getByTestId('fp-dock')).toBeVisible();
  // its own browser window: the bar's cameras there, the layer and the parity linked both ways
  const popup = context.waitForEvent('page');
  await page.getByTestId('fp-dock').getByTestId('fp-place-detach').first().click(); // (side by side: a tool row per window)
  const w = await popup;
  await expect(w.getByTestId('fp-detached')).toBeVisible();
  await expect(w.getByTestId('fp-window')).toHaveCount(2);
  await expect(page.getByTestId('fp-window')).toHaveCount(0); // (none on ④ — the camera menu says where they are)
  await expect(page.getByTestId('fp-dock')).toHaveCount(0);
  await expect(w.getByTestId('fp-chart-x').first()).toHaveAttribute('data-sel', '30');
  // a layer picked there is ④'s selected layer
  const chart = w.getByTestId('fp-chart-x').first().locator('svg');
  const b = (await chart.boundingBox())!;
  await w.mouse.click(b.x + b.width / 2, b.y + b.height * 0.3);
  const picked = await w.getByTestId('fp-chart-x').first().getAttribute('data-sel');
  expect(picked).not.toBe('30');
  await expect(page).toHaveURL(new RegExp(`layer=${picked}(&|$)`));
  // ④'s parity view reaches the detached window
  await page.getByTestId('parity-select').getByRole('button').nth(1).click();
  await expect(w.getByTestId('fp-chart-x').first()).not.toHaveAttribute('data-parity', 'all');
  // back: the detached window gives them to ④ and closes
  await w.getByTestId('fp-back-float').click();
  await expect(page.getByTestId('fp-window').first()).toHaveAttribute('data-place', 'float');
  expect(problems).toEqual([]);
});
