// G5 조건 ④ (REVIEW_G5 §1): each 2판 window kind on the large data set (the default — rc8-c874c, 874 rolls · 27,749 bars),
// dark theme: from the ribbon press to its first picture (a canvas drawn or an SVG with marks, and no waiting line — rc8's
// [role=status] · job progress · the frame's 'wait' line). Two opens per kind: the first (the server may compute) and the
// second (its answers kept). A model and two rolls picked first (the windows that take bars draw the first roll's first bar).
// BAR=1 (the Bar analysis kinds — G6 §2): one roll picked (≤ 100 bars — more and a Bar window only says '100개까지'), and a
// third time: PageDown (the group's next bar) to the next picture (the window head changes, then drawn as above).
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/open_time_check.cjs <base url> [kind …]
const { chromium } = require('playwright');

const BASE = process.argv[2];
const KINDS = process.argv.slice(3).length ? process.argv.slice(3)
  : ['fprun', 'rollsum', 'rollcmp', 'rollstats', 'rollmatrix', 'rollpooled', 'rollmargin', 'rollchain', 'rolltrend', 'rolldiag', 'rolldatum', 'rollheat', 'rollanim', 'fpchart']; // (the FP chart last — it takes a bar: one picked before it)
const LIMIT_MS = Number(process.env.LIMIT_MS ?? 120000);
const BAR = process.env.BAR === '1';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const rows = [];
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    p.on('console', (m) => { if (m.type() === 'error' && !(BAR && /status of 409/.test(m.text()))) errors.push(`console: ${m.text().slice(0, 160)}`); }); // (BAR: the browser's own line for a refused bar's 409 — counted below)
    let refused = 0; // (BAR: a bar the server refuses — too few layers · '-미완' — answers 409 on its bar paths, as scenario_walk expects)
    p.on('response', (r) => {
      if (r.status() < 400) return;
      const u = r.url().replace(BASE, '');
      if (BAR && r.status() === 409 && /^\/api\/(bar\?|bars\/u\/)/.test(u)) { refused += 1; return; }
      errors.push(`${r.status()} ${r.request().method()} ${u.slice(0, 160)}`);
    });
    let inflight = 0;
    p.on('request', (r) => { if (r.url().includes('/api/')) inflight += 1; });
    const done = (r) => { if (r.url().includes('/api/')) inflight -= 1; };
    p.on('requestfinished', done); p.on('requestfailed', done);
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') { await p.click('[data-cmd="theme"]'); await p.waitForTimeout(600); }
    const ds = await p.locator('[role=treeitem][aria-level="1"]').first().textContent();
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); if (!BAR) await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(500);
    const tabs = await p.locator('.core-ribbon-tabs [data-tab]').evaluateAll((l) => l.map((e) => e.getAttribute('data-tab')));
    const openOnce = async (kind) => {
      while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); }
      let btn = null;
      for (const tb of ['tab.roll', 'tab.bar', ...tabs]) { await p.click(`.core-ribbon-tabs [data-tab="${tb}"]`); const x = p.locator(`.core-ribbon [data-cmd="open.${kind}"]`); if (await x.count()) { btn = x.first(); break; } }
      if (!btn) return null;
      await p.mouse.move(2, 2);
      const t0 = Date.now();
      await btn.click();
      const ok = await p.waitForFunction(drawn, null, { timeout: LIMIT_MS, polling: 50 }).then(() => true).catch(() => false);
      if (!ok) console.log(`  (${kind} not drawn: ${JSON.stringify(await p.evaluate(() => { const w = document.querySelector('.core-win'); return { head: (w?.querySelector('.core-win-head')?.textContent ?? '').slice(0, 80), body: (w?.querySelector('.core-win-body')?.textContent ?? '').slice(0, 120), wins: document.querySelectorAll('.core-win').length }; }))})`);
      return ok ? Date.now() - t0 : -1;
    };
    const drawn = () => {
        const w = document.querySelector('.core-win .core-win-body'); if (!w) return false;
        if (w.querySelector('[role=status], [data-testid=job-progress]')) return false;
        if (document.querySelector('.core-win [data-tone="wait"]')) return false;
        const cv = [...w.querySelectorAll('canvas')].some((c) => c.width > 10 && c.height > 10);
        const svg = [...w.querySelectorAll('svg')].some((s) => s.querySelectorAll('circle, path, rect, line, polyline').length > 5);
        const text = (w.innerText ?? '').trim().length > 40; // (words drawn — the summary · the diagnosis · the FP chart's head and scales; no waiting line, above)
        return cv || svg || text;
    };
    const pageNext = async () => { // (the window open and drawn: PageDown to the group's next bar)
      const head = () => p.evaluate(() => document.querySelector('.core-win .core-win-head')?.textContent ?? '');
      const h0 = await head();
      await p.locator('.core-win .core-win-head').first().click(); await p.waitForTimeout(200);
      let t0 = 0, ok = false, h = h0;
      for (let i = 0; i < 4; i++) { // (a refused bar — '-미완' — is passed: PageDown again, the time is the last press's)
        t0 = Date.now();
        await p.keyboard.press('PageDown');
        ok = await p.waitForFunction((x) => (document.querySelector('.core-win .core-win-head')?.textContent ?? '') !== x, h, { timeout: 10000, polling: 20 })
          .then(() => p.waitForFunction(drawn, null, { timeout: LIMIT_MS, polling: 20 })).then(() => true).catch(() => false);
        while (ok && inflight > 0 && Date.now() - t0 < LIMIT_MS) await p.waitForTimeout(10); // (the new bar's answers in, not the last picture still shown)
        if (ok) ok = await p.waitForFunction(drawn, null, { timeout: LIMIT_MS, polling: 20 }).then(() => true).catch(() => false);
        h = await head();
        if (!/미완/.test(h)) break;
        await p.waitForTimeout(300);
      }
      if (!ok) console.log(`  (PageDown: the head stayed '${h0.slice(0, 60)}')`);
      return ok ? Date.now() - t0 : -1;
    };
    for (const kind of KINDS) {
      if (kind === 'fpchart' && !BAR) { // (one bar: a bar of a third roll — a bar inside the picked rolls only moves the current one)
        await row(4, 2).locator('.core-fold').click(); await p.waitForTimeout(1000);
        const third = p.locator('[role=treeitem][aria-level="5"]').first(); await third.click(); await p.waitForTimeout(500);
      }
      const first = await openOnce(kind); await p.waitForTimeout(500);
      const second = first == null ? null : await openOnce(kind);
      const next = BAR && second != null && second >= 0 ? await pageNext() : null;
      const head = BAR ? (await p.evaluate(() => document.querySelector('.core-win .core-win-head')?.textContent ?? '')).slice(0, 50) : '';
      rows.push({ kind, first, second, next });
      const ms = (v) => (v == null ? '' : v < 0 ? `> ${LIMIT_MS} ms` : `${v} ms`);
      console.log(`${kind}\t${first == null ? 'no button' : ms(first)}\t${ms(second)}${BAR ? `\t${ms(next)}\t${head}` : ''}`);
    }
    console.log(`data set: ${(ds ?? '').trim().slice(0, 60)}${BAR ? ` · refused bars passed (409 on bar paths): ${refused}` : ''}`);
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  console.log(`errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 5))}` : ''}`);
  process.exit(rows.length === KINDS.length && rows.every((r) => r.first != null && r.first >= 0 && (r.next == null || r.next >= 0)) && errors.length === 0 ? 0 : 1);
})();
