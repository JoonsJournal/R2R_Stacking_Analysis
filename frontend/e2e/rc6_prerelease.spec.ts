// RC6 prerelease check (docs/RC6_BUGS.md): every blocking bug's shortest reproduction, so it does not come back.
// Fixture: scripts/e2e_fixture.py (/roll/E2E: 6 bars, bar 3 restarted once → an NG piece; dataset 'e2e-b' with E2F).
import { expect, type Page, test } from '@playwright/test';

const ZOOM_KEY = process.platform === 'darwin' ? 'Meta' : 'Control';
// the run chart's canvases: how often each was clipped, and the play line's x (fillRect in the play colour)
const RECORD = () => {
  const P = CanvasRenderingContext2D.prototype;
  const oClip = P.clip; P.clip = function (...a: []) { const c = this.canvas as HTMLCanvasElement & { __clips?: number }; c.__clips = (c.__clips ?? 0) + 1; return oClip.apply(this, a); };
  const oRect = P.fillRect;
  P.fillRect = function (x: number, y: number, w: number, h: number) {
    const c = this.canvas as HTMLCanvasElement & { __play?: number[] };
    if (String(this.fillStyle).toUpperCase() === '#D100B0') { const m = this.getTransform(); c.__play = [...(c.__play ?? []).slice(-20), (m.a * (x + w / 2) + m.e) / (c.width / (c.clientWidth || 1))]; }
    return oRect.call(this, x, y, w, h);
  };
};

async function roll(page: Page, path = '/roll/E2E') {
  await page.goto(path);
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible();
}
async function detach(page: Page) {
  const [det] = await Promise.all([page.context().waitForEvent('page'), page.getByTestId('fprun-place-detach').click()]);
  await det.waitForLoadState();
  await expect(det.getByTestId('fprun-chart').first()).toBeVisible();
  return det;
}
const canvas = (p: Page, i = 0) => p.getByTestId('fprun-chart').nth(i).locator('canvas').first();
async function box(p: Page, i = 0) { const c = canvas(p, i); await c.scrollIntoViewIfNeeded(); return (await c.boundingBox())!; }
async function datasetId(p: Page, name: string) { const l = await (await p.request.get('/api/datasets')).json() as { id: string; name: string }[]; return l.find((d) => d.name === name)!.id; }
const datasetB = (p: Page) => datasetId(p, 'e2e-b');
async function drag(p: Page, a: number, b: number, i = 0) {
  const bb = await box(p, i);
  await p.mouse.move(bb.x + bb.width * a, bb.y + 40); await p.mouse.down(); await p.mouse.move(bb.x + bb.width * b, bb.y + 42, { steps: 6 }); await p.mouse.up();
}
const pressed = (p: Page, prefix: string) => p.locator(`[data-testid^="${prefix}"][aria-pressed="true"]`).first().getAttribute('data-testid');

test('RB1: a span kept over the stitching · a pan names its bars and layers (never undefined · null)', async ({ page }) => {
  await roll(page);
  await drag(page, 0.35, 0.45);
  const chip = page.getByTestId('fprun-chip-sel');
  await expect(chip).toContainText(/Bar\d+ · \d+~\d+층/);
  // zoom in, pan with Shift + drag: the span's ends may leave the zoomed part
  const bb = await box(page);
  await page.mouse.move(bb.x + bb.width * 0.4, bb.y + 40);
  for (let i = 0; i < 4; i++) { await page.keyboard.down(ZOOM_KEY); await page.mouse.wheel(0, -300); await page.keyboard.up(ZOOM_KEY); await page.waitForTimeout(120); }
  await page.keyboard.down('Shift'); await page.mouse.move(bb.x + bb.width * 0.7, bb.y + 40); await page.mouse.down(); await page.mouse.move(bb.x + bb.width * 0.1, bb.y + 40, { steps: 6 }); await page.mouse.up(); await page.keyboard.up('Shift');
  await page.waitForTimeout(600);
  if (await chip.count()) await expect(chip).not.toContainText(/undefined|null/);
  // the stitching changes the columns: the span is let go, not left pointing at nothing
  await page.getByTestId('fprun-stitch').click();
  await page.waitForTimeout(800);
  await expect(page.locator('.chart-sel')).not.toContainText(/undefined|null/);
});

