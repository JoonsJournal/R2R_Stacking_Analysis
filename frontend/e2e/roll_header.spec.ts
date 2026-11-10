// ③ headers at 1280 / 1440 / 1920: the top bar's controls do not overlap, the roll codes fit their
// column (13 fixed-width characters), and the column width is dragged and kept.
import { expect, type Page, test } from '@playwright/test';

async function overlaps(page: Page, sel: string) {
  const boxes = await page.locator(sel).evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent)
    .map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, n: (e as HTMLElement).innerText.slice(0, 20) }; }));
  const bad: string[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1) bad.push(`${a.n} × ${b.n}`);
    }
  }
  return bad;
}

for (const width of [1280, 1440, 1920]) {
  test(`③ headers at ${width} px: no overlap, roll codes fit`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/roll/E2E');
    await expect(page.getByTestId('mx-head')).toHaveAttribute('data-fit', '1');
    expect(await overlaps(page, '.topbar .crumbs > *:not(.eq-nav), .topbar .crumbs .eq-nav > *:not(.sr-only), .topbar > .chip, .topbar > span, .topbar > .brand')).toEqual([]);
    expect(await overlaps(page, '.mx-headcols > span')).toEqual([]);
  });
}

test('③ the roll header column is dragged wider and kept after a reload', async ({ page }) => {
  await page.goto('/roll/E2E');
  const head = page.getByTestId('mx-head');
  await expect(head).toBeVisible();
  const w0 = (await head.boundingBox())!.width;
  const grip = (await page.getByRole('separator', { name: '롤 머리글 폭' }).boundingBox())!;
  await page.mouse.move(grip.x + 3, grip.y + 20);
  await page.mouse.down();
  await page.mouse.move(grip.x + 63, grip.y + 20, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await head.boundingBox())!.width).toBeGreaterThan(w0 + 40);
  await page.reload();
  await expect.poll(async () => (await page.getByTestId('mx-head').boundingBox())!.width).toBeGreaterThan(w0 + 40);
});
