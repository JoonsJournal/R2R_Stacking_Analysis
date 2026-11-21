// RC6 ANIMATION 10.1 (검토 R5-2): the animation window — the five buttons and the states (#6 · #7), the afterimage and speed
// limits (#8 · #12), moving by time also after a stalled frame (#13, a fake clock), the run chart's play line in the middle
// of a zoomed chart (#15), the chart's layer pick → the animation (#17), the value axes held while playing and given back
// (#18), closing the window (#21), no re-render while playing (#24). The drawing rules: src/lib/animDraw*.test.ts; the
// rest of the table: docs/RC6_AUDIT.md 9장. File fixture.
import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { watch } from './util';

const ZOOM = process.platform === 'darwin' ? 'Meta' : 'Control';

async function openAnim(page: Page, context: BrowserContext) {
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-anim')).toBeVisible({ timeout: 30000 });
  const [aw] = await Promise.all([context.waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  await expect(aw.getByTestId('anim')).toHaveAttribute('data-state', 'stopped', { timeout: 30000 });
  return aw;
}
const pos = async (aw: Page) => Number(await aw.getByTestId('anim-pos').getAttribute('data-pos'));
const held = (page: Page) => page.evaluate(() => [...document.querySelectorAll('[data-testid=fprun-label]')].filter((e) => e.getAttribute('data-yz') === 'manual').length);

test('#6 · #7 · #8 · #12: five buttons and their states, the afterimage and speed limits', async ({ page, context }) => {
  test.setTimeout(90_000);
  const problems = watch(page);
  const aw = await openAnim(page, context);
  const a = aw.getByTestId('anim');
  for (const [k, t] of [['first', '⏮ 처음으로'], ['play', '▶ 재생'], ['pause', '⏸ 일시정지'], ['stop', '⏹ 정지'], ['last', '⏭ 마지막으로']]) await expect(aw.getByTestId(`anim-${k}`)).toHaveText(t);
  const zoom0 = await page.getByTestId('fprun').getAttribute('data-zoom');
  await aw.getByTestId('anim-speed').fill('120'); await aw.getByTestId('anim-speed').press('Enter');
  await aw.getByTestId('anim-play').click();
  await expect.poll(() => pos(aw)).toBeGreaterThan(5);
  await expect.poll(() => held(page)).toBeGreaterThan(0); // (#18 the value axes held while playing)
  await aw.getByTestId('anim-pause').click();
  await aw.waitForTimeout(250); // (the position line is written ten times a second: let the last one land)
  const p1 = await pos(aw);
  await aw.waitForTimeout(400);
  expect(await pos(aw)).toBe(p1); // (paused in place)
  await aw.getByTestId('anim-play').click();
  await expect.poll(() => pos(aw)).toBeGreaterThan(p1); // (on from there)
  await aw.getByTestId('anim-first').click(); // (#7 while playing: back to the first layer, playing on)
  await expect(a).toHaveAttribute('data-state', 'playing');
  await aw.getByTestId('anim-last').click();
  await expect(a).toHaveAttribute('data-state', 'paused');
  const last = Number(await a.getAttribute('data-steps')) - 1;
  await expect.poll(() => pos(aw)).toBe(last); // (⏭ = the last layer)
  await aw.getByTestId('anim-play').click(); // (at the end ▶ starts from the beginning)
  await expect.poll(() => pos(aw)).toBeLessThan(last);
  await aw.getByTestId('anim-stop').click();
  await expect(a).toHaveAttribute('data-state', 'stopped');
  await expect.poll(() => pos(aw)).toBe(0); // (⏹ = the first layer, also on the position line)
  await expect.poll(() => held(page)).toBe(0); // (#18 ⏹ gives the axes back)
  expect(await page.getByTestId('fprun').getAttribute('data-zoom')).toBe(zoom0); // (the chart's range as before)
  // #8 · RC7 4-5 the trail is time (0 … 5 s): 6 becomes 5; the layers it covers = speed × time (at least 10)
  await aw.getByTestId('anim-trail-sec').fill('6'); await aw.getByTestId('anim-trail-sec').blur();
  await expect(aw.getByTestId('anim-trail-sec')).toHaveValue('5');
  expect(await aw.getByTestId('anim-trail-sec-range').getAttribute('max')).toBe('5');
  await expect(aw.getByTestId('anim-trail-layers')).toContainText('층');
  // #12 the slider and the number say the same; 137 is 137; over the maximum is the maximum
  await aw.getByTestId('anim-speed').fill('137'); await aw.getByTestId('anim-speed').press('Enter');
  await expect(aw.getByTestId('anim-speed')).toHaveValue('137');
  await aw.getByTestId('anim-speed').fill('9999999'); await aw.getByTestId('anim-speed').press('Enter');
  await expect(aw.getByTestId('anim-note')).toContainText('최대');
  expect(Number(await aw.getByTestId('anim-speed').inputValue())).toBeLessThan(9999999);
  expect(problems).toEqual([]);
});

test('#13 by time: n layers a second for 5 s pass 5n ± 3 layers, also when a frame comes 0.5 s late (fake clock)', async ({ page, context }) => {
  test.setTimeout(90_000);
  const aw = await openAnim(page, context);
  const url = aw.url(), steps = Number(await aw.getByTestId('anim').getAttribute('data-steps'));
  await aw.close();
  const p = await context.newPage();
  await p.clock.install();
  await p.goto(url);
  await expect(p.getByTestId('anim')).toHaveAttribute('data-state', 'stopped', { timeout: 30000 });
  const rate = steps > 320 ? 60 : Math.max(10, Math.floor((steps - 10) / 5));
  await p.getByTestId('anim-speed').fill(String(rate)); await p.getByTestId('anim-speed').press('Enter');
  await p.clock.pauseAt((await p.evaluate(() => Date.now())) + 1000); // (the fake time moves only when told — no real time in between)
  await p.getByTestId('anim-play').click();
  await p.clock.runFor(50);
  const p0 = await pos(p);
  await p.clock.runFor(2000);
  await p.clock.fastForward(500); // (a stalled frame: the time goes on without frames)
  await p.clock.runFor(2500);
  expect(Math.abs((await pos(p)) - p0 - rate * 5)).toBeLessThanOrEqual(3);
});

test('#15 · #17 · #21 · #24: the play line in the middle of a zoomed chart, the chart picks the layer, closing ends it, no re-render', async ({ page, context }) => {
  test.setTimeout(90_000);
  const aw = await openAnim(page, context);
  // #17 not playing: a layer picked on the chart → the animation goes there
  const marks = page.getByTestId('fprun-marks').first();
  await marks.scrollIntoViewIfNeeded();
  const b = (await marks.boundingBox())!;
  const before = await pos(aw);
  await page.mouse.click(b.x + b.width * 0.6, b.y + b.height / 2);
  await expect.poll(() => pos(aw)).not.toBe(before);
  await expect(aw.getByTestId('anim')).toHaveAttribute('data-state', 'paused');
  // #15 zoomed: while playing the line stays in the middle (± 2 px), away from the span's ends
  await page.mouse.move(b.x + b.width * 0.3, b.y + b.height / 2);
  await page.keyboard.down(ZOOM); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -240); await page.waitForTimeout(60); } await page.keyboard.up(ZOOM);
  await expect(page.getByTestId('fprun')).not.toHaveAttribute('data-zoom', '');
  await aw.getByTestId('anim-speed').fill('20'); // (from the layer picked in the middle — at the span's start the view stays at its left end) await aw.getByTestId('anim-speed').press('Enter');
  await aw.getByTestId('anim-play').click();
  await page.waitForTimeout(1500);
  const xs: number[] = [];
  for (let i = 0; i < 10; i++) {
    const v = await marks.getAttribute('data-play-x');
    if (v) { const [x, w] = v.split('/').map(Number); if (x > 0.3 * w && x < 0.7 * w) xs.push(x - w / 2); }
    await page.waitForTimeout(120);
  }
  expect(xs.length).toBeGreaterThan(4);
  for (const dx of xs) expect(Math.abs(dx)).toBeLessThanOrEqual(2);
  // #24 no re-render while playing (the position line is written directly)
  const r0 = await aw.evaluate(() => (window as unknown as { __animRenders: number }).__animRenders);
  await aw.waitForTimeout(1500);
  expect(await aw.evaluate(() => (window as unknown as { __animRenders: number }).__animRenders) - r0).toBeLessThanOrEqual(1);
  // #21 closing the window: the play line goes, the axes are given back
  await aw.close({ runBeforeUnload: true });
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('[data-testid=fprun-marks]')].some((c) => !!c.getAttribute('data-play')))).toBe(false);
  await expect.poll(() => held(page)).toBe(0);
});

