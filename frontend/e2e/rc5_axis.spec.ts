// RC5 4 the common bar axis of ③'s analysis tabs: a bar at the same x (1 px) on FP 연속 차트 · 층 히트맵 · 품질 사슬 ·
// Datum 추세 (each tab's own drawing — data-bar-x from the element it drew on); a zoom made on one tab is the other
// tabs' too; [같은 폭] gives every bar the same width on every tab. Fixture: scripts/e2e_fixture.py.
import { expect, type Page, test } from '@playwright/test';
import { watch } from './util';

const TABS: [string, string][] = [['fprun', '[data-testid=fprun-chart] canvas'], ['layers', '[data-testid=lh-panel] canvas'],
  ['chain', '[data-testid=chain-svg]'], ['datum', '[data-testid=datum-chart-translation_md]']];

async function xs(page: Page, sel: string): Promise<Record<string, number>> {
  const el = page.locator(sel).first();
  await expect(el).toHaveAttribute('data-bar-x', /\[\[/);
  return el.evaluate((e) => { const r = e.getBoundingClientRect();
    return Object.fromEntries((JSON.parse(e.getAttribute('data-bar-x') || '[]') as [string, number][]).map(([u, x]) => [u, r.left + x])); });
}

async function tab(page: Page, k: string) {
  await page.getByTestId(`tab-${k}`).click();
  await expect(page.getByTestId(`tab-${k}`)).toHaveAttribute('aria-selected', 'true');
}

test('the same bar at the same x on the four tabs (1 px), at two window sizes', async ({ page }) => {
  const problems = watch(page);
  for (const [w, h] of [[1920, 1080], [1366, 768]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/roll/E2E');
    await tab(page, 'fprun'); // (the analysis tab is remembered from the round before)
    await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
    const at: Record<string, Record<string, number>> = {};
    for (const [k, sel] of TABS) { await tab(page, k); at[k] = await xs(page, sel); }
    const base = at.fprun;
    const uids = Object.keys(base);
    expect(uids.length).toBeGreaterThan(2);
    for (const [k] of TABS.slice(1)) {
      const common = uids.filter((u) => at[k][u] != null);
      expect(common.length, `${k} shares bars with the FP run chart`).toBeGreaterThan(0);
      for (const u of common) expect(Math.abs(at[k][u] - base[u]), `${k} ${u} at ${w}`).toBeLessThanOrEqual(1);
    }
  }
  expect(problems).toEqual([]);
});

test('a zoom on one tab is the others\' too; [같은 폭] makes every bar the same width', async ({ page }) => {
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
  await page.getByTestId('fprun-tool-zoom').click();
  const c = page.getByTestId('fprun-chart').first().locator('canvas').first();
  await c.scrollIntoViewIfNeeded();
  const b = (await c.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.1, b.y + 30); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.45, b.y + 30, { steps: 5 }); await page.mouse.up();
  await expect(page.getByTestId('axis-zoom')).toBeVisible();
  const z = await page.getByTestId('axis-controls').getAttribute('data-zoom');
  expect(z).not.toBe('');
  for (const k of ['chain', 'datum', 'layers']) {
    await tab(page, k);
    await expect(page.getByTestId('axis-controls')).toHaveAttribute('data-zoom', z!);
  }
  await tab(page, 'chain');
  const zoomed = await xs(page, '[data-testid=chain-svg]');
  await page.getByTestId('axis-zoom').getByRole('button').click();
  await expect(page.getByTestId('axis-controls')).toHaveAttribute('data-zoom', '');
  const whole = await xs(page, '[data-testid=chain-svg]');
  expect(Object.keys(whole).length).toBeGreaterThan(Object.keys(zoomed).length);
  // equal widths
  await page.getByTestId('axis-mode-equal').click();
  await expect(page.getByTestId('axis-controls')).toHaveAttribute('data-mode', 'equal');
  const eq = Object.values(await xs(page, '[data-testid=chain-svg]')).sort((a, c2) => a - c2);
  const gaps = eq.slice(1).map((x, i) => x - eq[i]);
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
  await page.getByTestId('axis-mode-layers').click();
});
