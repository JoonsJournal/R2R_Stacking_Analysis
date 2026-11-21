// v0.7.0 J4 (docs/v070/V070_02 6.2 · 7장): in the new frame no HTML text below 12 px on the five screens and in what opens
// over them (상세 창 · 퀵 메뉴), and the frame's heights are the mockup's (40 · 34 · 98 · 36 · 28). The old frame keeps rc8's sizes.
import { expect, type Page, test } from '@playwright/test';
import { settled } from './util';

const smallText = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent?.trim() || !el || el.closest('svg')) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    if (parseFloat(cs.fontSize) < 11.95) out.push(`${cs.fontSize} ${el.className} ${n.textContent.trim().slice(0, 20)}`);
  }
  return out;
});

for (const path of ['/data', '/equipment', '/roll/E2E', '/bar', '/cause']) {
  test(`no text below 12 px on ${path}`, async ({ page }) => {
    await page.goto(`${path}?shell=new`);
    await settled(page);
    expect(await smallText(page)).toEqual([]);
  });
}

test('the frame heights; the detail window and a quick menu too; the old frame keeps its sizes', async ({ page }) => {
  await page.goto('/roll/E2E?shell=new');
  await settled(page);
  const h = await page.evaluate(() => {
    const r = (s: string) => Math.round(document.querySelector(s)?.getBoundingClientRect().height ?? -1);
    return [r('.ns-title'), r('.ns-ribbon .rt'), r('.ns-ribbon') - r('.ns-ribbon .rt'), r('.ns-dtabs'), r('.ns-status')];
  });
  expect(h).toEqual([40, 34, 98, 36, 28]);
  await page.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '보기' }).click();
  await page.locator('.ns-ribbon [data-cmd="view.detail"]').click();
  await expect(page.getByTestId('detail')).toBeVisible();
  await page.getByTestId('doc-tabs').locator('.dt').first().click({ button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  expect(await smallText(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.goto('/roll/E2E?shell=old');
  await settled(page);
  expect((await smallText(page)).length).toBeGreaterThan(0); // (rc8 as it was)
});
