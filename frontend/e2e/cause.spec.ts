// ④ 원인 패널 (PLAN A6 · A9 · A10 · E2) on DB bars of the seeded test SQL Server (skipped without it): the
// [MARGIN·GRADE] card opens the panel — one-line conclusion, the factor waterfall (a factor focuses its profile
// column), the decisive camera on the chip layout (focuses its 3D pillar line), the grade-drop layers (go to the
// layer); a bar without a grade change shows the layer that used the most margin; a bar without layers 1…20
// and an E (DB slope fail) layer say why there is no split (given responses). The numbers: test_cause.py and
// test_consistency.py (f).
import { type APIRequestContext, expect, type Page, test } from '@playwright/test';

async function loadDay1(request: APIRequestContext): Promise<string | null> {
  const sites = (await (await request.get('/api/sites')).json()) as { sites: unknown[] };
  if (!sites.sites.length) return null;
  const r = await request.post('/api/sites/test/load', { data: {
    from: '2026-11-02T00:00:00', to: '2026-11-02T23:59:59', equips: ['SEQ5', 'SEQ6'], models: [], boundary: 'roll_complete',
    new_dataset: true, new_dataset_name: `e2e-cause-${Date.now()}` } });
  const job = (await r.json()).job_id as string;
  for (let i = 0; i < 300; i++) {
    const s = await (await request.get(`/api/load/${job}`)).json();
    if (s.status === 'done') return s.summary.dataset_id as string;
    if (s.status === 'failed') throw new Error(s.error);
    await new Promise((res) => setTimeout(res, 200));
  }
  throw new Error('load timeout');
}

type Cause = { status: string; kind?: string; drops: { layer: number }[]; factors?: { key: string; name: string; pct_p: number | null; column: string }[];
  groups?: { key: string; name: string }[]; main_group?: string;
  decisive?: { point: string } };

async function bars(request: APIRequestContext, ds: string) {
  const out: { uid: string; cause: Cause }[] = [];
  for (const eq of ['SEQ5', 'SEQ6']) {
    for (const b of (await (await request.get(`/api/equipments/${eq}/bars?dataset=${ds}`)).json()).bars as { uid: string; status: string; usable: boolean }[]) {
      if (b.status !== 'valid' || !b.usable) continue;
      out.push({ uid: b.uid, cause: await (await request.get(`/api/bars/u/${encodeURIComponent(b.uid)}/margin-cause?dataset=${ds}`)).json() });
    }
  }
  return out;
}

const open = async (page: Page, ds: string, uid: string) => {
  await page.goto(`/bar/u/${encodeURIComponent(uid)}?dataset=${ds}`);
  await page.getByTestId('card-margin').click();
  await expect(page.getByTestId('cause-panel')).toBeVisible();
};

