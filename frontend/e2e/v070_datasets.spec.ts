// 8단계 §2-3 (시안 5): the 2판 frame's 데이터 세트 — a modal from the ribbon (not the old ① screen): every data set a row with its
// country · site (a file data set: '파일') · the data's time · bars · size · state ('지금 엶' for the one shown); the shown one cannot
// be removed (said why); [열기] on another changes the frame's data set the explorer's own way (its root line).
import { expect, test } from '@playwright/test';
import { settled } from './util';

test('the list, the shown one marked and kept, [열기] changes the data set', async ({ page }) => {
  const list = await (await page.request.get('/api/datasets')).json() as { id: string; name: string }[];
  test.skip(list.length < 2, 'the fixture has one data set');
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.file"]').click();
  await page.locator('.core-ribbon [data-cmd="baro.go.data"]').first().click();
  const m = page.getByTestId('dsp');
  await expect(m).toBeVisible();
  await expect(m.getByTestId('dsp-row')).toHaveCount(list.length);
  const open = m.locator('[data-testid=dsp-row][data-open="1"]');
  await expect(open).toHaveCount(1);
  await expect(open.getByTestId('dsp-state')).toContainText('지금 엶');
  await expect(open).toHaveAttribute('aria-selected', 'true'); // (the one shown is picked first — 시안 S8_5's right side)
  await expect(m.getByTestId('dsp-delete')).toBeDisabled();
  await expect(m.getByTestId('dsp-open')).toBeDisabled();
  await expect(m.getByTestId('dsp-disk')).toContainText(/디스크 여유 .+ · DB 캐시/); // (§9-2 · C32)
  await m.getByTestId('dsp-history').locator('summary').click(); // (§9-2 · F60 ~ F68 — the old 최근 로드 in the 2판 frame, no router there)
  await expect(m.getByTestId('dsp-history')).toContainText('최근 받기'); // (S7-180 §4-2: the 2판's word)
  const other = m.locator('[data-testid=dsp-row][data-open="0"]').first();
  const id = await other.getAttribute('data-id');
  const name = list.find((d) => d.id === id)!.name;
  await other.click();
  await expect(m.getByTestId('dsp-side')).toContainText(name);
  await expect(m.getByTestId('dsp-delete')).toBeEnabled();
  await m.getByTestId('dsp-recompute').click(); // (U-204 차례 3: a job — the bar · the time passed beside it · done)
  await expect(m.getByTestId('dsp-recompute-progress')).toBeVisible();
  await expect(m.getByTestId('dsp-recompute-progress')).toContainText('지남');
  await expect(m.getByTestId('dsp-recompute-done')).toBeVisible({ timeout: 60_000 });
  await m.getByTestId('dsp-open').click();
  await expect(page.getByTestId('dsp')).toHaveCount(0);
  await expect(page.locator('.core-explorer')).toContainText(name, { timeout: 20_000 });
});
