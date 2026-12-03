// 5단계 차례 2 걸음 13 (ARCH_05 6.11 — as fpchart_words_check): with the terms' probe (`?terms=probe`), ③ cards' windows
// (롤 요약 · 프로파일 비교 · 롤 비교 — two rolls picked) — the windows, the tooltip over 프로파일 비교, the quick menu, the detail
// pane's tabs, the [?] dialog, the kinds' ribbon tab — listed where Hangul is not inside ⟦ ⟧.
// Usage: NODE_PATH=frontend/node_modules node scripts/cards_words_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const found = new Map();
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&terms=probe&unfinished=1`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] });
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]'); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    for (const id of ['rollsum', 'rollcmp', 'rollstats']) { await p.click(`.core-ribbon [data-cmd="open.${id}"]`); await p.waitForTimeout(400); }
    const w = p.getByTestId('rollcmp-body'); // (rc5 #4: 프로파일 비교's 2판 body)
    await p.getByTestId('cards-body-sum').getByTestId('roll-summary').waitFor({ timeout: 30000 }); await w.locator('[data-testid=rollcmp-svg]').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    const scan = async (where, sel) => {
      const got = await p.evaluate((s) => {
        const out = [];
        const bare = (x) => { let y = x, z; do { z = y; y = y.replace(/⟦[^⟦⟧]*⟧/g, ''); } while (y !== z); return /[가-힣]/.test(y); }; // (nested ⟦ ⟦ ⟧ ⟧ — a word in a word)
        for (const root of document.querySelectorAll(s)) {
          const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
          let n;
          // a word may be split over nodes inside one ⟦ ⟧ — judge each element's whole text once
          const seen = new Set();
          while ((n = tw.nextNode())) {
            const el = n.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
            const tx = el.textContent ?? '';
            // (rc5: DetailRows cuts a value at its marks (S4-15) — one term's ⟦ … ⟧ over sibling lines; an ancestor up to three
            //  above whose whole text has every Hangul inside ⟦ ⟧ says the pieces are one term's)
            let whole = false; for (let a = el.parentElement, k = 0; a && k < 3; a = a.parentElement, k++) if (/[가-힣]/.test(a.textContent ?? '') && !bare(a.textContent ?? '')) { whole = true; break; }
            if (bare(tx) && !whole && !(el.children.length && [...el.children].some((c) => (c.textContent ?? '') && !bare(c.textContent)))) out.push(`text: ${tx.trim().slice(0, 60)}`);
          }
          for (const el of root.querySelectorAll('[data-tip],[aria-label],[data-tip-one],[data-tip-off],[title]')) { // (S4-60: a body's title becomes the frame's tooltip)
            for (const a of ['data-tip', 'aria-label', 'data-tip-one', 'data-tip-off', 'title']) { const v = el.getAttribute(a); if (v && bare(v)) out.push(`${a}: ${v.slice(0, 60)}`); }
          }
        }
        return out;
      }, sel);
      for (const x of got) found.set(`${where} · ${x}`, (found.get(`${where} · ${x}`) ?? 0) + 1);
    };
    const winSel = '.core-win:has(.baro-cards-body), .core-win:has([data-testid=rollcmp-body])'; // (rc5 #4: 프로파일 비교's 2판 body)
    const plot = await w.locator('[data-testid=rollcmp-svg]').first().boundingBox(); // (rc5 #4: the 2판 drawing)
    await scan('window', winSel);
    await p.mouse.move(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5); await p.mouse.move(plot.x + plot.width * 0.42, plot.y + plot.height * 0.5); await p.waitForTimeout(900);
    await scan('tooltip', '.core-tip');
    await p.mouse.click(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5, { button: 'right' }); await p.waitForTimeout(400);
    const parent = p.locator('[data-testid=quick-menu] [aria-haspopup=menu]').first();
    if (await parent.count()) { await parent.hover(); await p.waitForTimeout(300); }
    await scan('quick menu', '[data-testid=quick-menu]');
    await (await menuLine(p, 'win.options')).click(); await p.waitForTimeout(500);
    await scan('detail · options', '[data-testid=detail]');
    await p.locator('[data-testid=detail] [data-tab=result]').click(); await p.waitForTimeout(400);
    await scan('detail · result', '[data-testid=detail]');
    await p.locator(`${winSel} [data-cmd="win.help"]`).first().click(); await p.waitForTimeout(400);
    await scan('[?]', '[data-testid=win-help]');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.locator('.core-win:has([data-testid=rollcmp-body]) .core-win-head').first().click(); await p.waitForTimeout(300); // (its kind tab shows while it is in use)
    await p.click('.core-ribbon-tabs [data-tab="win.rollcmp"]'); await p.waitForTimeout(300);
    await scan('kind tab', '.core-ribbon');
    // (롤 요약's one line is the server's sentence (roll-conclusion — its chips) — no key to give yet: counted apart, named)
    const server = await p.evaluate(() => [...document.querySelectorAll('[data-testid=roll-conclusion] *')].map((e) => (e.textContent ?? '').trim()).filter(Boolean));
    const fromServer = [...found.keys()].filter((k) => server.some((x) => x && k.includes(x.slice(0, 20).replace(/\d+(\.\d+)?/g, ''))));
    for (const k of [...found.keys()]) {
      let body = k.split(' · text: ')[1] ?? '';
      if (!body) continue;
      let z; do { z = body; body = body.replace(/⟦[^⟦⟧]*⟧/g, ''); } while (body !== z); // (the keyed parts out)
      for (const x of server) body = body.split(x).join(''); // (the server's chips out)
      body = body.trim(); if (body && server.some((x) => x.startsWith(body))) body = ''; // (a chip cut at the probe's 60 characters)
      if (!/[가-힣]/.test(body)) found.delete(k);
    }
    check(`the server's sentence apart (롤 요약's one line — ${server.length} chips)`, true, fromServer);
    const list = [...new Set([...found.keys()].map((k) => k.replace(/Bar\d+/g, 'Bar#').replace(/[-+]?\d+(\.\d+)?/g, '#').replace(/\((작음|큼|등급 한 칸|넉넉)\)/g, '(…)').replace(/(세로|가로) 밀림/g, '… 밀림')))];
    check(`every word of the window from a key (${list.length} not)`, list.length === 0, list.slice(0, 40));
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got, null, 1).slice(0, 4000)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
