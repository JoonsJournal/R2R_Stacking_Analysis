// v0.7.0 H5 (docs/v070/V070_02, plan 3장 H5): the dark theme of the new frame — the title bar's [테마] switches and is
// remembered; the five screens have no big light area (L > 0.5 over 20 000 px²) and no text under 3 : 1 against its
// ground (disabled text aside); canvases draw again; the old frame stays light (rc8).
import { expect, type Page, test } from '@playwright/test';
import { settled } from './util';

const patches = (page: Page) => page.evaluate(() => {
  const lum = (c: string) => {
    const m = c.match(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?/);
    if (!m) return null;
    const f = (x: number) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return { l: 0.2126 * f(+m[1]) + 0.7152 * f(+m[2]) + 0.0722 * f(+m[3]), a: m[4] == null ? 1 : +m[4] };
  };
  const t = document.createElement('i'); t.style.color = 'var(--dis)'; document.body.append(t);
  const dis = getComputedStyle(t).color; t.remove();
  const ground = (el: Element | null) => {
    for (let e = el; e; e = e.parentElement) { const g = lum(getComputedStyle(e).backgroundColor); if (g && g.a >= 0.5) return g.l; }
    return 0.005;
  };
  const out: string[] = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg')) continue;
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    if (!r.width || !r.height || cs.visibility === 'hidden') continue;
    const bg = lum(cs.backgroundColor);
    if (bg && bg.a >= 0.5 && bg.l > 0.5 && r.width * r.height > 20000) out.push(`light ${el.className}`); // (a big light area; a light primary button is the mockup's)
    if (![...el.childNodes].some((c) => c.nodeType === 3 && c.textContent?.trim())) continue;
    const fg = lum(cs.color);
    if (!fg || fg.a <= 0.5 || cs.color === dis || el.closest('[aria-disabled="true"], :disabled, .off, .soon')) continue; // (disabled text: no contrast rule)
    const g = ground(el); const cr = (Math.max(fg.l, g) + 0.05) / (Math.min(fg.l, g) + 0.05);
    if (cr < 3) out.push(`text ${el.className} ${el.textContent?.trim().slice(0, 16)} ${cr.toFixed(1)}`);
  }
  return out;
});

test('[테마] switches to dark and back, remembered; the old frame stays light', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.getByTestId('tb-theme').click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await settled(page);
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.goto('/roll/E2E?shell=old');
  await settled(page);
  await expect(html).not.toHaveAttribute('data-theme', /./);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe('rgb(10, 16, 28)');
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  await page.getByTestId('tb-theme').click();
  await expect(html).toHaveAttribute('data-theme', 'light');
});

for (const path of ['/data', '/equipment', '/roll/E2E?tab=fprun', '/roll/E2E?tab=layers', '/bar', '/cause']) {
  test(`dark: no light patch, no dark text on ${path}`, async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem('r2r.theme', 'dark'); } catch { /* */ } });
    await page.goto(`${path}${path.includes('?') ? '&' : '?'}shell=new`);
    await settled(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await patches(page)).toEqual([]);
  });
}
