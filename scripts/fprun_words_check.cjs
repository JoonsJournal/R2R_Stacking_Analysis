// Stage 4 step 13 (ARCH_05 6.11 — the window's words from term keys): with the terms' probe (`?terms=probe` — every word
// from a key comes wrapped in ⟦ ⟧), the FP 연속 차트 window's words on screen — its frame (head · tool row · notes), its body
// (the DOM: row names · ranges · summary names), the tooltip over the drawing, the quick menu (and a value list), the
// detail pane's option and result tabs, the [?] dialog, the kind's ribbon tab — are listed where Hangul is not inside ⟦ ⟧
// (text, data-tip, aria-label). Data (names of rolls · bars · equipment) has no Hangul in the synthetic set. The canvas's
// own text is not read here (drawn) — its words are counted by the measuring script.
// Usage: NODE_PATH=frontend/node_modules node scripts/fprun_words_check.cjs <base url>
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
    await p.goto(`${BASE}/?shell=v07&terms=probe`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] });
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const w = p.locator('[data-testid=fprun-body]').first();
    await w.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(2000);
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
            if (bare(tx) && !(el.children.length && [...el.children].some((c) => (c.textContent ?? '') && !bare(c.textContent)))) out.push(`text: ${tx.trim().slice(0, 60)}`);
          }
          for (const el of root.querySelectorAll('[data-tip],[aria-label],[data-tip-one],[data-tip-off],[title]')) { // (S4-60: a body's title becomes the frame's tooltip)
            for (const a of ['data-tip', 'aria-label', 'data-tip-one', 'data-tip-off', 'title']) { const v = el.getAttribute(a); if (v && bare(v)) out.push(`${a}: ${v.slice(0, 60)}`); }
          }
        }
        return out;
      }, sel);
      for (const x of got) found.set(`${where} · ${x}`, (found.get(`${where} · ${x}`) ?? 0) + 1);
    };
    const winSel = '.core-win:has([data-testid=fprun-body])';
    const plot = await w.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5); await p.waitForTimeout(800); // (a point — the notes)
    await scan('window', winSel);
    await p.mouse.move(plot.x + plot.width * 0.45, plot.y + plot.height * 0.5); await p.mouse.move(plot.x + plot.width * 0.46, plot.y + plot.height * 0.5); await p.waitForTimeout(900);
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
    await p.click('.core-ribbon-tabs [data-tab="win.fprun"]'); await p.waitForTimeout(300);
    await scan('kind tab', '.core-ribbon');
    // (the diagnosis's conclusion is a sentence the server writes — no key to give: counted apart, named in the report)
    const verdict = ((await p.locator(`${winSel} .core-win-line`).first().textContent().catch(() => '')) ?? '').trim();
    const server = [...found.keys()].filter((k) => verdict && k.endsWith(verdict.slice(0, 60)));
    for (const k of server) found.delete(k);
    check(`the server's sentence apart (the diagnosis's conclusion — ${server.length} places: ${[...new Set(server.map((k) => k.split(' · ')[0]))].join(' · ')})`, true, server);
    const list = [...new Set([...found.keys()].map((k) => k.replace(/Bar\d+/g, 'Bar#').replace(/[-+]?\d+(\.\d+)?/g, '#').replace(/\((작음|큼|등급 한 칸|넉넉)\)/g, '(…)').replace(/(세로|가로) 밀림/g, '… 밀림')))];
    check(`every word of the window from a key (${list.length} not)`, list.length === 0, list.slice(0, 40));
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got, null, 1).slice(0, 4000)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
