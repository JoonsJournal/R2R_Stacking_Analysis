// 5단계 차례 4 걸음 13 (ARCH_05 6.11 — as matrix_words_check): with the terms' probe (`?terms=probe`), 풀링 추세 and
// 마진·Grade (two rolls picked — the what-if asked) — the windows and their [?] · the kinds' ribbon tab — listed where Hangul is
// not inside ⟦ ⟧. Usage: NODE_PATH=frontend/node_modules node scripts/order4_words_check.cjs <base url>
const { chromium } = require('playwright');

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
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollpooled"]'); await p.click('.core-ribbon [data-cmd="open.rollmargin"]');
    await p.getByTestId('pooled-body').locator('.recharts-surface').first().waitFor({ timeout: 60000 });
    await p.getByTestId('margin-body').locator('.mg-grid').waitFor({ timeout: 60000 });
    await p.locator('.core-win', { has: p.getByTestId('margin-body') }).locator('.core-win-tools [data-cmd="margin.whatif"]').click(); await p.waitForTimeout(6000);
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
    for (const [kind, sel] of [['rollpooled', 'pooled-body'], ['rollmargin', 'margin-body']]) {
      const winSel = `.core-win:has([data-testid=${sel}])`;
      await scan(`${kind} · window`, winSel);
      await p.locator(`${winSel} [data-cmd="win.help"]`).first().click(); await p.waitForTimeout(400);
      await scan(`${kind} · [?]`, '[data-testid=win-help]');
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      await p.click(`.core-ribbon-tabs [data-tab="win.${kind}"]`).catch(() => {}); await p.waitForTimeout(300);
      await scan(`${kind} · kind tab`, '.core-ribbon');
    }
    const list = [...new Set([...found.keys()].map((k) => k.replace(/Bar\d+/g, 'Bar#').replace(/[-+]?\d+(\.\d+)?/g, '#').replace(/\((작음|큼|등급 한 칸|넉넉)\)/g, '(…)').replace(/(세로|가로) 밀림/g, '… 밀림')))];
    check(`every word of the window from a key (${list.length} not)`, list.length === 0, list.slice(0, 40));
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got, null, 1).slice(0, 4000)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
