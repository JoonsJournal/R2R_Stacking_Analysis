// Stage 4 차례 4 걸음 10 (U-43 · ARCH_05 6.1 map): the keys of the FP 연속 차트 window — → moves the point chosen on (the
// next shown layer — the window's own key) · Esc lets go of it · Enter on the point opens that bar (U-43 — the double click is the
// detail pane; Enter = open: the old frame's Bar screen by the bridge) · the window's [?] shows its map (step 12) · the zoom is the rolls' (keep — other
// rolls look at the whole) · no
// request fails · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fprun_keys_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const failed = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('response', (r) => { const u = r.url(); if (u.includes('/api/') && r.status() >= 400) failed.push(`${r.status()} ${u.replace(/^https?:\/\/[^/]+/, '')}`); });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const w = p.locator('[data-testid=fprun-body]').first();
    await w.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    const plot = await w.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    const pt = () => p.locator('.core-win', { has: w }).first().locator('[data-note=point]').textContent({ timeout: 1000 }).catch(() => null); // (step 11: the frame's note)
    await p.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5); await p.waitForTimeout(900);
    const p1 = await pt();
    await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700);
    const p2 = await pt();
    check(`→ moves the point chosen ("${p1}" → "${p2}")`, p1 && p2 && p1 !== p2, { p1, p2 });
    await p.keyboard.press('Escape'); await p.waitForTimeout(600);
    const p3 = await pt();
    check(`Esc lets go of it ("${p3}")`, !p3, p3);
    // the window's [?] (step 12 — the map): what the chart does besides the frame's · the frame's · Esc closes it
    await p.locator('.core-win', { has: w }).first().locator('[data-cmd="win.help"]').click(); await p.waitForTimeout(400);
    const help = p.locator('[data-testid=win-help]');
    const nk = await help.locator('[data-map=kind] dt').count(), nf = await help.locator('[data-map=frame] dt').count();
    const enterRow = await help.locator('[data-map=frame] dd').allTextContents();
    const lastSeen = await help.evaluate((el) => { el.scrollTop = el.scrollHeight; const r = el.getBoundingClientRect(), l = [...el.querySelectorAll('dd')].pop().getBoundingClientRect(); return l.bottom <= r.bottom + 1 && l.bottom <= window.innerHeight; });
    check('[?]: its last row is reached (the table scrolls inside the dialog)', lastSeen, lastSeen);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    check(`[?] shows the window's map (UI_02 — S4-54): ${nk} rows where it does otherwise · ${nf} of the frame's (Enter = 엶) · Esc closes it`, nk === 4 && nf === 22 && enterRow.some((x) => x.startsWith('엶')) && (await help.count()) === 0, { nk, nf, enterRow: enterRow.slice(0, 3) });
    // keep (step 12): the zoom is the rolls' — other rolls chosen, the window looks at the whole run
    await p.mouse.move(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5);
    const zk = await p.evaluate(() => (/Mac/.test(navigator.platform) ? 'Meta' : 'Control'));
    await p.keyboard.down(zk); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -60); await p.waitForTimeout(40); } await p.keyboard.up(zk); await p.waitForTimeout(800);
    const za = await w.locator('[data-testid=fprun]').getAttribute('data-zoom');
    await row(4, 2).click(); await p.waitForTimeout(400); await row(4, 3).click({ modifiers: ['Meta'] }); await p.waitForTimeout(3000);
    const zb = await w.locator('[data-testid=fprun]').getAttribute('data-zoom');
    check(`keep: the zoom (${za ? 'zoomed' : 'none'}) is the rolls' — other rolls chosen, the whole run (${zb || 'whole'})`, !!za && !zb, { za, zb });
    await p.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5); await p.waitForTimeout(900);
    const url0 = p.url(), pages0 = ctx.pages().length;
    const head0 = await p.locator('[data-testid=detail-head]').textContent().catch(() => null);
    await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
    const pages = ctx.pages(), last = pages[pages.length - 1];
    const where = pages.length > pages0 ? last.url() : p.url();
    check(`Enter opens that bar (the old frame's Bar screen — ${where.replace(BASE, '').slice(0, 90)})`, where !== url0 && /\/bar\//.test(where), { url0, where, pages: pages.length, head0 });
    check(`no request failed (4xx · 5xx — ${failed.length})`, failed.length === 0, failed);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
