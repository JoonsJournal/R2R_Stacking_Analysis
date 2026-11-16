// The analysis settings shared by ② ③ ④ (lib/analysisSettings, #10 #11 #16 #17): one parity view and one
// colour range, kept in the URL and carried ③ → ④ → ③ by the in-app links; older ③ / ④ keys still open;
// the parity view keeps every layer (the other parity dimmed) with that parity's indices; badges from the
// settings. Fixture: scripts/e2e_fixture.py (E2E, 120 layers).
import { expect, test } from '@playwright/test';
import { heatmapFirst } from './util';

heatmapFirst();

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';

test('parity and colour range ride ③ → ④ → ③; badges follow; the old keys still open', async ({ page }) => {
  await page.goto('/roll/E2E?rolls=R1&hm_m=odd&hm_r=fixed'); // ③ heatmap keys of rc4
  await expect(page).toHaveURL(/parity=odd/);
  await expect(page).toHaveURL(/range=fixed/);
  await expect(page).not.toHaveURL(/hm_m=|hm_r=/);
  const lh = page.getByTestId('layer-heatmaps');
  await expect(lh.getByTestId('parity-select').getByRole('button', { name: '홀수층' })).toHaveClass(/on/);
  await expect(lh.getByTestId('ab-datum')).toHaveText('Datum N=20');
  await expect(lh.getByTestId('ab-parity')).toHaveText('홀수층만');
  await expect(lh.getByTestId('ab-range')).toHaveText('색 범위 고정');
  await expect(page.locator('#range')).toHaveValue('fixed'); // the ③ matrix shows the same setting
  await expect(lh.getByTestId('lh-range')).toHaveAttribute('data-hi', '10'); // t_x fixed ±10 (display table)
  await page.goto(`${BAR}?${new URL(page.url()).searchParams.toString()}`);
  await expect(page.getByTestId('parity-select').getByRole('button', { name: '홀수층' })).toHaveClass(/on/);
  await expect(page.getByTestId('ab-parity')).toHaveText('홀수층만');
  await expect(page.locator('#bar-range')).toHaveValue('fixed');
  await page.getByTestId('parity-select').getByRole('button', { name: '짝수층' }).click();
  await expect(page).toHaveURL(/parity=even/);
  await page.getByRole('button', { name: '③ 롤 보기로' }).click();
  await expect(page).toHaveURL(/\/roll\/E2E\?.*parity=even/);
  await expect(page.getByTestId('layer-heatmaps').getByTestId('ab-parity')).toHaveText('짝수층만');
});

test('④ parity view: the API sends every layer with that parity\'s indices, ④ ?mode= still opens and shows only that parity', async ({ page, request }) => {
  const list = await (await request.get('/api/datasets')).json() as { id: string; name: string }[];
  const ds = list.find((d) => d.name === 'e2e')!.id;
  const u = encodeURIComponent('E2E|P1|20261023T080000|Bar1|S1');
  const all = await (await request.get(`/api/bar?dataset=${ds}&uid=${u}`)).json();
  const odd = await (await request.get(`/api/bar?dataset=${ds}&uid=${u}&mode=odd`)).json();
  expect(odd.layers.layer_idx).toEqual(all.layers.layer_idx); // all layers: the screen dims the other parity
  expect(odd.features.tilt_um_per_layer).not.toBe(all.features.tilt_um_per_layer); // odd__ indices
  await page.goto(`${BAR}?mode=odd&layer=60`);
  await expect(page).toHaveURL(/parity=odd/);
  await expect(page).not.toHaveURL(/[?&]mode=/);
  await expect(page.getByTestId('ab-parity')).toHaveText('홀수층만');
  await expect(page.getByLabel('층 번호 (Enter)')).toHaveValue('59'); // a hidden (even) layer → the nearest odd one, a tie goes down (D2 2.8)
});

test('② follows the colour range of ③ (one display table)', async ({ page }) => {
  await page.goto('/equipment?metric=Tilt&range=fixed');
  await expect(page.getByTestId('ab-range')).toHaveText('색 범위 고정');
  await page.goto('/equipment?metric=Tilt');
  await expect(page.getByTestId('ab-range')).toHaveText('색 범위 고정'); // this browser keeps the last choice
  await page.goto('/equipment?metric=Tilt&range=auto');
  await expect(page.getByTestId('ab-range')).toHaveCount(0); // the URL wins
});

test('one place for the analysis settings of the server (GET /settings)', async ({ request }) => {
  const s = await (await request.get('/api/settings')).json();
  expect(s.roll_gap_minutes_db).toBe(180);
  expect(s.roll_in_progress_minutes).toBe(20);
  expect([s.t_min, s.t_weak, s.datum_n]).toEqual([3, 2, 20]);
  expect(s.layers.s.max).toBe(5); // µm (v0.6)
});

test('④ parity view: the card header counts that parity\'s layers (120-layer fixture → 60)', async ({ page }) => {
  await page.goto('/bar/u/E2E|P1|20261023T080000|Bar1|S1?parity=odd');
  await expect(page.locator('.side-cards').getByText(/홀수층만 \d+층/)).toHaveText('홀수층만 60층');
});
