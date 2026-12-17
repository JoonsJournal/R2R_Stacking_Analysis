// 검토 S8-8 R-5 (field 12/15 — the animation went white in Chrome): the animation draws less and survives a lost canvas.
// ① still (paused) 10 s → at most 2 draws (window.__animDraws) ② playing → at most 31 draws a second · the place moves
// ③ ⓘ says draws a second · the canvas's size · lost · safe mode ④ the canvas loses its context once (a 'contextlost' event —
// what the browser sends when the GPU process dies) → a new canvas in safe mode · the line '그래픽 가속이 끊겨 안전 모드로 그림' ·
// it still draws and the play goes on ⑤ ?animdbg=cpu → safe mode from the start ⑥ 설정 › '애니메이션 안전 모드(CPU)' (off at first)
// → on → a new animation window is in safe mode. Headless: the GPU itself is not killed here (anim_gpu_kill_check — a shown Chrome).
// The scene copy (EQ=SCX16 — its turn card opens the animation). Usage: [EQ=SCX16] node scripts/anim_draw_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], EQ = process.env.EQ || 'SCX16';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
const draws = (p) => p.evaluate(() => window.__animDraws ?? 0);
async function openAnim(p, q = '') {
  await p.goto(`${BASE}/?shell=v07&unfinished=1${q}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  await W.closeAll(p);
  await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
  await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
  await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
  await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 180000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(2000);
  await p.getByTestId('cause-card-turn-anim').first().click();
  const body = p.getByTestId('anim-body').last(); await body.waitFor({ timeout: 120000 });
  await body.locator('[data-testid=anim-canvas]').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(2500);
  return body;
}
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b);
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, colorScheme: 'dark' });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    const body = await openAnim(p, '&animdbg=gpu'); // (U-214: CPU is the first value — ① ~ ④ look at the GPU canvas and its loss)
    const cv = () => body.locator('[data-testid=anim-canvas]').first();
    // ① still
    const s0 = await draws(p); await p.waitForTimeout(10000); const s1 = await draws(p);
    check(`① 멈춤 10 초 — 그린 수 ${s1 - s0} (≤ 2)`, s1 - s0 <= 2, { s0, s1 });
    // ② playing
    const sp = body.getByTestId('anim-speed').first(); if (await sp.count()) { await sp.fill('240'); await sp.press('Enter'); }
    await body.getByTestId('anim-play').first().click(); await p.waitForTimeout(1000);
    const pos0 = Number(await body.getByTestId('anim-pos').first().getAttribute('data-pos')), p0 = await draws(p); await p.waitForTimeout(5000);
    const p1 = await draws(p), pos1 = Number(await body.getByTestId('anim-pos').first().getAttribute('data-pos')), per = (p1 - p0) / 5;
    check(`② 재생 — 그린 수 ${per.toFixed(1)}/s (≤ 31) · 자리 ${pos0} → ${pos1}`, per <= 31 && per >= 10 && pos1 > pos0, { per, pos0, pos1 });
    // ③ ⓘ
    const gi = body.getByTestId('anim-gfx').first();
    const g = { per: Number(await gi.getAttribute('data-per-sec')), safe: await gi.getAttribute('data-safe'), title: await gi.getAttribute('title') };
    check(`③ ⓘ '${g.title}'`, g.per > 0 && g.per <= 31 && g.safe === '0' && /캔버스 \d+×\d+/.test(g.title ?? ''), g);
    // ④ the canvas lost once → safe mode, a new canvas, the play goes on
    await cv().evaluate((c) => c.dispatchEvent(new Event('contextlost'))); await p.waitForTimeout(1500);
    const sf = { safe: await cv().getAttribute('data-safe'), line: (await body.getByTestId('anim-safe').first().innerText().catch(() => '')).trim(), d0: await draws(p), q0: Number(await body.getByTestId('anim-pos').first().getAttribute('data-pos')) };
    await p.waitForTimeout(2000);
    const d1 = await draws(p), q1 = Number(await body.getByTestId('anim-pos').first().getAttribute('data-pos'));
    check(`④ 캔버스를 잃음 → 안전 모드 ${sf.safe} · '${sf.line}' · 그림 ${d1 - sf.d0} · 재생 ${sf.q0} → ${q1}`, sf.safe === '1' && /그래픽 가속이 끊겨/.test(sf.line) && d1 - sf.d0 > 10 && q1 > sf.q0, { sf, d1, q1 });
    // ④b (S8-10 §2-1) the line's [계속 안전 모드로] → this PC's switch on
    const keep = body.getByTestId('anim-safe-keep').first(), keepN = await keep.count();
    if (keepN) { await keep.click(); await p.waitForTimeout(500); }
    const pc = await p.evaluate(() => localStorage.getItem('anda.baro.animSafe'));
    check(`④b [계속 안전 모드로] ${keepN} → 이 PC 의 스위치 '${pc}' · 창의 옵션과 같음`, keepN === 1 && pc === '1', { keepN, pc });
    await p.evaluate(() => localStorage.removeItem('anda.baro.animSafe'));
    await body.getByTestId('anim-play').first().click().catch(() => {});
    // ⑤ ?animdbg=cpu
    const b2 = await openAnim(p, '&animdbg=cpu');
    const c5 = { safe: await b2.locator('[data-testid=anim-canvas]').first().getAttribute('data-safe'), line: (await b2.getByTestId('anim-safe').first().innerText().catch(() => '')).trim() };
    check(`⑤ ?animdbg=cpu → 안전 모드 ${c5.safe} · '${c5.line}'`, c5.safe === '1' && /안전 모드\(CPU\)/.test(c5.line), c5);
    // ⑥ the setting
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    for (const tab of await p.locator('.core-ribbon-tabs [data-tab]').evaluateAll((es) => es.map((e) => e.getAttribute('data-tab')))) { // (설정 — the tab that has it)
      await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`).catch(() => {}); await p.waitForTimeout(150);
      if (await p.locator('.core-ribbon [data-cmd="baro.tool.settings"]').count()) { await p.locator('.core-ribbon [data-cmd="baro.tool.settings"]').first().click(); break; }
    }
    await p.getByTestId('setp').first().waitFor({ timeout: 10000 }).catch(() => {});
    await p.getByTestId('setp-gfx').first().click().catch(() => {}); await p.waitForTimeout(300); // (S8-10 §2-1: 설정 › 그래픽)
    // (U-214: '그래픽 가속(GPU)으로 그리기' — off at first → the CPU canvas; turned on → the GPU canvas)
    const sw = p.getByTestId('setp-anim-gpu').first(), was = await sw.isChecked().catch(() => null);
    const b0 = await openAnim(p), c0 = await b0.locator('[data-testid=anim-canvas]').first().getAttribute('data-safe');
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    await p.evaluate(() => localStorage.setItem('anda.baro.animSafe', '0'));
    const b3 = await openAnim(p);
    const c6 = await b3.locator('[data-testid=anim-canvas]').first().getAttribute('data-safe');
    check(`⑥ 설정 'GPU 로 그리기' 처음 ${was === false ? '꺼짐' : String(was)} → CPU ${c0} · 켬 → 안전 모드 ${c6}`, was === false && c0 === '1' && c6 === '0', { was, c0, c6 });
    await p.evaluate(() => localStorage.removeItem('anda.baro.animSafe'));
  } catch (e) { errors.push(String(e).slice(0, 300)); }
  await b.close();
  if (errors.length) console.log('errors:', errors);
  console.log(`${res.filter((r) => r.ok).length} / ${res.length} ok`);
  process.exit(res.length === 7 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
