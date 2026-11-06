// ④ Bar view of DB bars (seeded test SQL Server; skipped without it): the camera layout is drawn
// (side-middle cameras of 5 / 6-camera units), a camera off for the bar is an X 'FPn OFF', the badge
// names the AB stacking correction; ③ says '롤 구분 = DB(롤 코드·연속성)'. [◀ 이전 bar] [다음 bar ▶] /
// PageUp · PageDown walk the roll keeping the layer and the settings; the layer detail has the margin rates.
import { type APIRequestContext, expect, test } from '@playwright/test';

async function loadDay1(request: APIRequestContext): Promise<string | null> {
  const sites = (await (await request.get('/api/sites')).json()) as { sites: unknown[] };
  if (!sites.sites.length) return null;
  const r = await request.post('/api/sites/test/load', { data: {
    from: '2026-11-02T00:00:00', to: '2026-11-02T23:59:59', equips: ['SEQ5', 'SEQ6'], models: [], boundary: 'roll_complete',
    new_dataset: true, new_dataset_name: `e2e-db-bar-${Date.now()}` } });
  const job = (await r.json()).job_id as string;
  for (let i = 0; i < 300; i++) {
    const s = await (await request.get(`/api/load/${job}`)).json();
    if (s.status === 'done') return s.summary.dataset_id as string;
    if (s.status === 'failed') throw new Error(s.error);
    await new Promise((res) => setTimeout(res, 200));
  }
  throw new Error('load timeout');
}

test('④ draws the camera layout of DB bars and marks the off camera', async ({ page, request }) => {
  test.setTimeout(120_000);
  const ds = await loadDay1(request);
  test.skip(!ds, 'test SQL Server not running');
  try {
    const bars = (await (await request.get(`/api/equipments/SEQ5/bars?dataset=${ds}`)).json()).bars as { uid: string; bar_id: number; status: string }[];
    const off = bars.find((b) => b.bar_id === 2 && b.status === 'valid')!; // FP2 off for this whole bar
    // a file dataset seen first (built-in 기존) must not become this browser's choice over the DB default
    const file = ((await (await request.get('/api/datasets')).json()) as { id: string; name: string }[]).find((d) => d.name === 'e2e')!; // the fixture (E2E)
    await page.goto(`/roll/E2E?dataset=${file.id}`);
    await expect(page.getByTestId('mx-head')).toBeVisible();
    await page.goto(`/bar/u/${encodeURIComponent(off.uid)}?dataset=${ds}&layer=60`);
    await expect(page.getByTestId('cam-badge')).toContainText('카메라 5대 · FP2 OFF · X 적층');
    await expect(page.getByTestId('fp-off')).toContainText('FP2 OFF');
    await expect(page.getByTestId('cam-layout')).toContainText('FP2 OFF (나머지로 계산)');
    const six = (await (await request.get(`/api/equipments/SEQ6/bars?dataset=${ds}`)).json()).bars.find((b: { status: string }) => b.status === 'valid');
    await page.goto(`/bar/u/${encodeURIComponent(six.uid)}?dataset=${ds}&layer=60`);
    await expect(page.getByTestId('cam-badge')).toContainText('카메라 6대 · Y 적층 보정 1467 µm');
    // a DB dataset opens with the company Datum (odd / even layers 1–20 averaged apart); a file dataset keeps 기존
    await expect(page.getByTestId('cards-ref')).toHaveText('기준 = 회사 Datum (홀짝별 1~20층 평균)');
    await expect(page.getByTestId('datum-info')).toContainText('Datum 홀 10 · 짝 10층');
    await expect(page.getByTestId('datum-info')).toContainText('설계 엇갈림 대비 편차');
    await expect(page.getByRole('group', { name: '계산 기준' }).getByRole('button', { name: '회사 Datum' })).toHaveClass(/on/);
    await expect(page.getByTestId('fp-mid')).toHaveCount(2); // FP2 left middle, FP5 right middle
    await page.getByRole('button', { name: '③ 롤 보기로' }).click();
    await expect(page.getByTestId('roll-badge')).toHaveText('롤 구분 = DB(롤 코드·연속성)');
  } finally {
    await request.delete(`/api/datasets/${ds}`);
  }
});

test('④ previous / next bar: buttons and PageUp / PageDown keep the layer, scale and reference; first and last are disabled; margin rates ours | DB', async ({ page, request }) => {
  test.setTimeout(120_000);
  const ds = await loadDay1(request);
  test.skip(!ds, 'test SQL Server not running');
  try {
    const bars = (await (await request.get(`/api/equipments/SEQ6/bars?dataset=${ds}`)).json()).bars as { uid: string; bar_id: number; status: string; roll_id: string; usable: boolean }[];
    const rolls = [...new Set(bars.map((b) => b.roll_id))];
    const inFirst = bars.filter((b) => b.roll_id === rolls[0] && b.usable);
    await page.goto(`/bar/u/${encodeURIComponent(inFirst[0].uid)}?dataset=${ds}&layer=40&xy=150`);
    await expect(page.getByTestId('bar-prev')).toBeDisabled(); // the first bar of the first roll
    await expect(page.getByTestId('bar-pos')).toContainText(`1/${inFirst.length}`);
    await page.getByTestId('bar-next').click();
    await expect(page).toHaveURL(new RegExp(encodeURIComponent(inFirst[1].uid).replace(/[|%]/g, '.')));
    await expect(page).toHaveURL(/layer=40/);
    await expect(page).toHaveURL(/xy=150/);
    await expect(page.getByTestId('bar-pos')).toContainText(`2/${inFirst.length}`);
    await expect(page.getByTestId('scale-badge')).toContainText('XY ×150');
    await page.locator('body').click({ position: { x: 5, y: 5 } }); // focus out of the bar list
    await page.keyboard.press('PageUp');
    await expect(page.getByTestId('bar-pos')).toContainText(`1/${inFirst.length}`);
    await page.keyboard.press('PageDown');
    await expect(page.getByTestId('bar-pos')).toContainText(`2/${inFirst.length}`);
    // the last bar of the last roll: 다음 disabled
    const last = bars.filter((b) => b.roll_id === rolls[rolls.length - 1] && b.usable).pop()!;
    await page.goto(`/bar/u/${encodeURIComponent(last.uid)}?dataset=${ds}&layer=40`);
    await expect(page.getByTestId('bar-next')).toBeDisabled();
    await expect(page.getByTestId('bar-prev')).toBeEnabled();
    // margin rates of the selected layer: one row per point, ours and the DB's agree (seed = company formula)
    const t = page.getByTestId('margin-table');
    await expect(t).toContainText('마진율 (%) — 우리 계산 | DB 값');
    await expect(t.getByTestId('margin-row')).toHaveCount(6);
    await expect(t.locator('.warn-txt')).toHaveCount(0);
    await expect(t.getByTestId('margin-grade')).toContainText(/GRADE[A-D][A-E]/);
  } finally {
    await request.delete(`/api/datasets/${ds}`);
  }
});
