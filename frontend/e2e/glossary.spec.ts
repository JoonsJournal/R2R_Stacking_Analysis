// docs/GLOSSARY.md on the screens (4단계): ① ② ③ ④ — the visible text and every tooltip — use none of the
// forbidden words. Fixture: scripts/e2e_fixture.py (file dataset E2E).
import { expect, type Page, test } from '@playwright/test';

const FORBIDDEN: RegExp[] = [/품번/, /장비/, /호기/, /레이어/, /A층|B층/, /기존 기준/, /\bR0\b/, /비활성/, /적층 중(?!단)/, /진행 중 구간/,
  /잘린 롤/, /잘린 bar/, /기준값/, /탐색 N/, /계산 E/, /bar 중앙값/,
  /\|t\|\s*[>≤<]/, /기준 [\d–]/]; // significance is 't 값'; '기준' is the Datum's word only

async function words(page: Page): Promise<string> {
  return page.evaluate(() => [document.body.innerText,
    ...Array.from(document.querySelectorAll('[title]')).map((e) => e.getAttribute('title') ?? ''),
    ...Array.from(document.querySelectorAll('[aria-label]')).map((e) => e.getAttribute('aria-label') ?? '')].join('\n'));
}

for (const [name, url, ready] of [
  ['① 데이터', '/data', 'server-info'],
  ['② 설비', '/equipment', 'ab-datum'],
  ['③ 롤', '/roll/E2E?rolls=R1&parity=odd&range=fixed', 'layer-heatmaps'],
  ['④ Bar', '/bar/u/E2E|P1|20261023T080000|Bar1|S1?layer=60&parity=odd', 'bar-page'],
] as const) {
  test(`${name}: no forbidden term (docs/GLOSSARY.md)`, async ({ page }) => {
    await page.goto(url);
    await expect(page.getByTestId(ready).first()).toBeVisible();
    await page.waitForTimeout(500);
    const text = await words(page);
    expect(text.length).toBeGreaterThan(300); // the page was read
    const hits = FORBIDDEN.filter((re) => re.test(text)).map((re) => `${re} → ${text.match(re)?.[0]}`);
    expect(hits).toEqual([]);
  });
}

test('④ layer detail names its axes in the axis colours of the 3D and the profiles (#13)', async ({ page }) => {
  await page.goto('/bar/u/E2E|P1|20261023T080000|Bar1|S1?layer=60');
  const ax = page.getByTestId('detail-axes');
  await expect(ax).toContainText('MD');
  await expect(ax).toContainText('CD');
  const fills = await ax.locator('text').evaluateAll((es) => es.map((e) => e.getAttribute('fill')));
  expect(fills).toEqual(['#C25E00', '#1F5FBF']);
});
