// ④ 3D view tools (D2 2.9): ⟲ ⟳ / Q E turn 90° about the layer axis (az in the URL, kept across bars, a free angle
// snaps first); camera lines per camera laid out like the equipment ([앞쪽만 | 모두 | 없음], chips, OFF ✕), the hidden part
// dashed; the bars: what to look at on one line at 1440 px, how to look at it in a thin head row; the overlays stay
// clear of the fitted bar. Fixture: scripts/e2e_fixture.py (E2E, 4 corners) + the DB seed (SEQ4 / 5 / 6) when it runs.
import { type APIRequestContext, expect, type Page, test } from '@playwright/test';

const BAR = '/bar/u/E2E|P1|20261023T080000|Bar1|S1';
const v3 = (page: Page) => page.getByTestId('bar-3d');

async function loadSeed(request: APIRequestContext): Promise<string | null> {
  const sites = (await (await request.get('/api/sites')).json()) as { sites: unknown[] };
  if (!sites.sites.length) return null;
  const r = await request.post('/api/sites/test/load', { data: {
    from: '2026-11-02T00:00:00', to: '2026-11-02T23:59:59', equips: ['SEQ4', 'SEQ5', 'SEQ6'], models: [], boundary: 'roll_complete',
    new_dataset: true, new_dataset_name: `e2e-view-tools-${Date.now()}` } });
  const job = (await r.json()).job_id as string;
  for (let i = 0; i < 300; i++) {
    const s = await (await request.get(`/api/load/${job}`)).json();
    if (s.status === 'done') return s.summary.dataset_id as string;
    if (s.status === 'failed') throw new Error(s.error);
    await new Promise((res) => setTimeout(res, 200));
  }
  throw new Error('load timeout');
}

test.use({ viewport: { width: 1440, height: 900 } });

test('⟲ ⟳ and Q / E: 90° steps about the layer axis, the face chip, az kept across bars, 측면 = 90°, a free angle snaps', async ({ page }) => {
  await page.goto(`${BAR}?view=front&layer=60`);
  await expect(v3(page)).toHaveAttribute('data-az', '0');
  const face = page.getByTestId('face-chip');
  await expect(face).toContainText('앞면 (0°)');
  for (const [az, name] of [['90', '오른쪽면'], ['180', '뒷면'], ['270', '왼쪽면'], ['0', '앞면']]) {
    await page.getByTestId('rot-cw').click();
    await expect(v3(page)).toHaveAttribute('data-az', az);
    await expect(face).toContainText(`${name} (${az}°)`);
  }
  await expect(page.getByTestId('rot-cw')).toHaveAttribute('title', '시계 방향 90° 회전 (E)');
  await page.locator('body').click({ position: { x: 3, y: 3 } });
  await page.keyboard.press('q');
  await expect(v3(page)).toHaveAttribute('data-az', '270');
  await page.keyboard.press('e');
  await page.keyboard.press('e');
  await expect(v3(page)).toHaveAttribute('data-az', '90');
  await expect(page).toHaveURL(/az=90/);
  await page.keyboard.press('PageDown'); // the next bar keeps the azimuth
  await expect(page.locator('.bar-head .panel-title')).toHaveText('Bar2');
  await expect(v3(page)).toHaveAttribute('data-az', '90');
  await page.getByRole('group', { name: '시점' }).getByRole('button', { name: '정면' }).click();
  await expect(v3(page)).toHaveAttribute('data-az', '0');
  await page.getByRole('group', { name: '시점' }).getByRole('button', { name: '측면' }).click();
  await expect(v3(page)).toHaveAttribute('data-az', '90'); // 측면 = the 90° step at the front elevation
  // drag the camera freely: 자유 회전; ⟳ snaps to the nearest step first, then turns
  const c = (await page.getByTestId('bar-canvas').boundingBox())!;
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width / 2 + 60, c.y + c.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(v3(page)).toHaveAttribute('data-free', '1');
  await expect(face).toContainText('자유 회전');
  await page.getByTestId('rot-cw').click();
  await expect(v3(page)).toHaveAttribute('data-free', '0');
  expect(['0', '90', '180', '270']).toContain(await v3(page).getAttribute('data-az'));
});

