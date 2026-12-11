// 8단계 §2-2: the 2판 frame's 파일 불러오기 — a modal from the ribbon (not the old ① screen): a file picked → its row (file · kind ·
// size) → 새 데이터셋 with a name → [로드 시작] → the load ends with the new data set on the server (the progress in the modal).
import { expect, test } from '@playwright/test';
import { settled } from './util';

function csv(): string {
  const rows: string[] = [];
  const t0 = new Date(2026, 9, 26, 9, 0, 0).getTime();
  for (let k = 1; k <= 60; k++) {
    const t = new Date(t0 + k * 2000);
    const ts = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}:${String(t.getSeconds()).padStart(2, '0')}`;
    const dx = k % 2 === 0 ? -1100 : 0;
    const v = Array.from({ length: 4 }, (_, c) => `${(dx + Math.sin(k + c)).toFixed(3)},${Math.cos(k * 1.3 + c).toFixed(3)}`).join(',');
    rows.push(`${k},A,${v},0,0,0,0,${ts}`);
  }
  return ['LayerNum,LayerGrad,FP1_DX,FP1_DY,FP2_DX,FP2_DY,FP3_DX,FP3_DY,FP4_DX,FP4_DY,FP5_DX,FP5_DY,FP6_DX,FP6_DY,StackTime', ...rows.reverse()].join('\r\n') + '\r\n';
}

test('a file picked in the modal is loaded into a new data set', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?shell=v07');
  await settled(page);
  const start = page.getByTestId('start');
  if (await start.count()) await start.locator('[data-cmd="dialog.close"]').click();
  await page.locator('.core-ribbon-tabs [data-tab="tab.home"]').click();
  await page.locator('.core-ribbon [data-cmd="baro.data.file"]').first().click();
  const m = page.getByTestId('filem');
  await expect(m).toBeVisible();
  await m.locator('input[type=file]').first().setInputFiles({ name: 'StackerLayerData_E2F_P9_2026-10-26 09_00_00_Bar1_FPValue.csv', mimeType: 'text/csv', buffer: Buffer.from(csv()) });
  await expect(m.locator('.filelist tbody tr')).toHaveCount(1);
  await expect(m.getByTestId('filem-count')).toContainText('1 개 · 알아본 것 1 · 못 알아본 것 0');
  const name = `e2e-filem-${Date.now()}`;
  await m.getByTestId('filem-target').selectOption('new');
  await m.getByLabel('새 데이터셋 이름').fill(name);
  await m.getByTestId('filem-go').click();
  await expect(m).toHaveAttribute('data-step', 'load', { timeout: 15_000 }); // (the same progress as the DB modal's step 3)
  await expect.poll(async () => ((await (await page.request.get('/api/datasets')).json()) as { name: string }[]).some((d) => d.name === name),
    { timeout: 90_000 }).toBe(true);
  const list = await (await page.request.get('/api/datasets')).json() as { id: string; name: string }[];
  for (const d of list.filter((x) => x.name === name)) expect((await page.request.delete(`/api/datasets/${d.id}`)).ok()).toBeTruthy(); // (the shared fixture as it was)
});