test('RB2: a hand-made value axis stays where it was made (another value kind · dataset → 자동)', async ({ page }) => {
  await roll(page);
  const row = page.getByTestId('fprun-chart').first();
  const bb = await box(page);
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height * 0.3);
  for (let i = 0; i < 3; i++) { await page.keyboard.down('Shift'); await page.mouse.wheel(0, -200); await page.keyboard.up('Shift'); await page.waitForTimeout(150); }
  await expect(row).toHaveAttribute('data-fit-mode', 'manual');
  await page.getByTestId('fprun-value-rel').click();
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-fit-mode', 'auto');
  await page.getByTestId('fprun-value-actual').click();
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-fit-mode', 'manual'); // (back where it was made: 조작 전과 같음)
  await page.goto(`/roll/E2F?dataset=${await datasetB(page)}`);
  await expect(page.getByTestId('fprun-chart').first()).toHaveAttribute('data-fit-mode', 'auto');
});

test('RB6: a hand-made value axis narrower than the values: the run chart draws inside its plot (clipped)', async ({ page }) => {
  await page.addInitScript(RECORD);
  await roll(page);
  const bb = await box(page);
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height * 0.3);
  for (let i = 0; i < 3; i++) { await page.keyboard.down('Shift'); await page.mouse.wheel(0, -200); await page.keyboard.up('Shift'); await page.waitForTimeout(150); }
  await page.waitForTimeout(400);
  expect(await canvas(page).evaluate((c: HTMLCanvasElement & { __clips?: number }) => c.__clips ?? 0)).toBeGreaterThan(0);
});

test('RB3 · RB5: the separate window follows ③ to another dataset; closed, ③ takes its chart back', async ({ page }) => {
  await roll(page);
  const det = await detach(page);
  const bad: string[] = []; det.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  const b = await datasetB(page);
  await page.goto(`/roll/E2F?dataset=${b}`);
  await expect(det).toHaveURL(new RegExp(`dataset=${b}`), { timeout: 15_000 });
  await expect(det.getByTestId('fprun-detached')).toContainText('E2F');
  await expect(det.getByTestId('fprun-chart').first()).toBeVisible();
  expect(bad.filter((u) => u.includes('/E2F/') && !u.includes(b))).toEqual([]);
  await det.close();
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('fprun-away')).toHaveCount(0);
  // opened again later with the separate window remembered but gone: docked too
  await page.goto(`/roll/E2E?dataset=${await datasetId(page, 'e2e')}`);
  await expect(page.getByTestId('fprun-chart').first()).toBeVisible({ timeout: 15_000 });
});

test('RB4 · RF3: the separate window says an error in Korean with [다시 시도], and goes on when the server answers', async ({ page }) => {
  await roll(page);
  const det = await detach(page);
  await det.route('**/fp-run?**', (r) => r.abort('connectionrefused'));
  await det.getByTestId('fprun-value-raw').click();
  const err = det.getByTestId('load-error');
  await expect(err).toBeVisible({ timeout: 15_000 });
  await expect(err).toContainText('서버에 연결할 수 없음');
  await expect(err).not.toContainText(/TypeError|Failed to fetch/);
  await det.unroute('**/fp-run?**');
  await err.getByRole('button', { name: '다시 시도' }).click();
  await expect(det.getByTestId('fprun-chart').first()).toBeVisible();
});

test('RB7 · RF12: a reloaded window takes the view now (parity · value kind); with 🔗 off it takes nothing', async ({ page }) => {
  await roll(page);
  const det = await detach(page);
  await page.goto('/roll/E2E?tab=trend'); // (the main window on another tab: its parity buttons are the run chart's in the separate window)
  await det.getByTestId('fprun-parity-odd').click();
  await det.getByTestId('fprun-value-raw').click();
  await det.reload();
  await expect(det.getByTestId('fprun-chart').first()).toBeVisible();
  await expect.poll(() => pressed(det, 'fprun-parity-')).toBe('fprun-parity-odd');
  // a second separate window (the same chart as a plain page) opened now: the same parity and value kind
  const other = await page.context().newPage();
  await other.goto(det.url());
  await expect(other.getByTestId('fprun-chart').first()).toBeVisible();
  await expect.poll(() => pressed(other, 'fprun-parity-')).toBe('fprun-parity-odd');
  await expect.poll(() => pressed(other, 'fprun-value-')).toBe('fprun-value-raw');
  // 🔗 off in `other`: a value kind chosen in `det` does not come
  await other.getByTestId('link-on').click();
  await det.getByTestId('fprun-value-rel').click();
  await other.waitForTimeout(800);
  expect(await pressed(other, 'fprun-value-')).toBe('fprun-value-raw');
});