test('the card opens the panel; factors focus columns, the camera its line, a drop goes to its layer', async ({ page, request }) => {
  test.setTimeout(90_000);
  const ds = await loadDay1(request);
  test.skip(!ds, 'test SQL Server not running');
  try {
    const all = await bars(request, ds!);
    const drop = all.find((b) => b.cause.status === 'ok' && b.cause.drops.length > 0);
    expect(drop, 'a bar whose grade dropped').toBeTruthy();
    await open(page, ds!, drop!.uid);
    await expect(page.getByTestId('card-margin')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('cause-conclusion')).toContainText(/^\d+층 [A-E]→[A-E]: /);
    // A11: the conclusion names the group first; the waterfall shows the groups, a group opens into its factors
    const main = drop!.cause.groups!.find((g) => g.key === drop!.cause.main_group)!;
    await expect(page.getByTestId('cause-conclusion')).toContainText(`: ${main.name} `);
    await expect(page.getByTestId('cause-factor')).toHaveCount(0);
    const grp = page.locator(`[data-testid="cause-group"][data-key="${main.key}"]`);
    await grp.dispatchEvent('click');
    await expect(grp).toHaveAttribute('data-open', '1');
    const f = page.getByTestId('cause-factor').first();
    const col = (await f.getAttribute('data-col'))!;
    await f.dispatchEvent('click'); // an SVG group (the limit lines' labels overlap its bars)
    const target = col === 't' ? 'profile-tx' : `profile-${col}`;
    await expect(page.getByTestId(target)).toHaveAttribute('data-focused', '1');
    const cam = page.locator('[data-testid="cause-cam"][data-decisive="1"]');
    await expect(cam).toHaveCount(1);
    await expect(cam).toContainText(drop!.cause.decisive!.point);
    await cam.click();
    await expect(page.getByTestId('bar-3d')).toHaveAttribute('data-focus-cam', (await cam.getAttribute('data-pos'))!);
    const first = page.getByTestId('cause-drop').first();
    const layer = Number((await first.textContent())!.match(/^(\d+)층/)![1]);
    await first.click();
    await expect(page).toHaveURL(new RegExp(`layer=${layer}(&|$)`));
    await expect(page.getByTestId('cause-conclusion')).toContainText(`${layer}층 `);
    // A9: the shape cards say how much margin their factor used
    const tilt = (drop!.cause.factors ?? []).filter((f) => f.key === 'f_tilt').reduce((x, f) => x + (f.pct_p ?? 0), 0);
    if (Math.abs(tilt) >= 0.05) await expect(page.getByTestId('card-tilt')).toContainText(`마진 ${Math.abs(tilt).toFixed(1)} %p ${tilt > 0 ? '사용' : '되돌림'}`);
    else await expect(page.getByTestId('card-tilt')).not.toContainText('%p');
    // A8 what-if: check the main group → the margin column draws the dashed line, the panel the new final grade
    await page.locator(`[data-testid="whatif-group"][data-key="${drop!.cause.main_group}"]`).check();
    await expect(page.getByTestId('whatif-result')).toContainText(/빼면: 최종 등급 [A-E–] \(원래 [A-E–]\)/);
    await expect(page.getByTestId('profile-margin')).toHaveAttribute('data-whatif', '1');
    // F2 · F4 · F5: the Datum diagnosis, the fixed note, three references side by side, the point cloud
    await expect(page.getByTestId('diag-note')).toHaveText('진단용, 판정은 표준 Datum');
    await expect(page.getByTestId('rebase').locator('th')).toHaveText(['기준', '표준 Datum', '21~40층', '추세 절편']);
    await expect(page.getByTestId('datum-cloud').getByTestId('cloud-pt')).not.toHaveCount(0);
    // A7: the decisive camera's limit boxes and group arrows in the layer detail
    await expect(page.getByTestId('cause-arrows')).toBeVisible();
    await expect(page.getByTestId('limit-box')).toHaveCount(3);
    await page.locator(`[data-testid="whatif-group"][data-key="${drop!.cause.main_group}"]`).uncheck();
    await expect(page.getByTestId('profile-margin')).not.toHaveAttribute('data-whatif', '1');
    // no grade change: the layer that used the most margin, the next grade's limit
    // (the seeded day drops on every bar: the answer is the server's for this bar with kind = min_margin; the server
    // side of that case is test_cause.py::test_no_change_uses_the_layer_with_the_least_margin_and_the_next_limit)
    const flat = all.find((b) => b.cause.status === 'ok' && b.cause.kind === 'min_margin');
    if (!flat) {
      await page.route('**/margin-cause**', async (r) => {
        const body = await (await r.fetch()).json();
        await r.fulfill({ json: { ...body, kind: 'min_margin', drops: [], margin: 96.4 } });
      });
    }
    await open(page, ds!, (flat ?? drop)!.uid);
    await expect(page.getByTestId('cause-nochange')).toHaveText(/^등급 변화 없음 — 마진을 가장 많이 쓴 층 \d+\(MARGIN [\d.]+ %\)$/);
    await expect(page.getByTestId('cause-waterfall')).toBeVisible();
    await expect(page.getByTestId('cause-drops')).toHaveCount(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    // a bar without layers 1…20 / an E layer (given answers — the server side is pytest)
    const any = all[0].uid;
    await page.route('**/margin-cause**', (r) => r.fulfill({ json: { status: 'no_margin', drops: [], elapsed_ms: 1 } }));
    await open(page, ds!, any);
    await expect(page.getByTestId('cause-none')).toContainText('1~20층이 데이터셋에 없어 원인 분해 불가 — 앞 시간대를 추가 로드하면 표시됨');
    await expect(page.getByTestId('cause-db')).toContainText(/^DB: MARGIN/);
    await page.unroute('**/margin-cause**');
    await page.route('**/margin-cause**', async (r) => {
      const body = await (await r.fetch()).json();
      await r.fulfill({ json: { ...body, status: 'ok', e_grade: true, conclusion: 'DB 판정(경사 불량, E) — 분해 대상 아님' } });
    });
    await open(page, ds!, drop!.uid);
    await expect(page.getByTestId('cause-e')).toHaveText('DB 판정(경사 불량) — 분해 대상 아님');
    await expect(page.getByTestId('cause-waterfall')).toHaveCount(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  } finally {
    if (ds) await request.delete(`/api/datasets/${ds}`);
  }
});

test('E1: the profiles fold, the 3D takes the width, remembered in this browser', async ({ page }) => {
  await page.goto('/bar/u/E2E|P1|20261023T080000|Bar1|S1?layer=60');
  const w0 = (await page.getByTestId('bar-3d').boundingBox())!.width;
  await page.getByTestId('prof-fold').click();
  await expect(page.getByTestId('bar-main')).toHaveAttribute('data-fold', '1');
  await expect(page.getByTestId('profile-tx')).toHaveCount(0);
  await expect.poll(async () => (await page.getByTestId('bar-3d').boundingBox())!.width).toBeGreaterThan(w0 + 200);
  await page.reload();
  await expect(page.getByTestId('bar-main')).toHaveAttribute('data-fold', '1');
  await page.getByTestId('prof-fold').click();
  await expect(page.getByTestId('profile-tx')).toBeVisible();
});

test('a file bar has no [MARGIN·GRADE] card (no company margin)', async ({ page }) => {
  await page.goto('/bar/u/E2E|P1|20261023T080000|Bar1|S1?layer=60');
  await expect(page.getByTestId('card-tilt')).toBeVisible();
  await expect(page.getByTestId('card-margin')).toHaveCount(0);
});
