// Full-screen check (C): every screen and the roll-view combinations end without a console error, a
// failed API request (4xx/5xx) or a loading text left behind; a deleted / reloaded dataset updates the
// screens at once; switching bars keeps scale · reference · MA · view and the layer number.
import { type APIRequestContext, expect, test } from '@playwright/test';
import { settled, watch, heatmapFirst } from './util';

heatmapFirst();

const COMBOS = [
  '',
  'metric=Shape',
  'metric=Bow&col=cum&sort=mean',
  'metric=Scale&col=norm&range=fixed',
  'from=2026-10-23T00:00&to=2026-10-23T23:59&rolls=R1',
  'rolls=R1,R2&hm_v=diff',
  'rolls=R1,R2,R3&hm_v=single&hm_m=even',
  'tab=pooled&metric=Twist',
  'metric=Tilt_MD&col=cum&dim=0&rolls=R2&hm_p=s',
  'metric=BSI&sort=mean&range=all&rolls=R3&hm_r=fixed&n=30', // an old ?n= is ignored
];

for (const [i, q] of COMBOS.entries()) {
  test(`roll view combination ${i + 1}: ${q || 'defaults'}`, async ({ page }) => {
    const problems = watch(page);
    await page.goto(`/roll/E2E${q ? `?${q}` : ''}`);
    await settled(page);
    await expect(page.getByTestId('roll-summary-title')).toBeVisible();
    await expect(page.getByTestId('roll-badge')).toHaveText('롤 구분 = bar 1 기준');
    if (q.includes('rolls=R1,R2&hm_v=diff')) await expect(page.getByRole('group', { name: '보기 방식' }).getByRole('button', { name: '차이' })).toHaveClass(/on/);
    expect(problems).toEqual([]);
  });
}

test('① → ③ → ④ in order: no error, no endless loading; terms say 제품 모델', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/data');
  await settled(page);
  await expect(page.getByTestId('server-info')).toContainText('데이터 폴더');
  await page.getByRole('link', { name: /롤 보기/ }).click();
  await settled(page);
  await expect(page.locator('label[for=product]')).toHaveText('제품 모델');
  await page.getByRole('link', { name: /Bar 보기/ }).click();
  await settled(page);
  await expect(page.getByTestId('bar-page')).toBeVisible();
  expect(await page.locator('body').innerText()).not.toContain('품번');
  expect(problems).toEqual([]);
});

test('switching bars keeps XY / Z scale, MA, view and the layer number; the Datum stays 20', async ({ page }) => {
  await page.goto('/bar/u/E2E|P1|20261023T080000|Bar1|S1?layer=60&xy=120&z=2&view=front&n=40&ma=21');
  await expect(page.getByTestId('cards-ref')).toHaveText('Datum: 처음 20층 홀짝 각각 평균');
  await page.locator('#bar').selectOption('E2E|P1|20261023T081200|Bar2|S1');
  await expect(page.locator('.bar-head .panel-title')).toHaveText('Bar2');
  await expect(page).toHaveURL(/layer=60/);
  for (const k of ['xy=120', 'z=2', 'view=front', 'ma=21']) await expect(page).toHaveURL(new RegExp(k));
  await expect(page).not.toHaveURL(/[?&]n=/);
  await expect(page.getByTestId('cards-ref')).toHaveText('Datum: 처음 20층 홀짝 각각 평균');
  await expect(page.getByTestId('layer-profiles').getByText('21층 이동평균')).toBeVisible();
  await expect(page.getByRole('group', { name: '시점' }).getByRole('button', { name: '정면' })).toHaveClass(/on/);
});

// a throwaway dataset (uploaded here) for the delete flow — never the fixture datasets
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

async function uploadTmp(request: APIRequestContext): Promise<string> {
  const r = await request.post('/api/load', {
    multipart: {
      files: { name: 'StackerLayerData_E2T_P9_2026-10-26 09_00_00_Bar1_FPValue.csv', mimeType: 'text/csv', buffer: Buffer.from(csv()) },
      new_dataset: 'true', new_dataset_name: `e2e-tmp-${Date.now()}`,
    },
  });
  const job = (await r.json()).job_id as string;
  for (let i = 0; i < 100; i++) {
    const s = await (await request.get(`/api/load/${job}`)).json();
    if (s.status === 'done') return s.summary.dataset_id as string;
    if (s.status === 'failed') throw new Error(s.error);
    await new Promise((res) => setTimeout(res, 200));
  }
  throw new Error('load timeout');
}

test('deleting the dataset on screen: shared-data warning, then every screen moves to another dataset', async ({ page, request }) => {
  const problems = watch(page);
  const tmp = await uploadTmp(request);
  await page.goto(`/roll/E2T?dataset=${tmp}`);
  await settled(page);
  await expect(page.locator('#eq')).toHaveValue('E2T');
  await page.getByRole('link', { name: /데이터 로드/ }).click();
  const row = page.locator('tr', { hasText: 'e2e-tmp-' });
  await row.getByRole('button', { name: '삭제' }).click();
  await expect(page.getByRole('dialog')).toContainText('다른 사용자에게도 적용됩니다');
  await page.getByRole('dialog').getByRole('button', { name: '삭제' }).click();
  await expect(page.locator('tr', { hasText: 'e2e-tmp-' })).toHaveCount(0);
  await expect(page).not.toHaveURL(new RegExp(tmp));
  await page.getByRole('link', { name: /롤 보기/ }).click();
  await settled(page);
  await expect(page.locator('#eq')).toHaveValue('E2E');
  // (review S4-19 §3 — the second flake: the old frame's screen may still ask once with the deleted dataset while it
  // moves to another one; the server's 404 for that dataset — and the browser's console line for that 404 — is the
  // right answer, not a problem. Anything else still is. U-86: the old screen is not changed.)
  const gone = problems.filter((x) => x.startsWith('404 ') && x.includes(`dataset=${tmp}`));
  let lines = gone.length;
  const rest = problems.filter((x) => x.startsWith('404 ') && x.includes(`dataset=${tmp}`) ? false
    : x === 'console error: Failed to load resource: the server responded with a status of 404 (Not Found)' && lines > 0 ? (lines--, false) : true);
  expect(rest).toEqual([]);
});
