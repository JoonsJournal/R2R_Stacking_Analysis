// RC7 묶음 1 (멈춤 없애기): ⑤ without a roll says what to do at once (N8 — it said "계산하는 중" for ever), and ① [n개 더 계산]
// makes rolls — the count goes up, the rolls left = all − made − failed, and it says what it did (1-4: the POST went without
// the dataset and the screen said nothing). File fixture.
import { expect, test } from '@playwright/test';
import { watch } from './util';

test('⑤ 원인 분석 without a roll: the guidance and its buttons, no endless wait (N8)', async ({ page, browser }) => {
  const problems = watch(page);
  await page.goto('/cause?eq=E2E');
  await expect(page.getByTestId('cause-norolls')).toBeVisible({ timeout: 5000 });
  await expect(page.getByTestId('load-wait')).toHaveCount(0);
  await page.getByTestId('cause-norolls-recent').click();
  await expect(page).toHaveURL(/rolls=/);
  await expect(page.getByTestId('cause')).not.toHaveAttribute('data-level', '', { timeout: 60000 });
  // RC8 U-8: this browser now looks at those rolls (⑤ opened without rolls= shows them, in every window — B14), so
  // "no roll" again is another browser's
  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL, timezoneId: test.info().project.use.timezoneId });
  const fresh = await other.newPage();
  const problems2 = watch(fresh);
  await fresh.goto('/cause?eq=E2E');
  await fresh.getByTestId('cause-norolls-roll').click();
  await expect(fresh).toHaveURL(/\/roll\/E2E/);
  expect(problems).toEqual([]);
  expect(problems2).toEqual([]);
  await other.close();
});

test('① [20개 더 계산]: the count goes up and the rolls left = all − made − failed (1-4)', async ({ page }) => {
  test.setTimeout(120_000);
  const problems = watch(page);
  await page.goto('/data');
  const box = page.getByTestId('rolltrend-summary');
  await box.locator('summary').click();
  const row1 = page.getByTestId('rts-1');
  await expect(row1).toContainText('계산한 롤');
  const nums = async () => {
    const t = await row1.innerText();
    const m = /계산한 롤 (\d+) \/ (\d+)(?: · 계산 못 한 롤 (\d+))?/.exec(t)!;
    return { made: +m[1], all: +m[2], failed: +(m[3] ?? 0) };
  };
  const a = await nums();
  if (a.made + a.failed >= a.all) {  // (the other tests made every roll of the small fixture: then nothing is offered)
    await expect(page.getByTestId('rolltrend-more')).toHaveCount(0);
    expect(problems).toEqual([]);
    return;
  }
  await expect(page.getByTestId('rolltrend-more')).toContainText(`남은 롤 ${a.all - a.made - a.failed}`);
  await page.getByTestId('rolltrend-more').click();
  await expect(page.getByTestId('rolltrend-more-msg')).toContainText('계산함', { timeout: 90_000 });
  await expect.poll(async () => (await nums()).made, { timeout: 10_000 }).toBeGreaterThan(a.made);
  const b = await nums();
  expect(b.made + b.failed).toBe(Math.min(a.all, a.made + a.failed + 20));
  if (b.made + b.failed < b.all) await expect(page.getByTestId('rolltrend-more')).toContainText(`남은 롤 ${b.all - b.made - b.failed}`);
  expect(problems).toEqual([]);
});

test('a wait over 3 s has [취소] at once — it ends within a second with "취소했습니다" and [다시 시도] (1-1 rule 3 · 검토 R5-3)', async ({ page }) => {
  await page.clock.install();
  await page.route('**/api/equipments/E2E/matrix**', () => { /* never answered */ });
  await page.goto('/roll/E2E');
  await expect(page.getByText('롤 매트릭스를 불러오는 중…')).toBeVisible();
  await page.clock.fastForward(4_000);
  await page.getByTestId('load-cancel').click();
  await expect(page.getByTestId('load-cancelled')).toContainText('취소했습니다', { timeout: 1000 }); // (검토 R5-3: a cancel is not "불러오기 실패")
  await expect(page.getByTestId('load-error')).toHaveCount(0);
  await page.unroute('**/api/equipments/E2E/matrix**');
  await page.getByTestId('load-cancelled').getByRole('button', { name: '다시 시도' }).click();
  await expect(page.getByTestId('load-cancelled')).toHaveCount(0);
  await expect(page.getByTestId('load-error')).toHaveCount(0);
});
