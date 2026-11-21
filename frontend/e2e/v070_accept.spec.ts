// v0.7.0 G6 (docs/V070_PLAN.md 4장 받는 기준): the five screens open in the new frame from the explorer and the ribbon, with no
// window opened by itself, no letter under 12 px in the frame, no sideways overflow at 1920 and 1366, one unit colour.
import { expect, test } from '@playwright/test';
import { settled, watch } from './util';

const SCREENS = ['/data', '/equipment', '/roll/E2E?tab=trend', '/bar/E2E/2', '/cause?eq=E2E&rolls=R1'];

for (const [w, h] of [[1920, 1080], [1366, 768]] as const) {
  test(`${w}: five screens — frame letters ≥ 12 px, no overflow, one unit colour in the frame`, async ({ page }) => {
    const problems = watch(page);
    await page.setViewportSize({ width: w, height: h });
    for (const u of SCREENS) {
      await page.goto(`${u}${u.includes('?') ? '&' : '?'}shell=new`);
      await settled(page);
      const m = await page.evaluate(() => {
        let min = 99;
        for (const root of document.querySelectorAll('.ns-title, .ns-ribbon, .ns-explorer, .ns-dtabs, .ns-status'))
          for (const e of root.querySelectorAll('*')) {
            if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
            if (!e.getBoundingClientRect().width) continue;
            min = Math.min(min, parseFloat(getComputedStyle(e).fontSize));
          }
        const doms = new Set([...document.querySelectorAll('.ns-ribbon .rt .t.on, .ns-dtabs .dt.on')].map((e) => getComputedStyle(e).getPropertyValue('--d').trim()));
        return { min, overX: document.documentElement.scrollWidth - document.documentElement.clientWidth, doms: doms.size };
      });
      expect(m.min, u).toBeGreaterThanOrEqual(12);
      expect(m.overX, u).toBeLessThanOrEqual(0);
      expect(m.doms, u).toBeLessThanOrEqual(1);
    }
    expect(problems).toEqual([]);
  });
}

test('the first visit of a person: the new frame, nothing over it; the explorer opens ③ and ④', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); });
  await page.goto('/?shell=new'); // (the e2e server's first value is the old frame — a person's is the new one)
  await settled(page);
  await expect(page.locator('.nshell')).toBeVisible();
  await expect(page.locator('.modal-back')).toHaveCount(0);
  const tree = page.getByTestId('explorer');
  await tree.locator('[data-key="e:E2E"] .tw').click();
  await tree.locator('[data-key="p:E2E~P1"] .tw').click();
  await tree.locator('.tr[data-level="r"]').first().locator('.tw').click(); // (opens the roll's bars)
  await tree.locator('.tr[data-level="r"]').first().click();
  await page.getByTestId('explorer-run').click();
  await expect(page).toHaveURL(/\/roll\/E2E/);
  const bar = tree.locator('.tr[data-level="b"]').first();
  await bar.click();
  await bar.dblclick(); // (U-43, H1: a double click = the detail window)
  await expect(page.getByTestId('detail-bar')).toBeVisible();
  await page.getByTestId('explorer-tree').focus();
  await page.keyboard.press('Enter'); // (Enter = its analysis)
  await expect(page).toHaveURL(/\/bar\//);
});
