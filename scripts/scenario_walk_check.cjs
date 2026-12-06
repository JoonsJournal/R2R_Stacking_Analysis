// G5 조건 ③ (REVIEW_G5 §1 · 계획 6.7 ③): a first user's odd paths on the 2판 frame, at random for N minutes — tree rows
// (⌘ sometimes) · ribbon rows · windows' quick-menu rows · windows closed · boards added · closed · layouts · splits dragged
// · window heads dragged · keys (Space · Enter · arrows · Esc) · now and then a reload or another data set — pressed while
// things are still loading too. Counted: page errors · console errors · server 5xx · "stuck" (the page answering later than
// 3 s) · the server's new warnings (its log). Rows that delete · load · export · change settings are not pressed.
// The walk is seeded (printed) — a run can be walked again.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/scenario_walk_check.cjs <base url> [minutes] [seed] [server log]
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');
const fs = require('fs');

const BASE = process.argv[2];
const MINUTES = Number(process.argv[3] ?? 30);
const SEED = Number(process.argv[4] ?? Date.now() % 100000);
const LOG = process.argv[5] ?? '/tmp/gate_8062.log';
let s = SEED >>> 0;
const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
const pick = (xs) => xs[Math.floor(rnd() * xs.length)];
// (review S6-1 §2 ③: the 4xx the server means — named here; any other 4xx fails, and so does a console error that is not one of them)
const EXPECTED_4XX = [
  { status: 403, path: /^\/api\/sites\/[^/]+\/catalog/, why: 'the test DB\'s reader account has no SELECT (error 229) — said: "DBA 에게 확인"' },
  { status: 409, path: /^\/api\/bars\//, why: 'a bar too short for the shape indices (17 layers) — said as its state' },
  { status: 422, path: /^\/api\/sites\/[^/]+\/ping/, why: 'a DB site named in the settings with no config in this data folder (the night\'s scratch copies) — the status line says the site is not set up (검토 S7-132)' },
  { status: 409, path: /^\/api\/bar\?/, why: 'the same bar state asked by the 2판 Bar windows (/bar?uid= — 6단계) — the window says the server\'s reason since 11/29 (baro/server.ts)' },
];
const SKIP = /delete|remove|baro\.hide|load|db\.|dataset\.|export|xlsx|png|video|csv|reset|settings|about|quit|file\.|open\.file|copy|win\.toTab|toLegacy|go\.|help|present|cmd\.start/i;

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const counts = { steps: 0, pageErrors: [], consoleErrors: [], server5xx: [], client4xx: [], expected4xx: [], stuck: [], actions: {}, last: '' };
  const logStart = fs.existsSync(LOG) ? fs.statSync(LOG).size : 0;
  try {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
    const p = await ctx.newPage();
    p.on('pageerror', (x) => counts.pageErrors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource: the server responded with a status of 4\d\d/.test(m.text())) counts.consoleErrors.push(m.text().slice(0, 200)); }); // (a 4xx's own console line — the response is counted above: expected or not)
    p.on('response', (r) => { if (r.status() >= 500) counts.server5xx.push(`${r.status()} ${r.url().slice(0, 120)}`); else if (r.status() >= 400) (EXPECTED_4XX.some((x) => x.status === r.status() && x.path.test(r.url().replace(BASE, ''))) ? counts.expected4xx : counts.client4xx).push(`${r.status()} ${r.request().method()} ${r.url().replace(BASE, '').slice(0, 160)} (step ${counts.steps} · ${counts.last})`); });
    p.on('dialog', (d) => d.dismiss().catch(() => {}));
    const home = async () => { await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(800); };
    await home();
    const closeStart = async () => { if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]', { timeout: 2000 }).catch(() => {}); };
    const clickSome = async (sel, opts = {}) => { const l = p.locator(sel); const n = await l.count(); if (!n) return false; await l.nth(Math.floor(rnd() * n)).click({ timeout: 2000, ...opts }).catch(() => {}); return true; };
    const enabledCmds = (root) => p.locator(`${root} [data-cmd]:not([aria-disabled="true"]):not([disabled])`).evaluateAll((l, skip) => l.map((e) => e.getAttribute('data-cmd')).filter((c) => c && !new RegExp(skip, 'i').test(c)), SKIP.source);
    const acts = {
      tree: async () => { await clickSome('[role=treeitem]', rnd() < 0.25 ? { modifiers: ['Meta'] } : {}); },
      fold: async () => { await clickSome('[role=treeitem] .core-fold'); },
      ribbon: async () => {
        await clickSome('.core-ribbon-tabs [data-tab]');
        const cmds = await enabledCmds('.core-ribbon'); if (!cmds.length) return;
        await p.locator(`.core-ribbon [data-cmd="${pick(cmds)}"]`).first().click({ timeout: 2000 }).catch(() => {});
        await p.waitForTimeout(150);
        const list = await p.locator('[data-list] [data-cmd]').count(); // (a list opened — its row)
        if (list) { const rows = await enabledCmds('[data-list]'); if (rows.length) await p.locator(`[data-list] [data-cmd="${pick(rows)}"]`).first().click({ timeout: 2000 }).catch(() => {}); }
      },
      tools: async () => { const cmds = await enabledCmds('.core-win-tools'); if (cmds.length) await p.locator(`.core-win-tools [data-cmd="${pick(cmds)}"]`).first().click({ timeout: 2000 }).catch(() => {}); },
      menu: async () => {
        const bodies = p.locator('.core-win .core-win-body'); const n = await bodies.count(); if (!n) return;
        const bx = await bodies.nth(Math.floor(rnd() * n)).boundingBox().catch(() => null); if (!bx) return;
        await p.mouse.click(bx.x + bx.width * (0.1 + rnd() * 0.8), bx.y + bx.height * (0.1 + rnd() * 0.8), { button: 'right' }); await p.waitForTimeout(200);
        const rows = await enabledCmds('[data-testid=quick-menu]');
        if (rows.length && rnd() < 0.8) await (await menuLine(p, `${pick(rows)}`)).click({ timeout: 2000 }).catch(() => {}); else await p.keyboard.press('Escape');
      },
      canvas: async () => { const c = p.locator('.core-win canvas'); const n = await c.count(); if (!n) return; const bx = await c.nth(Math.floor(rnd() * n)).boundingBox().catch(() => null); if (!bx || bx.width < 5) return; const x = bx.x + bx.width * rnd(), y = bx.y + bx.height * rnd(); if (rnd() < 0.3) await p.mouse.dblclick(x, y); else await p.mouse.click(x, y, rnd() < 0.2 ? { modifiers: ['Shift'] } : {}); },
      drag: async () => { const c = p.locator('.core-win canvas'); const n = await c.count(); if (!n) return; const bx = await c.nth(Math.floor(rnd() * n)).boundingBox().catch(() => null); if (!bx || bx.width < 5) return; await p.mouse.move(bx.x + bx.width * rnd(), bx.y + bx.height / 2); await p.mouse.down(); await p.mouse.move(bx.x + bx.width * rnd(), bx.y + bx.height / 2, { steps: 4 }); await p.mouse.up(); },
      closeWin: async () => { await clickSome('.core-win [data-cmd="win.close"]'); },
      // (rc5 #1: the 작업판 became tabs — the walk presses the tab row · 창 배열 · the head's ▁ ❐ ☐ · the minimized row)
      board: async () => { await p.click('.core-ribbon-tabs [data-tab="tab.home"]', { timeout: 2000 }).catch(() => {}); await clickSome(pick(['[data-cmd^="arrange."]', '[data-area=tabs] [data-tab-win]', '.core-win [data-cmd="win.min"]', '.core-win [data-cmd="win.float"]', '.core-win [data-cmd="win.tab"]', '[data-area=mins] [data-cmd="win.restore"]'])); await closeStart(); },
      split: async () => { const sp = p.locator('[data-testid^=arr-cut]'); const n = await sp.count(); if (!n) return; const bx = await sp.nth(Math.floor(rnd() * n)).boundingBox().catch(() => null); if (!bx) return; await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await p.mouse.down(); await p.mouse.move(bx.x + (rnd() - 0.5) * 600, bx.y + (rnd() - 0.5) * 400, { steps: 4 }); if (rnd() < 0.3) await clickSome('.core-win [data-cmd="win.close"]'); await p.mouse.up(); },
      head: async () => { const h = p.locator('.core-win .core-win-name'); const n = await h.count(); if (n < 1) return; const a = await h.nth(Math.floor(rnd() * n)).boundingBox().catch(() => null); const t = await p.locator('.core-win, [data-area=tabs] [data-tab-win]').nth(Math.floor(rnd() * 3)).boundingBox().catch(() => null); if (!a || !t) return; await p.mouse.move(a.x + 5, a.y + 5); await p.mouse.down(); await p.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 6 }); await p.mouse.up(); },
      keys: async () => { await p.keyboard.press(pick(['Space', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Escape', 'Escape'])); },
      reload: async () => { await p.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); await p.waitForTimeout(800); await closeStart(); },
      dataset: async () => { const top = p.locator('[role=treeitem][aria-level="1"]'); const n = await top.count(); if (n > 1) await top.nth(Math.floor(rnd() * n)).click({ timeout: 2000 }).catch(() => {}); },
    };
    const W = [['tree', 14], ['fold', 6], ['ribbon', 14], ['tools', 8], ['menu', 10], ['canvas', 10], ['drag', 5], ['closeWin', 6], ['board', 5], ['split', 3], ['head', 3], ['keys', 10], ['reload', 1], ['dataset', 1]];
    const total = W.reduce((n, x) => n + x[1], 0);
    const choose = () => { let r = rnd() * total; for (const [k, w] of W) { r -= w; if (r <= 0) return k; } return 'tree'; };
    const end = Date.now() + MINUTES * 60000;
    let lastServer = Date.now();
    while (Date.now() < end) {
      const k = choose(); counts.actions[k] = (counts.actions[k] ?? 0) + 1; counts.steps++; counts.last = k;
      await acts[k]().catch(() => {});
      await p.waitForTimeout(Math.floor(rnd() * 400));
      const t0 = Date.now(); // (the page answers — not frozen)
      const ok = await Promise.race([p.evaluate(() => 1).then(() => true).catch(() => true), new Promise((r) => setTimeout(() => r(false), 3000))]);
      if (!ok || Date.now() - t0 > 3000) counts.stuck.push(`step ${counts.steps} (${k}) ${Date.now() - t0} ms`);
      if (!p.url().includes('shell=v07')) await home(); // (a row that went to the old frame — back)
      if (counts.steps % 25 === 0) await closeStart();
      if (Date.now() - lastServer > 120000) { lastServer = Date.now(); const r = await p.evaluate(async () => (await fetch('/api/datasets')).status).catch(() => 0); if (r !== 200) counts.server5xx.push(`server answer ${r} at step ${counts.steps}`); }
    }
  } catch (e) { counts.pageErrors.push(`the walk stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  const logNew = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf-8').slice(logStart) : '';
  const warns = logNew.split('\n').filter((l) => /WARNING|ERROR|Traceback|Exception/.test(l));
  console.log(`seed ${SEED} · ${MINUTES} min · steps ${counts.steps} · actions ${JSON.stringify(counts.actions)}`);
  console.log(`page errors ${counts.pageErrors.length} · console errors ${counts.consoleErrors.length} · 4xx not expected ${counts.client4xx.length} · server 5xx ${counts.server5xx.length} · stuck ${counts.stuck.length} · server warnings ${warns.length} · (expected 4xx ${counts.expected4xx.length})`);
  for (const [n, xs] of [['page', counts.pageErrors], ['console', counts.consoleErrors], ['4xx', counts.client4xx], ['5xx', counts.server5xx], ['stuck', counts.stuck], ['server log', warns]]) for (const x of [...new Set(xs)].slice(0, 6)) console.log(`  ${n}: ${String(x).slice(0, 220)}`);
  process.exit(counts.pageErrors.length + counts.consoleErrors.length + counts.client4xx.length + counts.server5xx.length + counts.stuck.length + warns.length === 0 ? 0 : 1);
})();
