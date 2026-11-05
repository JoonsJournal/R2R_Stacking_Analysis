// ④ Bar view of DB bars (seeded test SQL Server; skipped without it): the camera layout is drawn
// (side-middle cameras of 5 / 6-camera units), a camera off for the bar is an X 'FPn OFF', the badge
// names the AB stacking correction; ③ says '롤 구분 = DB(Roll 필드)'.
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
    await page.goto(`/bar/u/${encodeURIComponent(off.uid)}?dataset=${ds}&layer=60`);
    await expect(page.getByTestId('cam-badge')).toContainText('카메라 5대 · FP2 OFF · X 적층');
    await expect(page.getByTestId('fp-off')).toContainText('FP2 OFF');
    await expect(page.getByTestId('cam-layout')).toContainText('FP2 OFF (나머지로 계산)');
    const six = (await (await request.get(`/api/equipments/SEQ6/bars?dataset=${ds}`)).json()).bars.find((b: { status: string }) => b.status === 'valid');
    await page.goto(`/bar/u/${encodeURIComponent(six.uid)}?dataset=${ds}&layer=60`);
    await expect(page.getByTestId('cam-badge')).toContainText('카메라 6대 · Y 적층 보정 1467 µm');
    await expect(page.getByTestId('fp-mid')).toHaveCount(2); // FP2 left middle, FP5 right middle
    await page.getByRole('button', { name: '③ 롤 보기로' }).click();
    await expect(page.getByTestId('roll-badge')).toHaveText('롤 구분 = DB(Roll 필드)');
  } finally {
    await request.delete(`/api/datasets/${ds}`);
  }
});