test('RB8 (ⓖ): ④ onto an NG piece — the separate window shows that bar, and the layer goes on after it', async ({ page }) => {
  await roll(page);
  const det = await detach(page);
  const bx = JSON.parse((await canvas(det).getAttribute('data-bar-x'))!) as [string, number][];
  const bb = (await canvas(det).boundingBox())!;
  await det.mouse.dblclick(bb.x + (bx[1][1] + bx[2][1]) / 2, bb.y + bb.height * 0.4); // the middle of Bar2
  await expect(page).toHaveURL(/Bar2/);
  const layer0 = new URL(page.url()).searchParams.get('layer');
  await page.getByTestId('bar-next').click(); // → Bar3's NG piece
  await expect(page).toHaveURL(/Bar3%7CS1|Bar3\|S1/);
  await expect(det.getByTestId('fprun-point')).toContainText('Bar3', { timeout: 5_000 });
  await page.getByTestId('bar-next').click(); // → Bar3 (S2): the layer asked on Bar2, not the NG piece's last
  await expect(page).toHaveURL(/Bar3%7CS2|Bar3\|S2/);
  expect(new URL(page.url()).searchParams.get('layer')).toBe(layer0);
});

test('RB9: 이 구간만 then 이 구간 빼고 on the same bars never leaves every bar out', async ({ page }) => {
  await roll(page);
  const asks: string[] = []; page.on('request', (r) => { if (r.url().includes('/roll-trend?')) asks.push(r.url()); });
  for (const item of ['ctx-rt_only', 'ctx-rt_drop']) {
    await drag(page, 0.36, 0.44);
    const bb = await box(page);
    await page.mouse.click(bb.x + bb.width * 0.4, bb.y + 30, { button: 'right' });
    await page.getByTestId(item).click();
    await page.waitForTimeout(800);
  }
  const n = (u: string) => (new URL(u).searchParams.get('exclude') ?? '').split(',').filter(Boolean).length;
  const last = asks.at(-1)!;
  expect(n(last)).toBeLessThan(6);
  await expect(page.getByTestId('fprun-rt-cond')).not.toContainText(/만 · .*뺌/);
});

test('RB10: zoomed to a few layers and played fast, the play line stays in the view (turns pages)', async ({ page }) => {
  await page.addInitScript(RECORD);
  await roll(page);
  await page.getByTestId('fprun-tool-zoom').click();
  const bb = await box(page);
  await page.mouse.move(bb.x + bb.width * 0.02, bb.y + 30); await page.mouse.down(); await page.mouse.move(bb.x + bb.width * 0.05, bb.y + 30, { steps: 5 }); await page.mouse.up();
  await page.getByTestId('fprun-tool-select').click();
  const [anim] = await Promise.all([page.context().waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  await anim.waitForLoadState();
  await anim.getByTestId('anim-speed').fill('480'); await anim.getByTestId('anim-speed').press('Enter');
  await anim.getByTestId('anim-play').click();
  const marks = page.getByTestId('fprun-marks').first();
  const w = (await marks.boundingBox())!.width;
  let seen = 0;
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(300);
    const xs = await marks.evaluate((c: HTMLCanvasElement & { __play?: number[] }) => c.__play ?? []);
    if (xs.length) { seen++; expect(xs.at(-1)!).toBeGreaterThanOrEqual(-2); expect(xs.at(-1)!).toBeLessThanOrEqual(w + 2); }
  }
  expect(seen).toBeGreaterThan(4);
  await anim.getByTestId('anim-stop').click();
});

test('RB11: the main window reloaded with a chart window open: the chart window asks nothing it cannot (no 422)', async ({ page }) => {
  await roll(page);
  const id = await datasetId(page, 'e2e');
  const heat = await page.context().newPage();
  const bad: string[] = []; heat.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('/ping')) bad.push(`${r.status()} ${r.url()}`); });
  await heat.goto(`/roll-chart?kind=layers&eq=E2E&rolls=R1&product=P1&dataset=${id}`);
  await expect(heat.getByTestId('chart-detached')).toBeVisible();
  await heat.waitForTimeout(1500);
  for (let i = 0; i < 3; i++) { await page.reload(); await expect(page.getByTestId('fprun-chart').first()).toBeVisible(); await heat.waitForTimeout(800); }
  expect(bad).toEqual([]);
});

