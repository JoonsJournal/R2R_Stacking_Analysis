// docs/FLOW_TRACE.md 빈 칸 3·4: ④ Datum 진단의 작은 추세선 (`datum-flow`, the roll's Datum distance per bar with this
// bar marked) and the equipment-character fragment of the conclusion (R8 "설비 공통: …", a link to ②). The file
// fixture has too few bars for either: the context and the conclusion are given here (their numbers: backend
// test_context · test_conclude). The Datum flow sits in the cause panel's Datum diagnosis: a DB bar of the seeded
// test SQL Server (skipped without it).
import { type APIRequestContext, expect, test } from '@playwright/test';
import { watch } from './util';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';
const CTX = {
  baseline: {}, stop: null, recurring: [], change: null, flags: [],
  datum: { index: 2, magnitude: 1.8, rank: 1, n: 5, translation_md: [0.2, 0.4, 1.5, null, 0.3], translation_cd: [0.1, 0.2, 1.0, 0.4, 0.2] },
  equipment: [{ index: 'tilt', name: '경사 (Tilt)', ratio: 1.8 }],
};
const CONCL = {
  text: '', fragments: [
    { rule: 'R1', text: '60층 A→B', link: { layer: 60 }, tone: null },
    { rule: 'R8', text: '설비 공통: 경사 1.8배', link: { view: 'equip', metric: 'tilt' }, tone: null },
  ],
};

async function dbBar(request: APIRequestContext): Promise<{ ds: string; uid: string } | null> {
  const sites = (await (await request.get('/api/sites')).json()) as { sites: unknown[] };
  if (!sites.sites.length) return null;
  const r = await request.post('/api/sites/test/load', { data: {
    from: '2026-11-02T00:00:00', to: '2026-11-02T23:59:59', equips: ['SEQ5'], models: [], boundary: 'roll_complete',
    new_dataset: true, new_dataset_name: `e2e-flow-${Date.now()}` } });
  const job = (await r.json()).job_id as string;
  for (let i = 0; i < 300; i++) {
    const s = await (await request.get(`/api/load/${job}`)).json();
    if (s.status === 'done') {
      const ds = s.summary.dataset_id as string;
      for (const b of (await (await request.get(`/api/equipments/SEQ5/bars?dataset=${ds}`)).json()).bars as { uid: string; status: string; usable: boolean }[]) {
        if (b.status !== 'valid' || !b.usable) continue;
        const c = await (await request.get(`/api/bars/u/${encodeURIComponent(b.uid)}/margin-cause?dataset=${ds}`)).json();
        if (c.status === 'ok') return { ds, uid: b.uid };
      }
      return null;
    }
    if (s.status === 'failed') throw new Error(s.error);
    await new Promise((res) => setTimeout(res, 200));
  }
  throw new Error('load timeout');
}

test('④ the Datum flow line: the roll\'s bars in order, this bar marked, its rank', async ({ page, request }) => {
  test.setTimeout(90_000);
  const got = await dbBar(request);
  test.skip(!got, 'test SQL Server not running');
  const problems = watch(page);
  try {
    await page.route(/\/api\/.*\/context\?/, (r) => r.fulfill({ json: { uid: 'x', ...CTX } }));
    await page.goto(`/bar/u/${encodeURIComponent(got!.uid)}?dataset=${got!.ds}`);
    await page.getByTestId('card-margin').click();
    const flow = page.getByTestId('datum-flow');
    await expect(flow).toBeVisible();
    await expect(flow).toContainText('1/5번째로 큼');
    // four bars with both components (one gap), this bar (index 2) the blue dot
    const pts = (await flow.locator('polyline').getAttribute('points'))!.trim().split(/\s+/);
    expect(pts).toHaveLength(4);
    await expect(flow.locator('circle')).toHaveCount(1);
    expect(problems).toEqual([]);
  } finally {
    await request.delete(`/api/datasets/${got!.ds}`);
  }
});

test('④ the conclusion\'s equipment-character fragment: shown on the strip, a link to ②', async ({ page }) => {
  const problems = watch(page);
  await page.route(/\/api\/.*\/context\?/, (r) => r.fulfill({ json: { uid: 'x', ...CTX } }));
  await page.route(/\/api\/.*\/conclusion\?/, (r) => r.fulfill({ json: CONCL }));
  await page.goto(`${BAR}?layer=20`);
  const frag = page.locator('[data-testid="concl-strip-frag"][data-rule="R8"]');
  await expect(frag).toHaveText('설비 공통: 경사 1.8배');
  await expect(frag).toBeEnabled();
  await frag.click();
  await expect(page).toHaveURL(/\/equipment(\?|$)/);
  expect(problems).toEqual([]);
});
