// 검토 S7-168a §2-1: the 3D window when the browser gives no WebGL context — ① the context refused (getContext('webgl'…) → null,
// as a browser that blocked 3D): the window says why · [다시 시도] · [FP 모두 ▸] · [층 성분 ▸] (the latter opens that window) ·
// page errors 0 · ② a context lost and given back (WEBGL_lose_context): the window draws again (no 'no 3D' line · the canvas
// there). Usage: [EQ=SCX16] node scripts/gl_check.cjs <base> [out]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.env.EQ || 'SCX16';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
const open3d = async (p) => {
  await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  await W.closeAll(p);
  await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
  const e2 = p.locator('[role=treeitem][aria-level="2"]').first(); if ((await e2.getAttribute('aria-expanded')) === 'false') { await e2.locator('.core-fold').click(); await p.waitForTimeout(600); }
  for (const lv of [3, 4]) { const r = p.locator(`[role=treeitem][aria-level="${lv}"]`).first(); if ((await r.getAttribute('aria-expanded')) === 'false') { await r.locator('.core-fold').click(); await p.waitForTimeout(600); } }
  await p.locator('[role=treeitem][aria-level="5"]').first().click(); await p.waitForTimeout(800); // (a bar — the Bar windows take bars only, U-153)
  await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.bar3d"]').first().click(); await p.waitForTimeout(4000);
};
(async () => {
  const { shot } = OUT ? require('./shot_guard.cjs') : { shot: null };
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    // ① refused: every new context of the WebGL kinds is null (the 2D canvases as they are) — ONLY2=1: ② alone
    if (!process.env.ONLY2) {
    const c1 = await b.newContext({ viewport: { width: 1600, height: 900 }, colorScheme: 'dark' });
    await c1.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/i.test(String(k)) ? null : g.call(this, k, ...a); }; });
    const p = await c1.newPage(); const e1 = []; p.on('pageerror', (e) => e1.push(String(e).slice(0, 200)));
    await open3d(p);
    const say = p.getByTestId('bar3d-nogl').first(); await say.waitFor({ timeout: 60000 }).catch(() => {});
    const why = await say.getAttribute('data-why').catch(() => null), txt = (await say.innerText().catch(() => '')).replace(/\s+/g, ' ');
    const btns = { retry: await p.getByTestId('bar3d-nogl-retry').count(), fpall: await p.getByTestId('bar3d-nogl-barfpall').count(), prof: await p.getByTestId('bar3d-nogl-barprof').count() };
    check(`① refused: "${txt.slice(0, 60)}…" · why ${why} · buttons ${JSON.stringify(btns)}`, why === 'none' && /브라우저 창을 모두 닫고/.test(txt) && btns.retry === 1 && btns.fpall === 1 && btns.prof === 1, { why, txt, btns });
    if (OUT) await shot(p, { path: `${OUT}/S7_168a_3d_nogl_d1600.png` });
    await p.getByTestId('bar3d-nogl-retry').first().click(); await p.waitForTimeout(1500);
    const still = await p.getByTestId('bar3d-nogl').count();
    const n0 = (await W.wins(p)).filter((x) => x.kind === 'barprof').length;
    await p.getByTestId('bar3d-nogl-barprof').first().click(); await p.waitForTimeout(3000);
    const n1 = (await W.wins(p)).filter((x) => x.kind === 'barprof').length;
    check(`①b [다시 시도] → still refused, said again (${still}) · [층 성분 ▸] → that window (${n0} → ${n1}) · page errors ${e1.length}`, still === 1 && n1 === n0 + 1 && e1.length === 0, { still, n0, n1, e1 });
    await c1.close();
    }
    // ② lost and given back: drawn again
    const c2 = await b.newContext({ viewport: { width: 1600, height: 900 }, colorScheme: 'dark' });
    const q = await c2.newPage(); const e2 = []; q.on('pageerror', (e) => e2.push(String(e).slice(0, 200)));
    await open3d(q);
    await q.locator('[data-testid=bar-canvas] canvas').first().waitFor({ timeout: 60000 }); await q.waitForTimeout(2500);
    const before = (await q.locator('[data-testid=bar-canvas] canvas').first().screenshot()).length; // (a drawn picture's PNG is far larger than an empty one)
    const lost = await q.evaluate(async () => {
      const cv = document.querySelector('[data-testid=bar-canvas] canvas'); const gl = cv.getContext('webgl2') || cv.getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_lose_context'); if (!ext) return 'no ext';
      ext.loseContext(); await new Promise((r) => setTimeout(r, 800)); ext.restoreContext(); await new Promise((r) => setTimeout(r, 1500)); return 'ok';
    });
    await q.waitForTimeout(4000); // (past the 3 s wait for 'lost')
    const after = { nogl: await q.getByTestId('bar3d-nogl').count(), canvas: await q.locator('[data-testid=bar-canvas] canvas').count(), png: (await q.locator('[data-testid=bar-canvas] canvas').first().screenshot()).length };
    check(`② lost → given back (${lost}): drawn again — 'no 3D' ${after.nogl} · canvas ${after.canvas} · picture ${before} → ${after.png} B · page errors ${e2.length}`,
      lost === 'ok' && after.nogl === 0 && after.canvas === 1 && after.png > 0.7 * before && e2.length === 0, { lost, after, before, e2 });
    if (OUT) await shot(q, { path: `${OUT}/S7_168a_3d_restored_d1600.png` });
    await c2.close();
  } catch (e) { errors.push(String(e).slice(0, 300)); }
  await b.close();
  if (errors.length) console.log('errors:', errors);
  console.log(`${res.filter((r) => r.ok).length} / ${res.length} ok`);
  process.exit(res.length === (process.env.ONLY2 ? 1 : 3) && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
