// RC6 4-1 ③ 롤 경향 탭 (RC6_MULTIWINDOW 3): rows with the bars across — eight mode rows (or eight camera rows), ρ ·
// jitter · parity change, the type band; [성장 기울기 | 시작값 | 둘 다]; click = that bar, drag = a bar range on the state
// line, double click = ④. Values: backend test_rolltrend_series. File fixture.
import { expect, test } from '@playwright/test';
import { watch } from './util';

// (S8-1 rc8: the cause analysis · diagnosis one pages are on by default — this spec reads the old body: both off in its pages)
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { for (const k of ['cause', 'diag']) { try { localStorage.setItem(`anda.baro.cardPlate.${k}`, '0'); } catch { /* */ } } }); }); // onePagesOff

test('roll-trend tab: rows on the common bar axis, views, values, pick, range, ④', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?tab=trend');
  const rt = page.getByTestId('roll-trend');
  await expect(rt).toBeVisible({ timeout: 30000 });
  const n = Number(await rt.getAttribute('data-bars'));
  expect(n).toBeGreaterThan(1);
  await expect(rt.getByTestId('rt-rows').locator('svg:not([data-testid="glyph"])')).toHaveCount(12); // (U-191: a mode row's glyph is an svg inside the row)
  await expect(rt.getByTestId('rt-row-Tx').getByTestId('rt-pt')).toHaveCount(n);
  await expect(rt.getByTestId('rt-cell')).toHaveCount(n);
  await rt.getByTestId('rt-view-cams').click();
  await expect(rt).toHaveAttribute('data-view', 'cams');
  await expect(rt.getByTestId('rt-rows').locator('svg:not([data-testid="glyph"])')).toHaveCount(12); // (U-191: a mode row's glyph is an svg inside the row)
  await rt.getByTestId('rt-view-modes').click();
  await rt.getByTestId('rt-value-both').click();
  await expect(rt.getByTestId('rt-row-Tx').getByTestId('rt-pt2')).toHaveCount(n);
  await rt.getByTestId('rt-value-g').click();
  // a click on a row picks the bar under the mouse
  const cell = rt.getByTestId('rt-cell').nth(1);
  const uid = await cell.getAttribute('data-uid');
  await rt.getByTestId('rt-row-Tx').scrollIntoViewIfNeeded(); // (RC7 3-6: a row is 180 px — its middle can be below the window)
  const cb = (await cell.boundingBox())!, rb = (await rt.getByTestId('rt-row-Tx').boundingBox())!;
  await page.mouse.click(cb.x + cb.width / 2, rb.y + rb.height / 2);
  await expect(page).toHaveURL(new RegExp(`sel=${encodeURIComponent(uid!).replace(/[|%]/g, '.')}`));
  // a drag picks a range (the state line, no balloon)
  const c0 = (await rt.getByTestId('rt-cell').nth(0).boundingBox())!, c1 = (await rt.getByTestId('rt-cell').nth(n - 1).boundingBox())!;
  await page.mouse.move(c0.x + 2, rb.y + 20); await page.mouse.down(); await page.mouse.move(c1.x + c1.width - 2, rb.y + 20, { steps: 6 }); await page.mouse.up();
  await expect(rt.getByTestId('rt-span')).toContainText('선택:');
  await expect(rt.getByTestId('rt-span-shade').first()).toBeVisible();
  // double click on the band → ④
  await rt.getByTestId('rt-cell').nth(0).dblclick();
  await expect(page).toHaveURL(/\/bar\//);
  expect(problems).toEqual([]);
});

test('FP run chart (RC6 4-2): [모드별] rows, [반복 | 흐름], the analyzer rows under the grade band', async ({ page }) => {
  const problems = watch(page);
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  const fp = page.getByTestId('fprun');
  await expect(fp).toBeVisible({ timeout: 30000 });
  await page.getByTestId('fprun-rows-modes').click();
  await expect(page.getByTestId('fprun-modes-note')).toBeVisible();
  await expect(fp.locator('b', { hasText: /^이동 MD$/ }).first()).toBeVisible();
  await page.getByTestId('fprun-part-repeat').click();
  await expect(page.getByTestId('fprun-part-repeat')).toHaveClass(/on/);
  await page.getByTestId('fprun-rows-cams').click();
  await page.getByTestId('fprun-part-all').click();
  await expect(page.getByTestId('fprun-rt-cell').first()).toBeVisible();
  const bar = page.getByTestId('fprun-rt-bar').nth(1);
  const uid = await bar.getAttribute('data-uid');
  await bar.click();
  await expect(page).toHaveURL(new RegExp(`sel=${encodeURIComponent(uid!).replace(/[|%]/g, '.')}`));
  expect(problems).toEqual([]);
});

