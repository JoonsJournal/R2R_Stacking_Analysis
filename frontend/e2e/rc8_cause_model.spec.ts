// RC8 5장 (RC7 S-B4): ⑤ asks the roll trend with its rolls' own model — without one the server took the equipment's first
// model, and on an equipment with several models (the company's) the trend had no bars and ③'s analysis condition
// (이 bar 들만) was silently dropped from ⑤.
import { expect, test } from '@playwright/test';

test('⑤ asks the roll trend of its rolls with their model (S-B4)', async ({ page }) => {
  test.setTimeout(120_000);
  const asked: string[] = [];
  page.on('request', (r) => { if (/\/roll-trend\?/.test(r.url())) asked.push(r.url()); });
  await page.goto('/cause?eq=E2E');
  await page.getByTestId('cause-norolls-recent').click();
  await expect(page.getByTestId('cause')).not.toHaveAttribute('data-level', '', { timeout: 60_000 });
  await expect.poll(() => asked.length, { timeout: 30_000 }).toBeGreaterThan(0);
  expect(asked.every((u) => /[?&]product=/.test(u))).toBe(true);
});
