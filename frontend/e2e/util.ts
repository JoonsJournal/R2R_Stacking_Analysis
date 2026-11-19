// Shared e2e checks: every screen ends without a console error, a failed API request (4xx/5xx) or a
// loading text left behind.
import { expect, type Page, test } from '@playwright/test';

export function watch(page: Page) {
  const problems: string[] = [];
  page.on('console', (m) => {
    // three.js deprecation notice from the r3f renderer itself (library, not this app)
    if ((m.type() === 'error' || m.type() === 'warning') && !/THREE\.Clock/.test(m.text())) problems.push(`console ${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  return problems;
}

export async function settled(page: Page) {
  await page.waitForLoadState('networkidle');
  await expect(page.getByText(/불러오는 중/)).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByTestId('load-error')).toHaveCount(0);
}

/** ③'s first tab is the FP run chart (rc4 roll 2): specs written for the layer heatmap open that tab as before. */
export function heatmapFirst(): void {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => { try { if (!localStorage.getItem('r2r.roll.tab')) localStorage.setItem('r2r.roll.tab', 'layers'); } catch { /* none */ } });
  });
}

/** RC5 2.1 the zoom key of the browser the tests run in (the app finds it the same way: Mac ⌘, else Ctrl). */
export const ZOOM_KEY = process.platform === 'darwin' ? 'Meta' : 'Control';