test('RC7 N11: the playback bar takes every click and drag — middle, then 90 %, then a drag, after [⏭], while playing', async ({ page, context }) => {
  test.setTimeout(90_000);
  const aw = await openAnim(page, context);
  const steps = Number(await aw.getByTestId('anim').getAttribute('data-steps'));
  const s = aw.getByTestId('anim-scrub');
  const bb = (await s.boundingBox())!;
  const y = bb.y + bb.height / 2, X = (f: number) => bb.x + bb.width * f;
  const near = async (f: number) => expect.poll(async () => Math.abs((await pos(aw)) / steps - f), { timeout: 3000 }).toBeLessThan(0.03);
  await aw.mouse.click(X(0.5), y); await near(0.5);
  expect((await s.boundingBox())!.y).toBe(bb.y); // (the cause: the row above wrapped after the first click and the bar moved down)
  await aw.mouse.click(X(0.9), y); await near(0.9);
  await aw.mouse.move(X(0.2), y); await aw.mouse.down(); await aw.mouse.move(X(0.6), y, { steps: 8 }); await aw.mouse.up(); await near(0.6);
  await aw.getByTestId('anim-last').click();
  await aw.mouse.click(X(0.3), y); await near(0.3);
  await aw.getByTestId('anim-play').click();
  await aw.mouse.click(X(0.7), y);
  await expect.poll(async () => (await pos(aw)) / steps, { timeout: 3000 }).toBeGreaterThan(0.65);
});
