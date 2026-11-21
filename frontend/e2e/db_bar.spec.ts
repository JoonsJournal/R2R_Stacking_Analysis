// ④ Bar view of DB bars (seeded test SQL Server; skipped without it): the camera layout is drawn
// (side-middle cameras of 5 / 6-camera units), a camera off for the bar is an X 'FPn OFF', the badge
// names the AB stacking correction; ③ says '롤 구분 = DB(롤 코드·연속성)'. [◀ 이전 bar] [다음 bar ▶] /
// PageUp · PageDown walk the roll keeping the layer and the settings; the layer detail has GRADE · MARGIN and a
// camera table (actual · Datum · d · margin rates); the coordinate modes switch the emphasised columns.
import { type APIRequestContext, expect, test } from '@playwright/test';
import { heatmapFirst } from './util';

heatmapFirst();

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
    // a file dataset seen first must not carry its setting over to the DB dataset (kept per dataset)
    const file = ((await (await request.get('/api/datasets')).json()) as { id: string; name: string }[]).find((d) => d.name === 'e2e')!; // the fixture (E2E)
    await page.goto(`/roll/E2E?dataset=${file.id}`);
    await expect(page.getByTestId('mx-head')).toBeVisible();
    await page.goto(`/bar/u/${encodeURIComponent(off.uid)}?dataset=${ds}&layer=60`);
    await expect(page.getByTestId('cam-badge')).toContainText('카메라 5대 · FP2 OFF · X 적층');
    await expect(page.getByTestId('fp-off')).toContainText('FP2 OFF');
    await expect(page.getByTestId('cam-layout')).toContainText('FP2 OFF (나머지로 계산)');
    // the OFF display [추정 | 0,0 | 측정값]: only the drawing changes, every calculation leaves FP2 out
    await page.getByTestId('display-menu').click(); // the OFF display lives in [3D 표시 ▾] (D2 2.9)
    const og = page.getByRole('group', { name: 'OFF 카메라' });
    await expect(og.getByRole('button')).toHaveText(['OFF 추정', 'OFF 0,0', 'OFF 측정값']);
    await expect(og).toHaveAttribute('title', /계산은 세 모드 모두 OFF 채널을 뺀다/);
    const fpOff = page.getByTestId('layer-detail').getByTestId('fp-off');
    await expect(fpOff).toHaveAttribute('data-mode', 'est');
    const cards = await page.locator('.side-cards').innerText();
    await og.getByRole('button', { name: 'OFF 0,0' }).click();
    await expect(page).toHaveURL(/off=zero/);
    await expect(fpOff).toHaveAttribute('data-mode', 'zero');
    await expect(fpOff).toContainText('FP2 OFF (0,0)');
    await og.getByRole('button', { name: 'OFF 측정값' }).click();
    await expect(fpOff).toHaveAttribute('data-mode', 'raw');
    await expect(fpOff).toContainText(/FP2 OFF 측정값 \(-?\d+, -?\d+\)/);
    await expect(page.getByTestId('cam-table').getByTestId('cam-off')).toHaveText('OFF — 계산 제외');
    expect(await page.locator('.side-cards').innerText()).toBe(cards); // the indices do not follow the mode
    await page.goto(`/bar/u/${encodeURIComponent(off.uid)}?dataset=${ds}&layer=60`); // no ?off=: this browser keeps it
    await expect(page.getByTestId('layer-detail').getByTestId('fp-off')).toHaveAttribute('data-mode', 'raw');
    await page.getByTestId('display-menu').click();
    await page.getByRole('group', { name: 'OFF 카메라' }).getByRole('button', { name: 'OFF 추정' }).click();
    const six = (await (await request.get(`/api/equipments/SEQ6/bars?dataset=${ds}`)).json()).bars.find((b: { status: string }) => b.status === 'valid');
    await page.goto(`/bar/u/${encodeURIComponent(six.uid)}?dataset=${ds}&layer=60`);
    await expect(page.getByTestId('cam-badge')).toContainText('카메라 6대 · Y 적층 보정 1467 µm');
    // every dataset opens with the standard Datum (odd / even layers 1–20 averaged apart)
    await expect(page.getByTestId('cards-ref')).toHaveText('Datum: 처음 20층 홀짝 각각 평균');
    await expect(page.getByTestId('datum-info')).toContainText('Datum 홀 10·짝 10');
    await expect(page.getByTestId('datum-deviation')).toContainText('설계 엇갈림 대비 편차(처음 20층)');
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
    await expect(page.getByTestId('scale-badge')).toContainText('편차 확대 ×150');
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
    // the layer detail: GRADE (source + meaning) and MARGIN in the head, one camera row per point with
    // actual · Datum · d and the margin rates ours | DB — they agree (seed = company formula)
    const det = page.getByTestId('layer-detail');
    await expect(det.getByTestId('grade-badge')).toHaveText(/^GRADE [A-E] · (DB|계산)/);
    await expect(det.getByTestId('margin-badge')).toContainText(/MARGIN \d+(\.\d)? %/);
    const ct = det.getByTestId('cam-table');
    await expect(ct.getByTestId('cam-row')).toHaveCount(6);
    await expect(ct.locator('thead')).toContainText(/(측정값|보정값) \(x, y\)Datum \(x̄, ȳ\)d \(dx, dy\)L DBL 우리W DBW 우리차이/);
    await expect(ct.locator('.warn-txt')).toHaveCount(0);
    const t = page.getByTestId('margin-table');
    await expect(t).toContainText('MARGIN·GRADE 재현 — 우리 계산 | DB 값');
    await expect(t.getByTestId('margin-grade')).toContainText(/GRADE[A-D][A-E]/);
  } finally {
    await request.delete(`/api/datasets/${ds}`);
  }
});

