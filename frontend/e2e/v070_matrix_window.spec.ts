// v0.7 2판 · 5단계 차례 3-가 걸음 14 (ARCH_07 6.5 G-e — the windows' scenario): the roll matrix as a 2판 window on the e2e
// fixture (E2E · P1 · R1 – R3): the model picked → the matrix's rows · the index from the tool row (Tilt — the fixture has no
// final grades) and 롤 요약 follows (the group's option) · a cell pressed → that bar is the current one ·
// a period dragged → 롤 요약 asks in it and both heads say it · the × on one head lets it go for both · reloaded: the windows
// and the index come back · no page problem.
import { appendFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import { settled, watch } from './util';

const MARKS = `${process.env.HOME}/r2r_v070/logs/matrix_marks.log`; // (검토 S7-143 §4: the slow reloads' marks — read by the night · the gate)

const row = (page: Page, level: number, text?: string) =>
  page.locator(`[role=treeitem][aria-level="${level}"]`, text ? { hasText: text } : {}).first();

test('2판: the roll matrix — model · the index for the group · a cell · a period and its × · reload', async ({ page }) => {
  test.setTimeout(150_000);
  const problems = watch(page);
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
  for (const [level, name] of [[2, 'E2E'], [3, 'P1']] as const) {
    const r = row(page, level, name);
    await expect(r).toBeVisible({ timeout: 30_000 });
    if ((await r.getAttribute('aria-expanded')) !== 'true') await r.locator('.core-fold').click();
  }
  await row(page, 3, 'P1').click(); // (the model)
  await page.locator('.core-ribbon-tabs [data-tab="tab.home"]').click();
  await page.locator('[data-cmd="arrange.side"]').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.roll"]').click();
  for (const id of ['rollmatrix', 'rollsum']) await page.locator(`.core-ribbon [data-cmd="open.${id}"]`).click();
  const mx = page.getByTestId('matrix-body'), sum = page.getByTestId('cards-body-sum');
  const mxWin = page.locator('.core-win', { has: mx }), sumWin = page.locator('.core-win', { has: sum });
  await expect(mx.getByTestId('mx-main')).toBeVisible({ timeout: 60_000 });
  await expect(mx.getByTestId('period-count')).toContainText('롤 3/3', { timeout: 30_000 });

  // the index from the matrix's tool row — the group's option: 롤 요약 follows
  await mxWin.locator('.core-win-tools [data-cmd="opt.rollmatrix.metric"]').click();
  await page.locator('[data-list="opt.rollmatrix.metric"] [data-cmd="opt.rollmatrix.metric.Tilt"]').click();
  for (const w of [mxWin, sumWin]) await expect(w.locator('.core-win-tools')).toContainText('Tilt', { timeout: 30_000 });

  // a cell pressed → that bar is the current one (drawn chosen — the body's data-sel)
  await expect(mx.getByTestId('mx-main')).toBeVisible({ timeout: 30_000 }); // (asked again in Tilt)
  await page.waitForTimeout(500);
  const g = (await mx.getByTestId('mx-main').boundingBox())!;
  await page.mouse.click(g.x + 6, g.y + 11);
  await expect(mx).toHaveAttribute('data-sel', /\|Bar\d+\|/, { timeout: 30_000 });

  // a period dragged on the matrix's bar → both heads say it · 롤 요약 asks in it
  const pb = (await mx.getByTestId('period-brush').boundingBox())!;
  await page.mouse.move(pb.x + pb.width * 0.02, pb.y + pb.height / 2);
  await page.mouse.down();
  await page.mouse.move(pb.x + pb.width * 0.5, pb.y + pb.height / 2, { steps: 10 });
  await page.mouse.up();
  for (const w of [mxWin, sumWin]) await expect(w.locator('.core-win-line')).toContainText('기간', { timeout: 30_000 });
  // the × on 롤 요약's head lets it go for both
  await sumWin.locator('[data-cmd="win.lineClear"]').click();
  for (const w of [mxWin, sumWin]) await expect(w.locator('.core-win-line', { hasText: '기간' })).toHaveCount(0, { timeout: 30_000 }); // (the line goes)
  await expect(mx.getByTestId('period-count')).toContainText('롤 3/3');

  // reloaded: the windows and the index come back
  // (검토 S7-143 §4: four time marks — reload done · data sets in · the matrix asked · its answer; over 20 s they go to the log)
  const t0 = Date.now(), mark: Record<string, number> = {};
  const onReq = (r: { url(): string }) => { if (/\/equipments\/[^/]+\/matrix/.test(r.url()) && mark.asked == null) mark.asked = Date.now() - t0; };
  const onRes = (r: { url(): string }) => { const u = r.url(); if (/\/api\/datasets(\?|$)/.test(u) && mark.datasets == null) mark.datasets = Date.now() - t0; if (/\/equipments\/[^/]+\/matrix/.test(u) && mark.answer == null) mark.answer = Date.now() - t0; };
  page.on('request', onReq); page.on('response', onRes);
  await page.reload(); mark.reload = Date.now() - t0;
  await expect(page.getByTestId('matrix-body').getByTestId('mx-main')).toBeVisible({ timeout: 60_000 }).finally(() => {
    mark.drawn = Date.now() - t0; page.off('request', onReq); page.off('response', onRes);
    if (mark.drawn > 20_000) { /* (the answer may come fast and the drawing not — logged on the drawing's time, after3 18:21) */ const line = `MATRIX_SLOW ${new Date().toISOString()} ${JSON.stringify(mark)}`; console.log(line); try { appendFileSync(MARKS, `${line}\n`); } catch { /* none */ } } // (a passing retry drops the first try's output — kept in a file too)
  }); // (asked again cold — longer than settled's 10 s when the two projects share the server)
  await expect(page.getByText(/불러오는 중/)).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator('.core-win', { has: page.getByTestId('matrix-body') }).locator('.core-win-tools')).toContainText('Tilt', { timeout: 30_000 });
  expect(await page.locator('.core-win:has(.baro-cards-body)').count()).toBe(1);
  expect(problems).toEqual([]);
});
