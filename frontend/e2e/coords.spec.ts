// ④ coordinate modes on a file dataset (D2 2.3, fixture scripts/e2e_fixture.py): [보정값 | Datum 상대값 | 둘 다]
// sit next to the Datum N=20 chip; the camera table has the four corner cameras and no margin columns; 보정값
// shows the CSV values, draws the 3D stack at each camera Datum and the t(z) columns as the actual centre;
// the indices never change with the mode.
import { expect, test } from '@playwright/test';
import { heatmapFirst } from './util';

heatmapFirst();

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';

test('file bar: the selector, the camera table and the modes; the indices stay the same', async ({ page, request }) => {
  await page.goto(`${BAR}?layer=60`);
  const sel = page.getByTestId('ref-select');
  await expect(sel.getByRole('button')).toHaveText(['보정값', 'Datum 상대값', '둘 다']); // the only buttons
  await expect(sel.locator('input')).toHaveCount(0);
  await expect(sel.getByRole('button', { name: '보정값' })).toHaveAttribute('title', /보정값 \(Corrected\) — 측정값에서 엇갈림 보정과 측정 의심 정리를 거친 값\. 카메라 이미지 중심 기준, 카메라 설치 오프셋 포함/);
  const ct = page.getByTestId('cam-table');
  await expect(ct.getByTestId('cam-row')).toHaveCount(4);
  await expect(ct.locator('thead th')).toHaveText(['점', /^(측정값|보정값) \(x, y\)$/, 'Datum (x̄, ȳ)', 'd (dx, dy)']); // no L / W for files
  await expect(page.getByTestId('margin-box')).toHaveCount(0); // no margin boxes without L / W
  const cards = await page.locator('.side-cards').innerText();
  const list = await (await request.get('/api/datasets')).json() as { id: string; name: string }[];
  const ds = list.find((d) => d.name === 'e2e')!.id;
  const api = await (await request.get(`/api/bar?dataset=${ds}&uid=${encodeURIComponent('E2E|P1|20261023T080000|Bar1|S1')}`)).json();
  const k = api.layers.layer_idx.indexOf(60);
  await sel.getByRole('button', { name: '보정값' }).click();
  await expect(page).toHaveURL(/coord=abs/);
  await expect(ct.getByTestId('cam-actual').first()).toHaveText(`${api.cams.points[0].x[k].toFixed(1)}, ${api.cams.points[0].y[k].toFixed(1)}`);
  await expect(ct.getByTestId('cam-actual').first()).toHaveClass(/hl/);
  await expect(page.getByTestId('abs-badge')).toHaveCount(1); // on the badge row (or folded into "+n")
  await expect(page.getByTestId('profile-tx')).toContainText('t_x (MD) · 보정값');
  expect(await page.locator('.side-cards').innerText()).toBe(cards); // the indices do not follow the mode
  await page.reload();
  await expect(sel.getByRole('button', { name: '보정값' })).toHaveClass(/on/);
  await sel.getByRole('button', { name: 'Datum 상대값' }).click();
  await expect(page).not.toHaveURL(/coord=/);
  await expect(page.getByTestId('abs-badge')).toHaveCount(0);
});

test('file dataset: GRADE / 마진율 have no values — grey 3D, a note in the ③ heatmap', async ({ page }) => {
  await page.goto(`${BAR}?layer=60&color=grade`);
  await expect(page.getByTestId('legend-grade')).toBeVisible();
  await page.goto('/roll/E2E?hm_p=margin_min');
  await expect(page.getByTestId('lh-quality-none')).toHaveText('GRADE·마진율은 DB 데이터셋만 (이 데이터셋에는 값 없음)');
});

test('the parity offset error is the common-reference value (as rc3 / ②③), labelled so', async ({ page, request }) => {
  await page.goto(`${BAR}?layer=60`);
  await page.getByText('상세 지수 · 상면 겹침', { exact: true }).click();
  const row = page.getByTestId('stagger-deviation');
  await expect(row).toContainText('홀짝 오프셋 오차(공통 기준)');
  await expect(row).toHaveAttribute('title', /공통 기준\(bar 전체 층의 공통 원점\)으로 로드 때 계산한 값/);
  const list = await (await request.get('/api/datasets')).json() as { id: string; name: string }[];
  const ds = list.find((d) => d.name === 'e2e')!.id;
  const u = encodeURIComponent('E2E|P1|20261023T080000|Bar1|S1');
  const a = (await (await request.get(`/api/bar?dataset=${ds}&uid=${u}`)).json()).features.parity_offset_error_um;
  const b = (await (await request.get(`/api/bar?dataset=${ds}&uid=${u}&n=60`)).json()).features.parity_offset_error_um;
  expect(a).toBe(b); // the API's n (tests / development only) does not move it
  await expect(row).toContainText(`${a.toFixed(2)} µm`);
});

test('the profile columns follow the mode buttons: titles, the overlay box only in 둘 다, s · θ Datum-based', async ({ page }) => {
  await page.goto(`${BAR}?layer=60`);
  const sel = page.getByTestId('ref-select');
  const tx = page.getByTestId('profile-tx');
  const sHead = async () => (await page.getByTestId('profile-s').locator('.lp-head').innerText());
  await expect(tx).toContainText('t_x (MD)');
  await expect(tx).not.toContainText('보정값');
  await expect(page.getByTestId('abs-trace')).toHaveCount(0);
  await expect(page.getByTestId('profile-s')).toContainText('간격 Δ̄ µm · Datum');  // short names (fix 7), the full one on hover
  await expect(page.getByTestId('profile-s').getByTestId('profile-title')).toHaveAttribute('title', /간격 변화 Δ̄ \(층값, µm\) · Datum 기준/);
  await expect(page.getByTestId('profile-theta')).toContainText('회전 µm · Datum');
  await expect(page.getByTestId('profile-margin')).toHaveCount(0); // a file bar: no margin-rate column (A1 = DB bars)
  await expect(page.getByTestId('profile-s').getByTestId('profile-sub')).toHaveAttribute('title', 'Datum 기준(모드 무관)');
  await expect(page.getByTestId('profile-datum-note')).toHaveText('배율·회전 = Datum 기준(모드 무관)');
  const s0 = await sHead();
  await sel.getByRole('button', { name: '보정값' }).click();
  await expect(tx).toContainText('t_x (MD) · 보정값');
  await expect(page.getByTestId('profile-actual-note')).toContainText('보정값 (카메라 기준, 설치 오프셋 포함)');
  await expect(page.getByTestId('abs-trace')).toHaveCount(0);
  expect(await sHead()).toBe(s0);
  await sel.getByRole('button', { name: '둘 다' }).click();
  await expect(tx).not.toContainText('보정값');
  const box = page.getByTestId('abs-trace');
  await expect(box).toBeVisible();
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(page.getByTestId('profile-actual-note')).toHaveText('보정값 = 카메라 기준 값 · 두 선 간격 = 홀짝 엇갈림');
  await expect(tx).toContainText(/실제 -?\d+…-?\d+/);
  await page.reload();
  await expect(page.getByTestId('abs-trace')).toBeChecked(); // this browser keeps it
  expect(await sHead()).toBe(s0);
  await page.getByTestId('abs-trace').uncheck();
  await sel.getByRole('button', { name: 'Datum 상대값' }).click();
  await expect(page.getByTestId('abs-trace')).toHaveCount(0);
});