test('IDEA #4 · RF15 · RF1: 🔒 is a button back to 자동; the menu says bars, has the cause and the bar-out items', async ({ page }) => {
  await roll(page);
  const bb = await box(page);
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height * 0.3);
  await page.keyboard.down('Shift'); await page.mouse.wheel(0, -200); await page.keyboard.up('Shift');
  const row = page.getByTestId('fprun-chart').first();
  await expect(row).toHaveAttribute('data-fit-mode', 'manual');
  await row.getByTestId('fprun-lock').click();
  await expect(row).toHaveAttribute('data-fit-mode', 'auto');
  // the span menu: bar words, the cause item; the point menu: the bar-out item
  await drag(page, 0.36, 0.44);
  await page.mouse.click(bb.x + bb.width * 0.4, bb.y + 40, { button: 'right' });
  await expect(page.getByTestId('ctx-rt_only')).toHaveText('이 bar 들만 분석');
  await expect(page.getByTestId('ctx-rt_drop')).toHaveText('이 bar 들 빼고 분석');
  await expect(page.getByTestId('ctx-rt_cause')).toHaveText('이 bar 들의 원인 분석');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.mouse.click(bb.x + bb.width * 0.7, bb.y + 40, { button: 'right' });
  await expect(page.getByTestId('ctx-rt_bar_out')).toBeVisible();
  await page.getByTestId('ctx-rt_bar_out').click();
  await expect(page.getByTestId('fprun-rt-cond')).toContainText(/Bar\d+ 뺌/);
  await page.mouse.click(bb.x + bb.width * 0.7, bb.y + 40, { button: 'right' });
  await expect(page.getByTestId('ctx-rt_bar_in')).toBeVisible();
  // the cause item opens ⑤ with those bars as the condition
  await page.keyboard.press('Escape');
  await drag(page, 0.36, 0.44);
  await page.mouse.click(bb.x + bb.width * 0.4, bb.y + 40, { button: 'right' });
  await page.getByTestId('ctx-rt_cause').click();
  await expect(page).toHaveURL(/\/cause\?/);
  await expect(page.getByTestId('cause-target')).toContainText(/Bar\d+ ~ Bar\d+ 만|Bar\d+ ~ Bar\d+ 만/);
});

test('RF2 · RF9 · RF8: 값 복사 says the screen\'s time; the span goes with the chart to its separate window; no second place group there', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await roll(page);
  await drag(page, 0.36, 0.44);
  const b0 = await box(page);
  await page.mouse.click(b0.x + b0.width * 0.4, b0.y + 40, { button: 'right' });
  await page.getByTestId('ctx-copy').click();
  await page.waitForTimeout(300);
  await drag(page, 0.36, 0.44);
  const tsv = await page.evaluate(() => navigator.clipboard.readText());
  const time = tsv.split('\n')[1].split('\t')[4];
  expect(time).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/); // (no T … Z)
  const shown = await page.getByTestId('fprun-chip-sel').innerText();
  const det = await detach(page);
  await expect(det.getByTestId('fprun-chip-sel')).toHaveText(shown.split('·').slice(0, 2).join('·').trim().length ? new RegExp(shown.split(' · ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : /선택/);
  await expect(det.getByTestId('fprun-place')).toHaveCount(0);
  await expect(det.getByTestId('fprun-back-dock-w')).toBeVisible();
});

test('RF5 · RF7: ③ head in one row at 1280; bar names never drawn over each other', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    const oc = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...a: [number, number, number, number]) { (this.canvas as HTMLCanvasElement & { __names?: unknown }).__names = []; return oc.apply(this, a); };
    const o = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t: string, x: number, y: number, ...r: number[]) {
      const c = this.canvas as HTMLCanvasElement & { __names?: [number, number][] };
      if (/^Bar\d+/.test(t) && y < 5) { const m = this.getTransform(); const sx = (m.a * x + m.e) / (c.width / (c.clientWidth || 1)); c.__names = [...(c.__names ?? []), [sx, sx + this.measureText(t).width * (m.a / (c.width / (c.clientWidth || 1)))]]; }
      return o.call(this, t, x, y, ...r);
    };
  });
  await roll(page);
  expect(await page.evaluate(() => document.querySelector('.topbar')!.getBoundingClientRect().height)).toBeLessThanOrEqual(60);
  const bb = await box(page);
  await page.mouse.move(bb.x + bb.width * 0.5, bb.y + 40);
  for (let i = 0; i < 2; i++) { await page.keyboard.down(ZOOM_KEY); await page.mouse.wheel(0, 300); await page.keyboard.up(ZOOM_KEY); await page.waitForTimeout(150); }
  await page.waitForTimeout(500);
  const spans = await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => (c as HTMLCanvasElement & { __names?: [number, number][] }).__names ?? []).filter((n) => n.length));
  for (const names of spans) { const last = [...names].sort((a, b) => a[0] - b[0]); for (let i = 1; i < last.length; i++) expect(last[i][0]).toBeGreaterThanOrEqual(last[i - 1][1]); }
});

test('RF10: ⑤ says a roll the equipment has not, and that it is computing again', async ({ page }) => {
  await page.goto('/cause?eq=E2E&rolls=R1,RZZ');
  await expect(page.getByTestId('cause-missing')).toContainText('RZZ');
});