test('camera lines: collapsed button, 앞쪽만 follows the view, 모두 / 없음, chips switch cameras, hidden part dashed', async ({ page }) => {
  await page.goto(`${BAR}?view=front&layer=60`);
  const panel = page.getByTestId('cam-panel');
  await expect(panel).toHaveAttribute('data-open', '0'); // collapsed by default
  await expect(page.getByTestId('cam-toggle')).toContainText('카메라 선: 앞쪽만 · 4/4');
  await expect(v3(page)).toHaveAttribute('data-cam-lines', 'BR,BL'); // front view: the −CD side (camera on +z)
  await page.getByTestId('rot-cw').click();
  await expect(v3(page)).toHaveAttribute('data-cam-lines', 'TR,BR'); // right face: the +MD side
  await page.getByTestId('cam-toggle').click();
  await expect(panel).toHaveAttribute('data-open', '1');
  const chips = page.getByTestId('cam-chip');
  await expect(chips).toHaveCount(4);
  await expect(page.getByTestId('cam-grid').locator('.cam-row')).toHaveCount(2); // 2 × 2 like the cameras
  await panel.getByRole('button', { name: '모두' }).click();
  await expect(v3(page)).toHaveAttribute('data-cam-lines', 'TL,TR,BR,BL');
  await page.locator('[data-testid=cam-chip][data-pos=TL]').click();
  await expect(page.locator('[data-testid=cam-chip][data-pos=TL]')).toHaveAttribute('data-on', '0');
  await expect(v3(page)).toHaveAttribute('data-cam-lines', 'TR,BR,BL');
  await expect(page).toHaveURL(/fpoff=TL/);
  await expect(page.getByTestId('cam-toggle')).toContainText('카메라 선: 모두 · 3/4');
  await panel.getByRole('button', { name: '없음' }).click();
  await expect(v3(page)).toHaveAttribute('data-cam-lines', '');
  await expect(page.locator('[data-testid=cam-chip][data-pos=TL]')).toHaveAttribute('data-on', '0'); // kept
  // the hidden part dashed: on by default, in [3D 표시 ▾]
  await expect(v3(page)).toHaveAttribute('data-hidden-dash', '1');
  await page.getByTestId('display-menu').click();
  await page.getByTestId('hidden-dash').uncheck();
  await expect(v3(page)).toHaveAttribute('data-hidden-dash', '0');
  await expect(page).toHaveURL(/hidden=0/);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('display-popover')).toHaveCount(0);
  await page.reload(); // fix 23: a bar (re)opens with the camera menu closed; the camera choices stay
  await expect(panel).toHaveAttribute('data-open', '0');
});

test('DB 4 / 5 / 6 cameras: chips like the equipment, the OFF camera marked ✕, front cameras per face', async ({ page, request }) => {
  test.setTimeout(120_000);
  const ds = await loadSeed(request);
  test.skip(!ds, 'test SQL Server not running');
  try {
    for (const [eq, n, rows] of [['SEQ4', 4, 2], ['SEQ5', 5, 3], ['SEQ6', 6, 3]] as const) {
      const bars = (await (await request.get(`/api/equipments/${eq}/bars?dataset=${ds}`)).json()).bars as { uid: string; bar_id: number; status: string }[];
      const b = eq === 'SEQ5' ? bars.find((x) => x.bar_id === 2 && x.status === 'valid')! : bars.find((x) => x.status === 'valid')!;
      await page.goto(`/bar/u/${encodeURIComponent(b.uid)}?dataset=${ds}&layer=30&view=front&az=0`);
      if ((await page.getByTestId('cam-panel').getAttribute('data-open')) !== '1') await page.getByTestId('cam-toggle').click();
      await expect(page.getByTestId('cam-chip')).toHaveCount(n);
      await expect(page.getByTestId('cam-grid').locator('.cam-row')).toHaveCount(rows);
      if (eq === 'SEQ5') await expect(page.locator('[data-testid=cam-chip][data-pos=ML]')).toHaveText('FP2 ✕'); // FP2 OFF for this bar
      if (eq === 'SEQ6') {
        await expect(page.getByTestId('cam-grid').locator('.cam-row').nth(1).getByTestId('cam-chip')).toHaveCount(2); // ML · MR
        await expect(v3(page)).toHaveAttribute('data-cam-lines', /^(?=.*ML)(?=.*MR)(?=.*BL)(?=.*BR)/); // front: bottom row + middles
        await page.getByTestId('rot-cw').click();
        await expect(v3(page)).toHaveAttribute('data-az', '90');
        await expect(page.getByTestId('face-chip')).toContainText('보이는 쪽:');
      }
    }
  } finally {
    await request.delete(`/api/datasets/${ds}`);
  }
});

