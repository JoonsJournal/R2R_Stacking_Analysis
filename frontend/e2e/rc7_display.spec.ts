// RC7 묶음 5 (표시): 5-1 zoomed far out [점] is thinned dots (not a band), 5-2 the layer component rows draw, 5-3 ④'s FP
// charts are off at first and come back from [3D 표시 ▾]; a 3D corner opens ③'s FP run chart of that bar and camera.
// File fixture (E2E).
import { expect, test } from '@playwright/test';

test('5-1 · 5-2: whole roll — [점] thinned dots with the corner note; the layer component rows draw their dots too', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  const row = page.getByTestId('fprun-chart').first();
  await expect(row.locator('canvas').first()).toBeVisible({ timeout: 30000 });
  await expect(row).toHaveAttribute('data-drawn-kind', 'thin');
  await expect.poll(async () => Number(await row.locator('canvas').first().getAttribute('data-thinned'))).toBeGreaterThan(20);
  await page.getByTestId('fprun-show').locator('summary').click();
  await page.getByTestId('fprun-comps').check();
  await page.getByTestId('fprun-show').locator('summary').click();
  const comps = page.getByTestId('fprun-comp');
  await expect.poll(() => comps.count(), { timeout: 15000 }).toBeGreaterThan(0);
  const n = await comps.count();
  for (let i = 0; i < n; i++) {  // (before RC7 5-2 a thinned component row drew nothing: its odd · even columns were dropped)
    await expect.poll(async () => Number(await comps.nth(i).locator('canvas').first().getAttribute('data-thinned')), { message: `component row ${i}` }).toBeGreaterThan(20);
  }
});

test('5-3: ④ — no [FP 전체] tab at first; [3D 표시 ▾] ④ 의 FP 차트 brings it back (kept in this browser)', async ({ page }) => {
  await page.goto('/roll/E2E');
  await page.goto('/bar/E2E/1');
  await expect(page.getByTestId('layer-profiles')).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId('prof-tab-fp')).toHaveCount(0);
  await page.getByTestId('display-menu').click();
  await expect(page.getByTestId('fp-open-all')).toHaveCount(0);
  await page.getByTestId('bar-fp-on').check();
  await expect(page.getByTestId('fp-open-all')).toBeVisible();
  await expect(page.getByTestId('prof-tab-fp')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('prof-tab-fp')).toBeVisible({ timeout: 30000 });
});

test('5-3: the FP run chart opened from ④ (its address) shows that camera\'s two rows and stays on that roll (📌)', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-anim')).toBeVisible({ timeout: 30000 });
  const [aw] = await Promise.all([context.waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  await aw.waitForURL((u) => u.protocol.startsWith('http')); // (the new window is about:blank for a moment)
  const q = new URL(aw.url()).searchParams; // (the equipment · rolls · model · dataset ③ shows)
  await aw.close();
  const roll = (q.get('rolls') ?? '').split(',')[0];
  q.set('rolls', roll); q.set('cam', 'FP2'); q.set('from', 'bar');
  await page.goto(`/roll-fp?${q}`);
  await expect(page.getByTestId('fprun-detached')).toHaveAttribute('data-rolls', roll, { timeout: 30000 });
  await expect(page.getByTestId('link-pin')).toHaveAttribute('aria-pressed', 'true');
  const labels = page.getByTestId('fprun-chart').getByTestId('fprun-label');
  await expect.poll(async () => (await labels.allInnerTexts()).map((t) => t.split('\n')[0].trim()).filter((t) => /^FP\d/.test(t)).sort().join(','), { timeout: 30000 })
    .toBe('FP2 X · MD,FP2 Y · CD');
});
