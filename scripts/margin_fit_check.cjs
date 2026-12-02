// 5단계 차례 4 (review S5-9 §2): 마진·Grade windows — four at 1920 · two at 1366, a model and one roll picked: rc8's line over
// the panels not drawn (no "③ 에서" · no server time "n ms") and its bar · B 이하 on the window's head · the ranking's numbers
// and units on one line (a name cut short says itself in the frame's tooltip) · no chart's words past its panel (cut).
// (Four at 1366 too — the narrowest: a factor's name is cut there.)
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/margin_fit_check.cjs <base url>
const { chromium } = require('playwright');
const Win = require('./lib/win.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    for (const [W, H, layout, n] of [[1920, 1080, 'four', 4], [1366, 768, 'two', 2], [1366, 768, 'four', 4]]) {
      const p = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      const row = (l, k) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(k);
      await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
      await row(4, 0).click();
      await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click(`[data-cmd="arrange.${layout === 'four' ? 'tile' : 'side'}"]`); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
      await Win.openN(p, 'rollmargin', n); await p.waitForTimeout(300); // (rc5 #1: one, then 새 창으로 복제)
      await p.getByTestId('margin-body').nth(n - 1).getByTestId('mg-ranking').waitFor({ timeout: 60000 }); await p.waitForTimeout(2000);
      const g = await p.evaluate(() => {
        const out = { wins: 0, scopeShown: 0, ms: 0, wrapped: [], cut: [], heads: [] };
        for (const body of document.querySelectorAll('[data-testid=margin-body]')) {
          out.wins++;
          const sc = body.querySelector('[data-testid=mg-scope]'); if (sc && sc.getClientRects().length) out.scopeShown++;
          if (/\d+\s?ms\b/.test(body.innerText)) out.ms++;
          out.heads.push((body.closest('.core-win')?.querySelector('.core-win-line')?.textContent ?? '').trim());
          for (const td of body.querySelectorAll('[data-testid=mg-ranking] td:not(:first-child)')) {
            const lh = parseFloat(getComputedStyle(td).lineHeight) || 18;
            const r = document.createRange(); r.selectNodeContents(td); const lines = new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
            if (lines > 1 || td.clientHeight > lh * 1.6 + 8) out.wrapped.push(td.textContent);
          }
          for (const t of body.querySelectorAll('.mg-grid svg text')) {
            const panel = t.closest('.panel').getBoundingClientRect(), tr = t.getBoundingClientRect();
            if (tr.width && (tr.right > panel.right + 0.5 || tr.left < panel.left - 0.5)) out.cut.push(t.textContent);
          }
        }
        return out;
      });
      check(`${W} ${layout}: ${g.wins} windows — rc8's line not drawn (${g.scopeShown}) · no server time (${g.ms}) · the head "${g.heads[0]}"`, g.wins === n && g.scopeShown === 0 && g.ms === 0 && g.heads.every((h) => /bar \d+ · B 이하 \d+/.test(h)), g.heads);
      check(`${W} ${layout}: the ranking's numbers and units on one line (${g.wrapped.length} wrapped)`, g.wrapped.length === 0, g.wrapped.slice(0, 6));
      check(`${W} ${layout}: no chart's words past its panel (${g.cut.length} cut)`, g.cut.length === 0, g.cut.slice(0, 6));
      if (layout === 'four') { // a name cut short (…) — the frame's tooltip says it whole
        const cutName = await p.evaluate(() => { for (const td of document.querySelectorAll('[data-testid=margin-body] [data-testid=mg-ranking] td:first-child')) if (td.scrollWidth > td.clientWidth + 1) { const r = td.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, tx: td.textContent }; } return null; });
        if (cutName) {
          await p.mouse.move(cutName.x, cutName.y); await p.waitForTimeout(800);
          const tip = ((await p.locator('.core-tip').textContent().catch(() => '')) ?? '').trim();
          check(`${W} ${layout}: a name cut short — the frame's tooltip says "${tip}"`, tip === cutName.tx.trim(), { tip, tx: cutName.tx });
        } else check(`${W} ${layout}: no factor name cut short (the tooltip not needed)`, true, null);
      }
      await p.context().close();
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