test('analysis condition (RC6 4-3): a range only · without, outlier bars out — the same on the FP run chart, back to all bars', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?tab=trend');
  const rt = page.getByTestId('roll-trend');
  await expect(rt).toBeVisible({ timeout: 30000 });
  const n = Number(await rt.getAttribute('data-bars'));
  await rt.getByTestId('rt-row-Tx').scrollIntoViewIfNeeded(); // (RC7 3-6: 180 px rows)
  const rb = (await rt.getByTestId('rt-row-Tx').boundingBox())!;
  const c0 = (await rt.getByTestId('rt-cell').nth(0).boundingBox())!, c1 = (await rt.getByTestId('rt-cell').nth(Math.min(n - 1, 2)).boundingBox())!;
  await page.mouse.move(c0.x + 2, rb.y + 20); await page.mouse.down(); await page.mouse.move(c1.x + c1.width - 2, rb.y + 20, { steps: 6 }); await page.mouse.up();
  await rt.getByTestId('rt-span-drop').click();
  await expect(rt.getByTestId('rt-cond')).toContainText('뺌');
  await expect(rt.getByTestId('rt-row-Tx').locator('[data-testid=rt-pt][data-out]')).toHaveCount(Math.min(n, 3));
  await rt.getByTestId('rt-out-out').click();
  await expect(rt.getByTestId('rt-cond')).toContainText('이상 bar');
  // the FP run chart (same window, another tab) shows the same condition
  await page.getByTestId('tab-fprun').click();
  await expect(page.getByTestId('fprun-rt-cond')).toContainText('뺌');
  await page.getByTestId('fprun-rt-cond').getByRole('button', { name: '모든 bar 로' }).click();
  await expect(page.getByTestId('fprun-rt-cond')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('diagnosis (RC6 4-5 · 4-6): the line on the tab and the run chart, the panel ① ~ ⑦, a chip stressing its bars, no "원인은"', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/roll/E2E?tab=trend');
  const line = page.getByTestId('rt-diag');
  await expect(line.getByTestId('rt-diag-verdict')).toBeVisible({ timeout: 30000 });
  await line.getByTestId('rt-diag-open').click();
  const panel = page.getByTestId('diag-panel');
  for (const k of ['diag-head', 'diag-impact', 'diag-evidence', 'diag-cands', 'diag-factors', 'diag-requests', 'diag-trust']) await expect(panel.getByTestId(k)).toBeVisible();
  await expect(panel.getByTestId('diag-trust')).toContainText(/가를 수 없음|견줄 롤이 모자람/); // (S5-20 §2 ①: no roll with enough bars — what is short)
  await expect(panel).not.toContainText('원인은');
  await line.getByTestId('rt-diag-inside').click();
  await expect(line.getByTestId('rt-diag-inside')).toHaveClass(/accent/);
  await page.getByTestId('tab-fprun').click();
  await expect(page.getByTestId('fprun-diag-inside')).toHaveClass(/accent/); // (the stressed item: every chart, every window)
  await expect(page.getByTestId('diag-panel')).toBeVisible(); // (the drawer stays beside the tabs)
  expect(problems).toEqual([]);
});

test('animation (RC6 5-1 ~ 5-4): opens from the run chart, plays, pauses, stops; the run chart shows the play line', async ({ page, context }) => {
  const problems = watch(page);
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-anim')).toBeVisible({ timeout: 30000 });
  const [aw] = await Promise.all([context.waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  const a = aw.getByTestId('anim');
  await expect(a).toHaveAttribute('data-state', 'stopped', { timeout: 30000 });
  expect(Number(await a.getAttribute('data-steps'))).toBeGreaterThan(10);
  const p0 = await aw.getByTestId('anim-pos').textContent();
  await aw.getByTestId('anim-speed').fill('120'); await aw.getByTestId('anim-speed').press('Enter');
  await aw.getByTestId('anim-play').click();
  await expect(a).toHaveAttribute('data-state', 'playing');
  await expect.poll(async () => aw.getByTestId('anim-pos').textContent()).not.toBe(p0);
  await expect.poll(async () => page.evaluate(() => [...document.querySelectorAll('[data-testid=fprun-marks]')].some((c) => !!c.getAttribute('data-play')))).toBe(true);
  await aw.getByTestId('anim-pause').click();
  await expect(a).toHaveAttribute('data-state', 'paused');
  await aw.getByTestId('anim-stop').click();
  await expect(a).toHaveAttribute('data-state', 'stopped');
  await expect.poll(async () => page.evaluate(() => [...document.querySelectorAll('[data-testid=fprun-marks]')].some((c) => !!c.getAttribute('data-play')))).toBe(false);
  expect(problems).toEqual([]);
});