test('④ coordinate modes on DB bars: 5 / 6 camera rows, actual = DB values, the mode moves the emphasis, URL and browser keep it', async ({ page, request }) => {
  test.setTimeout(120_000);
  const ds = await loadDay1(request);
  test.skip(!ds, 'test SQL Server not running');
  try {
    const five = (await (await request.get(`/api/equipments/SEQ5/bars?dataset=${ds}`)).json()).bars.find((b: { bar_id: number; status: string }) => b.bar_id === 1 && b.status === 'valid');
    await page.goto(`/bar/u/${encodeURIComponent(five.uid)}?dataset=${ds}&layer=30`);
    const sel = page.getByTestId('ref-select');
    await expect(sel.getByRole('group', { name: '좌표 표시' }).getByRole('button')).toHaveText(['보정값', 'Datum 상대값', '둘 다']);
    await expect(sel.getByRole('button', { name: 'Datum 상대값' })).toHaveClass(/on/);
    const ct = page.getByTestId('cam-table');
    await expect(ct.getByTestId('cam-row')).toHaveCount(5);
    await expect(ct.locator('td.hl')).toHaveCount(5); // d column
    await expect(ct.getByTestId('cam-d').first()).toHaveClass(/hl/);
    await sel.getByRole('button', { name: '보정값' }).click();
    await expect(page).toHaveURL(/coord=abs/);
    await expect(ct.getByTestId('cam-actual').first()).toHaveClass(/hl/);
    await expect(ct.getByTestId('cam-d').first()).not.toHaveClass(/hl/);
    await expect(page.getByTestId('abs-badge')).toHaveCount(1); // on the badge row (or folded into "+n")
    await expect(page.getByTestId('profile-tx')).toContainText('t_x (MD) · 보정값');
    await expect(page.getByTestId('layer-detail').getByTestId('fp-label').first()).toContainText('보정값 (');
    await sel.getByRole('button', { name: '둘 다' }).click();
    await expect(ct.locator('td.hl')).toHaveCount(15);
    await expect(page.getByTestId('abs-trace')).not.toBeChecked(); // 둘 다: relative first, the overlay off by default
    await page.getByTestId('abs-trace').check();
    await expect(page.getByTestId('profile-actual-note')).toHaveText('보정값 = 카메라 기준 값 · 두 선 간격 = 홀짝 엇갈림');
    await page.getByTestId('abs-trace').uncheck();
    await expect(page.getByTestId('abs-badge')).toHaveText('3D 는 설계 사각형 + 편차 (보정값은 표)'); // PLAN I4: never the offsets
    // this browser keeps the mode for the next bar opened without ?coord=
    const six = (await (await request.get(`/api/equipments/SEQ6/bars?dataset=${ds}`)).json()).bars.find((b: { status: string }) => b.status === 'valid');
    await page.goto(`/bar/u/${encodeURIComponent(six.uid)}?dataset=${ds}&layer=30`);
    await expect(page.getByRole('button', { name: '둘 다' })).toHaveClass(/on/);
    await expect(page.getByTestId('cam-table').getByTestId('cam-row')).toHaveCount(6);
    // actual = the DB value as it is (Y stacking: odd layers low by AB_STACK_Y — stored raw, the engine corrects it by the odd column)
    const api = await (await request.get(`/api/bar?dataset=${ds}&uid=${encodeURIComponent(six.uid)}`)).json();
    const k = api.layers.layer_idx.indexOf(31);
    await page.getByLabel('층 번호 (Enter)').fill('31');
    await page.getByLabel('층 번호 (Enter)').press('Enter');
    const p0 = api.cams.points[0];
    await expect(page.getByTestId('cam-table').getByTestId('cam-actual').first()).toHaveText(`${p0.x[k].toFixed(1)}, ${p0.y[k].toFixed(1)}`);
    // margin boxes: one per camera (half widths L / W, Y stacking: L on y), filled by the grade of min(L, W)
    const boxes = page.getByTestId('layer-detail').getByTestId('margin-box');
    await expect(boxes).toHaveCount(6);
    for (const g of await boxes.evaluateAll((es) => es.map((e) => e.getAttribute('data-grade')))) expect(g).toMatch(/^[A-E]$/);
    const [w, h] = await boxes.first().evaluate((e) => [Number(e.getAttribute('width')), Number(e.getAttribute('height'))]);
    expect(h / w).toBeCloseTo(api.margin.L_um[k] / api.margin.W_um[k], 1); // MODEL-Y: L 120 on y, W 100 on x
    await expect(page.getByTestId('box-label').first()).toHaveText(/^L -?\d+% · W -?\d+%$/);
    await expect(page.getByTestId('box-legend')).toContainText(/상자·화살표 ×\d/);
  } finally {
    await request.delete(`/api/datasets/${ds}`);
  }
});

