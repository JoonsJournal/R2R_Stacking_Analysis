// RC8 묶음 B (U-7 · RC8_REVIEW 4.1 · 현장 C1 · B10): while a span is chosen the point lives inside it — a point outside a new
// span goes, one inside stays; a click inside moves the point and the span stays; a click outside chooses nothing; a right
// click outside or Esc lets the span go in every window (the animation too). File fixture (E2E).
import { type BrowserContext, expect, type Page, test } from '@playwright/test';

const pt = async (p: Page) => (/(Bar\d+)[^\d]*(\d+)층/.exec(await p.getByTestId('fprun-point').innerText({ timeout: 1000 }).catch(() => '')) ?? []).slice(1).join(':');
const chip = async (p: Page) => ((await p.getByTestId('fprun-chip-sel').innerText({ timeout: 1000 }).catch(() => '')).split('\n')[0].match(/선택: .*?층(?: ~ .*?층)?/)?.[0] ?? '');
async function windows(page: Page, context: BrowserContext) {
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-anim')).toBeVisible({ timeout: 30000 });
  const [aw] = await Promise.all([context.waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  await expect(aw.getByTestId('anim')).toHaveAttribute('data-state', 'stopped', { timeout: 30000 });
  const w = await context.newPage();
  await w.goto(`/roll-fp${new URL(aw.url()).search}`);
  await expect(w.locator('[data-testid="fprun-marks"]').first()).toBeVisible({ timeout: 30000 });
  await page.bringToFront();
  const cv = page.locator('[data-testid="fprun-marks"]').first();
  await cv.scrollIntoViewIfNeeded();
  const b = (await cv.boundingBox())!;
  const at = (f: number) => ({ x: b.x + b.width * f, y: b.y + b.height / 2 });
  const drag = async (f0: number, f1: number) => {
    await page.bringToFront();
    await page.mouse.move(at(f0).x, at(f0).y); await page.mouse.down();
    await page.mouse.move(at(f1).x, at(f1).y, { steps: 6 }); await page.mouse.up();
    await expect(page.getByTestId('fprun-chip-sel')).toBeVisible();
  };
  const click = async (f: number, button: 'left' | 'right' = 'left') => { await page.bringToFront(); await page.mouse.click(at(f).x, at(f).y, { button }); };
  return { aw, w, at, drag, click };
}

test('U-7: a point outside a new span goes, inside stays; a click inside moves it (span kept everywhere), outside chooses nothing', async ({ page, context }) => {
  test.setTimeout(120_000);
  const { w, drag, click } = await windows(page, context);
  await click(0.15);
  expect(await pt(page)).not.toBe('');
  await drag(0.4, 0.6);
  expect(await pt(page)).toBe(''); // (outside: gone)
  await click(0.5);
  const inside = await pt(page), span = await chip(page);
  expect(inside).not.toBe('');
  expect(span).not.toBe(''); // (before: the click let the span go)
  await expect.poll(() => pt(w)).toBe(inside);
  await expect.poll(() => chip(w)).toBe(span);
  await click(0.85);
  await page.waitForTimeout(600);
  expect(await pt(page)).toBe(inside); // (before: a point there)
  expect(await chip(page)).toBe(span);
  expect(await pt(w)).toBe(inside);
  await drag(0.45, 0.55); // (a new span around the point: it stays)
  await expect.poll(() => pt(page)).toBe(inside);
});

test('U-7 · 현장 B10: Esc and a right click outside the span let it go in every window — the animation\'s too', async ({ page, context }) => {
  test.setTimeout(120_000);
  const { aw, w, at, drag, click } = await windows(page, context);
  for (const how of ['esc', 'right'] as const) {
    await drag(0.4, 0.6);
    await expect(aw.getByTestId('anim-span')).toBeVisible({ timeout: 5000 });
    await expect.poll(() => chip(w)).not.toBe('');
    if (how === 'esc') { await page.bringToFront(); await page.mouse.move(at(0.5).x, at(0.5).y); await page.keyboard.press('Escape'); }
    else await click(0.85, 'right');
    await expect(page.getByTestId('fprun-chip-sel')).toHaveCount(0);
    await expect.poll(() => chip(w)).toBe('');
    await expect(aw.getByTestId('anim-span')).toHaveCount(0, { timeout: 5000 }); // (before: the animation kept the span)
  }
});

test('U-7 on a bar chart (롤 경향): with a span a click outside it chooses nothing; Esc lets it go on the run chart too', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/roll/E2E?rolls=R1,R2&tab=trend');
  const svg = page.locator('[data-testid="rt-rows"] svg').first();
  await expect(svg).toBeVisible({ timeout: 60000 });
  await svg.scrollIntoViewIfNeeded();
  const b = (await svg.boundingBox())!;
  const y = b.y + Math.min(b.height / 2, 40);
  await page.mouse.move(b.x + b.width * 0.4, y); await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.6, y, { steps: 6 }); await page.mouse.up();
  await expect(page).toHaveURL(/sel=/);
  const sel = new URL(page.url()).searchParams.get('sel');
  await page.mouse.click(b.x + b.width * 0.95, y);
  await page.waitForTimeout(600);
  expect(new URL(page.url()).searchParams.get('sel')).toBe(sel); // (before: the bar there was chosen and the span let go)
  await page.getByTestId('tab-fprun').click();
  await expect(page.getByTestId('fprun-chip-sel')).toBeVisible({ timeout: 30000 }); // (the one selection's span on the run chart)
  const mk = page.locator('[data-testid="fprun-marks"]').first();
  await mk.scrollIntoViewIfNeeded();
  const mb = (await mk.boundingBox())!;
  await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('fprun-chip-sel')).toHaveCount(0);
  await page.getByTestId('tab-trend').click();
  await expect(page.locator('[data-testid="rt-span"], [data-testid="rt-span-only"]')).toHaveCount(0);
});
