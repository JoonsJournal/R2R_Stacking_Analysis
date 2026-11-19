// RC6 7-0 (수신함 #25 · 검토 N1-1): ③ 전체 보기의 [한 칸 | 두 칸] — only in 전체; 두 칸 = per row an odd lane above and an even
// lane below, each with its own value axis; back to 한 칸 gives the same axes as before. File fixture.
import { expect, test } from '@playwright/test';
import { watch } from './util';

test('7-0 전체 보기 [한 칸 | 두 칸]: odd lane above, even below, own axes; 한 칸 again as before', async ({ page }) => {
  const problems = watch(page);
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  const charts = page.getByTestId('fprun-chart');
  await expect(charts.first()).toBeVisible({ timeout: 30000 });
  await page.getByTestId('fprun-parity-all').first().click();
  const axes = () => charts.evaluateAll((cs) => cs.map((c) => `${c.getAttribute('data-key')}|${c.getAttribute('data-lane')}|${c.getAttribute('data-value-min')}|${c.getAttribute('data-value-max')}`));
  await expect(page.getByTestId('fprun-split')).toHaveAttribute('data-split', 'one');
  const before = await axes();
  await page.getByTestId('fprun-split-two').click();
  await expect(page.getByTestId('fprun-split-row').first()).toBeVisible();
  const lanes = await charts.evaluateAll((cs) => cs.map((c) => c.getAttribute('data-lane')));
  expect(lanes.length).toBe(before.length * 2);
  expect(lanes.slice(0, 2)).toEqual(['odd', 'even']);
  expect(await charts.nth(0).getAttribute('data-parity')).toBe('odd');
  await page.getByTestId('fprun-parity-odd').first().click();
  await expect(page.getByTestId('fprun-split')).toHaveCount(0);
  await page.getByTestId('fprun-parity-all').first().click();
  await page.getByTestId('fprun-split-one').click();
  await expect.poll(axes).toEqual(before);
  expect(problems).toEqual([]);
});