test('④ 3D colour by GRADE and min 마진율 with their legends; ③ layer heatmap with the same two values', async ({ page, request }) => {
  test.setTimeout(120_000);
  const ds = await loadDay1(request);
  test.skip(!ds, 'test SQL Server not running');
  try {
    const six = (await (await request.get(`/api/equipments/SEQ6/bars?dataset=${ds}`)).json()).bars.find((b: { status: string }) => b.status === 'valid');
    await page.goto(`/bar/u/${encodeURIComponent(six.uid)}?dataset=${ds}&layer=30`);
    const color = page.getByLabel('색', { exact: true });
    await expect(color.locator('option')).toHaveText(['색 = 간격 변화 Δ̄ (31층 이동평균)', '색 = 중심 이동 |t|', '색 = 회전 변위 (31층 이동평균)', '색 = 잔차', '색 = 층 등급(A~E)', '색 = min 마진율(%)', '색 = 추세 구간']);
    await color.selectOption('grade');
    await expect(page).toHaveURL(/color=grade/);
    const lg = page.getByTestId('legend-grade');
    await expect(lg).toContainText('GRADE');
    await expect(lg).toContainText('E · DB: 경사 불량');
    await expect(lg).toContainText('값 없음');
    // with the section view and exaggeration as well
    await page.getByRole('group', { name: '3D 표시' }).getByRole('button', { name: '단면' }).click();
    await expect(lg).toBeVisible();
    await color.selectOption('margin');
    const lm = page.getByTestId('legend-margin');
    await expect(lm).toContainText('min 마진율');
    await expect(lm.getByTestId('legend-band')).toHaveCount(3);
    await expect(lm).toContainText(/C \d+ \/ B \d+ \/ A \d+/);
    // ③ layer heatmap: the same two values, the grade legend
    await page.goto(`/roll/SEQ6?dataset=${ds}&hm_p=grade`);
    await expect(page.getByTestId('lh-legend-grade')).toContainText('E · DB: 경사 불량');
    await page.locator('#lhp').selectOption('margin_min');
    await expect(page.getByTestId('lh-legend-margin')).toBeVisible();
    await expect(page.getByTestId('lh-quality-none')).toHaveCount(0);
  } finally {
    await request.delete(`/api/datasets/${ds}`);
  }
});

test('④ margin-rate column (PLAN A1 · A2): MARGIN = the DB value, the grade drops marked at the layers where the grade changes', async ({ page, request }) => {
  test.setTimeout(120_000);
  const ds = await loadDay1(request);
  test.skip(!ds, 'test SQL Server not running');
  try {
    const six = (await (await request.get(`/api/equipments/SEQ6/bars?dataset=${ds}`)).json()).bars.find((b: { status: string }) => b.status === 'valid');
    const api = await (await request.get(`/api/bar?dataset=${ds}&uid=${encodeURIComponent(six.uid)}`)).json();
    await page.goto(`/bar/u/${encodeURIComponent(six.uid)}?dataset=${ds}`);
    const col = page.getByTestId('profile-margin');
    await expect(col).toContainText('마진율 %');
    // the expected drops: the layer grade (DB first, else ours) changes from the layer below
    const g = api.layers.layer_idx.map((_: number, i: number) => {
      const db = Number(api.layers.grade?.[i]);
      return db >= 1 && db <= 5 ? 'ABCDE'[db - 1] : api.margin.grade_calc[i] != null ? 'ABCDE'[api.margin.grade_calc[i] - 1] : null;
    });
    const want = g.flatMap((x: string | null, i: number) => (i > 0 && x && g[i - 1] && x !== g[i - 1] ? [`${api.layers.layer_idx[i]}→${x}`] : [])).join(',');
    await expect(col).toHaveAttribute('data-marks', want);
    // the fifth column (a file bar has no margin: four, checked in coords.spec)
    expect(await page.getByTestId('layer-profiles').locator('.lp-col').count()).toBe(5);
  } finally {
    await request.delete(`/api/datasets/${ds}`);
  }
});
