// Stage 4 차례 4 걸음 10 (U-43 · ARCH_05 6.1 map): the keys of the FP 연속 차트 window — → moves the point chosen on (the
// next shown layer — the window's own key) · Esc lets go of it · Enter on the point opens that bar (U-43 — the double click is the
// detail pane; Enter = open: the old frame's Bar screen by the bridge) · the window's [?] shows its map (step 12) · the zoom is the rolls' (keep — other
// rolls look at the whole) · no
// request fails · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fprun_keys_check.cjs <base url>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');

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
    // S4-23 (나) · UI_02: ↑ = the chosen layer + 1 · Shift + → = a span from the point · Ctrl + A takes no text
    await p.keyboard.press('ArrowUp'); await p.waitForTimeout(700);
    const p2b = await pt();
    const lay = (x) => Number((/· (\d+)층/.exec(x ?? '') ?? [])[1]);
    await p.keyboard.press('Shift+ArrowRight'); await p.waitForTimeout(700);
    const selNote = await p.locator('.core-win', { has: w }).first().locator('[data-note=sel]').textContent({ timeout: 1000 }).catch(() => null);
    // (Ctrl + A: held back from the browser — the frame's (core/app/keys, since 11/23); headless Chrome selects nothing
    //  either way, so the check is the key's default prevented)
    const selText = (await p.evaluate(() => { const mac = /Mac/.test(navigator.platform); const e = new KeyboardEvent('keydown', { key: 'a', metaKey: mac, ctrlKey: !mac, bubbles: true, cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })) ? '' : 'not held back';
    check(`↑ the layer + 1 (${lay(p2)} → ${lay(p2b)}) · Shift + → a span ("${selNote}") · Ctrl + A held back (the frame's — ${selText || 'yes'})`, lay(p2b) === lay(p2) + 1 && !!selNote && selText.length === 0, { p2, p2b, selNote, selText: selText.slice(0, 40) });
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.keyboard.press('Escape'); await p.waitForTimeout(600);
    const p3 = await pt();
    check(`Esc lets go of it ("${p3}")`, !p3, p3);
    // the window's [?] (step 12 — the map): what the chart does besides the frame's · the frame's · Esc closes it
    await p.locator('.core-win', { has: w }).first().locator('[data-cmd="win.help"]').click(); await p.waitForTimeout(400);
    const help = p.locator('[data-testid=win-help]');
    const nk = await help.locator('[data-map=kind] dt').count(), nf = await help.locator('[data-map=frame] dt').count();
    const enterRow = await help.locator('dd').allTextContents(); // (rc5 #1: the frame's rows are in groups — the Enter row looked for in the whole map)
    const lastSeen = await help.evaluate((el) => { el.scrollTop = el.scrollHeight; const r = el.getBoundingClientRect(), l = [...el.querySelectorAll('dd')].pop().getBoundingClientRect(); return l.bottom <= r.bottom + 1 && l.bottom <= window.innerHeight; });
    check('[?]: its last row is reached (the table scrolls inside the dialog)', lastSeen, lastSeen);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    check(`[?] shows the window's map (UI_02 — S4-54): ${nk} rows where it does otherwise (S4-23 (나): none) · ${nf} of the frame's (Enter = 엶) · Esc closes it`, nk === 0 && nf === 26 /* (22 + rc5 #1's four window rows: 탭 · 탭 끌기 · 머리 · Alt + PageDown) */ && enterRow.some((x) => x.startsWith('엶')) && (await help.count()) === 0, { nk, nf, enterRow: enterRow.slice(0, 3) });
    // S4-23 (나) · UI_02 B-22: Home — both axes back (a row's value axis made by hand goes back too)
    await p.mouse.move(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5);
    await p.keyboard.down('Shift'); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -60); await p.waitForTimeout(40); } await p.keyboard.up('Shift'); await p.waitForTimeout(600);
    const yz0 = await w.locator('[data-testid=fprun-label]').first().getAttribute('data-yz');
    await p.keyboard.press('Home'); await p.waitForTimeout(800);
    const yz1 = await w.locator('[data-testid=fprun-label]').first().getAttribute('data-yz');
    check(`Home: both axes back — the row's value axis by hand (${yz0}) → the chart's (${yz1})`, yz0 === 'manual' && yz1 === '1', { yz0, yz1 });
    // keep (step 12): the zoom is the rolls' — other rolls chosen, the window looks at the whole run
    await p.mouse.move(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5);
    const zk = await p.evaluate(() => (/Mac/.test(navigator.platform) ? 'Meta' : 'Control'));
    await p.keyboard.down(zk); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -60); await p.waitForTimeout(40); } await p.keyboard.up(zk); await p.waitForTimeout(800);
    const za = await w.locator('[data-testid=fprun]').getAttribute('data-zoom');
    await row(4, 2).click(); await p.waitForTimeout(400); await row(4, 3).click({ modifiers: ['Meta'] }); await p.waitForTimeout(3000);
    const zb = await w.locator('[data-testid=fprun]').getAttribute('data-zoom');
    check(`keep: the zoom (${za ? 'zoomed' : 'none'}) is the rolls' — other rolls chosen, the whole run (${zb || 'whole'})`, !!za && !zb, { za, zb });
    await p.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5); await p.waitForTimeout(900);
    const url0 = p.url(), pages0 = ctx.pages().length, wins0 = await W.wins(p);
    const head0 = await p.locator('[data-testid=detail-head]').textContent().catch(() => null);
    await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
    const pages = ctx.pages(), last = pages[pages.length - 1];
    const where = pages.length > pages0 ? last.url() : p.url();
    // (rc5: Enter = 엶 — the bar's first window (a Bar window) in this frame; the old frame's Bar screen was rc4's way)
    const wins1 = await W.wins(p), added = wins1.filter((x) => !wins0.some((y) => y.id === x.id)).map((x) => x.kind);
    check(`Enter opens that bar — a Bar window here (${added.join(' · ') || 'none'}) or the old frame's Bar screen (${where.replace(BASE, '').slice(0, 60)})`, (added.length === 1 && /^(bar|fpchart)/.test(added[0])) /* (FP 차트 is the bar's first window — as grid_enter) */ || (where !== url0 && /\/bar\//.test(where)), { url0, where, added, head0 });
    check(`no request failed (4xx · 5xx — ${failed.length})`, failed.length === 0, failed);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