for (const [w, h, maxRows] of [[1440, 900, 1], [1280, 800, 2]] as const) {
  test(`${w}×${h}: the bars, and the overlays clear of the fitted bar`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const view of ['front', 'iso']) {
      await page.goto(`${BAR}?view=${view}&az=0&layer=60`);
      await expect(v3(page)).toHaveAttribute('data-box-left', /\d/);
      await page.waitForTimeout(500);
      const rows = async (sel: string) => page.locator(sel).evaluateAll((es) => {
        const ys = es.map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.top + r.height / 2).sort((a, b) => a - b);
        return ys.reduce((n, y, i) => (i && y - ys[i - 1] > 12 ? n + 1 : n), ys.length ? 1 : 0);
      });
      expect(await rows('[data-testid=bar-tools] > *'), 'analysis bar rows').toBeLessThanOrEqual(maxRows);
      expect(await rows('[data-testid=view-head] > *, [data-testid=view-head] > span > *'), '3D head rows').toBe(1);
      // the bar's projected box vs the overlays (badge row, camera-line button, legend, the orientation mark corner)
      const canvas = (await v3(page).boundingBox())!;
      const n = async (k: string) => Number(await v3(page).getAttribute(k));
      const bar = { l: canvas.x + await n('data-box-left'), r: canvas.x + await n('data-box-right'), t: canvas.y + await n('data-box-top'), b: canvas.y + await n('data-box-bottom') };
      const boxes = [
        ['badges', (await page.getByTestId('badge-row').boundingBox())!],
        ['camera lines', (await page.getByTestId('cam-toggle').boundingBox())!],
        ['legend', (await page.getByTestId('legend').locator('.badge').first().boundingBox())!],
        ['orientation mark', { x: canvas.x + canvas.width - 72, y: canvas.y + canvas.height - 72, width: 72, height: 72 }],
      ] as const;
      const gizmo = (await v3(page).getAttribute('data-gizmo')) === '1'; // left out on narrow canvases (1280)
      for (const [name, o] of boxes) {
        if (name === 'orientation mark' && !gizmo) continue;
        const overlap = o.x < bar.r && o.x + o.width > bar.l && o.y < bar.b && o.y + o.height > bar.t;
        expect(overlap, `${view}: ${name} over the bar`).toBe(false);
      }
    }
    // the popover opens and closes; nothing else moves
    await page.getByTestId('display-menu').click();
    await expect(page.getByTestId('display-popover')).toBeVisible();
    await page.getByTestId('display-menu').click();
    await expect(page.getByTestId('display-popover')).toHaveCount(0);
  });
}

test('old links still open (view · off · mode · coord · xy)', async ({ page }) => {
  await page.goto(`${BAR}?view=side&off=raw&mode=odd&coord=abs&xy=120&layer=59`);
  await expect(v3(page)).toHaveAttribute('data-az', '90'); // 측면 without az = the 90° step
  await expect(page.getByTestId('ab-parity')).toHaveText('홀수층만');
  await expect(page.getByRole('group', { name: '좌표 표시' }).getByRole('button', { name: '실제 좌표' })).toHaveClass(/on/);
  await expect(page.getByTestId('scale-badge')).toContainText('편차 확대 ×120'); // old links keep their number
  await expect(page).toHaveURL(/off=raw/);
  await expect(page).toHaveURL(/parity=odd/);
});
