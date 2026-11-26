// U-133 (review S5-12 §6 · S5-13 §6 ③): the 2판 FP run chart says a dummy roll's layers in the site's numbers — on the
// separate dummy test data (it must be the default data set while this runs): the frame's tooltip while the pointer crosses
// the chart — roll D2 (every bar n 5): no layer said under 6; both: the odd / even said with each layer agrees with its number (the site's parity — odd n included).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/dummy_fprun_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const root = ((await p.locator('[role=treeitem][aria-level="1"]').first().textContent()) ?? '').trim();
    check(`the default data set is the dummy test data ("${root.slice(0, 40)}")`, /더미 시험/.test(root), root);
    const row = (l, text) => p.locator(`[role=treeitem][aria-level="${l}"]`, { hasText: text }).first();
    await row(2, 'DEQ7').locator('.core-fold').click(); await p.waitForTimeout(300);
    await row(3, 'MODEL-Y').locator('.core-fold').click(); await p.waitForTimeout(500);
    for (const [roll, lo] of [['D2', 6], ['D1', 1]]) {
      await row(4, roll).click(); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
      const body = p.getByTestId('fprun-body').last(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(8000);
      const seen = [], pairs = [];
      const cv = body.locator('canvas'); const nc = await cv.count();
      const xs = roll === 'D1' ? [0.01, 0.03, 0.05, 0.07] : [0.1, 0.3, 0.5, 0.7, 0.9]; // (D1: its bar 1 — the plot's left end)
      const plots = []; // (the rows' plots — the head strip and the thin bands are under 100 px)
      for (let ci = 0; ci < nc && plots.length < 2; ci++) { const bx = await cv.nth(ci).boundingBox(); if (bx && bx.height > 100) plots.push(bx); }
      for (const box of plots) for (const fx of xs) for (let fy = 0.2; fy <= 0.8; fy += 0.2) {
        await p.mouse.move(box.x + box.width * fx, box.y + box.height * fy, { steps: 3 }); await p.waitForTimeout(700); // (the frame's tooltip comes after a rest)
        const tip = p.locator('.core-tip'); const tx = (await tip.count()) ? ((await tip.first().textContent({ timeout: 300 }).catch(() => '')) ?? '') : '';
        for (const m of tx.matchAll(/(\d+)\s?층\s*\((홀|짝)\)/g)) { seen.push(Number(m[1])); pairs.push([Number(m[1]), m[2]]); }
      }
      await p.mouse.move(2, 2);
      const min = seen.length ? Math.min(...seen) : null;
      // odd / even said with each layer agrees with the layer's own number — the numbers and the parity are both the site's
      // (an odd n: renumbering without the site's parity would say 6층 (홀))
      const bad = pairs.filter(([k, w]) => (k % 2 === 1) !== (w === '홀'));
      check(`FP run chart · ${roll}: the layers said ${min} … ${seen.length ? Math.max(...seen) : '–'} (${seen.length})${roll === 'D2' ? ' — never under 6 (n 5)' : ''} · odd / even agrees with the number (${pairs.length - bad.length}/${pairs.length})`,
        seen.length > 5 && (roll === 'D2' ? min >= lo : true) && bad.length === 0, { seen: seen.slice(0, 14), bad: bad.slice(0, 5) });
      await p.locator('.core-win', { has: body }).locator('[data-cmd="win.close"]').click().catch(() => {}); await p.waitForTimeout(400);
    }
    { // U-136 걸음 1 (S5_U136_걸음0 §3 · §5 #3): roll D2 — 더미 층 보임 on (the chart's quick menu): each bar's 5 dummy layers in
      // its own columns (the answer's x = without + 5 × bars) · hollow points drawn · the tooltip over one says 더미 k층 ·
      // 더미(추정) alone on data with only the site's: a note says none (the chart as without)
      const runs = [];
      p.on('response', async (r) => { if (/\/fp-run\?/.test(r.url()) && !/x0=/.test(r.url())) { try { runs.push({ url: r.url(), d: await r.json() }); } catch { /* (aborted) */ } } });
      await row(4, 'D2').click(); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
      const body = p.getByTestId('fprun-body').last(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(6000);
      const plot = async () => { const cv = body.locator('canvas'); for (let i = 0; i < await cv.count(); i++) { const bx = await cv.nth(i).boundingBox(); if (bx && bx.height > 100) return { i, bx }; } return null; };
      const flag = async (key) => {
        const pl = await plot(); await p.mouse.click(pl.bx.x + pl.bx.width * 0.5, pl.bx.y + pl.bx.height * 0.5, { button: 'right' }); await p.waitForTimeout(400);
        const it = p.locator(`[data-testid=quick-menu] [data-cmd="opt.fprun.${key}"]`); const n = await it.count();
        if (n) await it.first().click(); else await p.keyboard.press('Escape');
        await p.waitForTimeout(7000); return n;
      };
      const dummiesDrawn = async () => { const pl = await plot(); return Number((await body.locator('canvas').nth(pl.i).getAttribute('data-dummies')) ?? 0); };
      const before = await dummiesDrawn();
      const hasRow = await flag('dummyRec');
      const onR = runs.filter((x) => /dummy=rec/.test(x.url)).pop(), on = onR?.d, drawn = await dummiesDrawn();
      const off = onR ? await p.evaluate((u) => fetch(u, { cache: 'no-store' }).then((r) => r.json()), onR.url.replace(/&dummy=rec/, '')) : null; // (the same question without — a 304 has no body)
      const nb = on ? on.bars.length : 0, nd = on ? on.bars.filter((b) => b.dn === 5).length : 0;
      check(`U-136: 더미 층 보임 (the quick menu's row ${hasRow}) → each bar's 5 dummy columns (${nd}/${nb} · x ${off?.x} → ${on?.x}) · hollow points drawn (${before} → ${drawn})`,
        hasRow > 0 && off && on && nd === nb && nb > 0 && on.x === off.x + 5 * nb && before === 0 && drawn > 0, { hasRow, offX: off?.x, onX: on?.x, nd, nb, before, drawn });
      // the tooltip over the first bar's dummy columns (the plot's left end)
      let tipT = '';
      const pl = await plot(); const bx0 = JSON.parse((await body.locator('canvas').nth(pl.i).getAttribute('data-bar-x')) ?? '[]')[1]?.[1] ?? 0; // (the second bar's product start — its dummies just left of it)
      for (const fy of [0.2, 0.35, 0.5, 0.65, 0.8]) {
        await p.mouse.move(pl.bx.x + bx0 - 4, pl.bx.y + pl.bx.height * fy, { steps: 2 }); await p.waitForTimeout(700);
        tipT = ((await p.locator('.core-tip').first().textContent({ timeout: 300 }).catch(() => '')) ?? '');
        if (/더미 \d+층/.test(tipT)) break;
      }
      check(`U-136: the tooltip over a dummy column says so ("${tipT.replace(/\s+/g, ' ').slice(0, 50)}")`, /더미 [1-5]층/.test(tipT), tipT.slice(0, 120));
      await p.mouse.move(2, 2);
      await flag('dummyRec'); await flag('dummyEst');
      const est = runs.filter((x) => /dummy=est/.test(x.url)).pop()?.d;
      const notes = ((await p.locator('.core-win', { has: body }).textContent()) ?? '');
      check(`U-136: 더미(추정) alone, none estimated here → as without (x ${est?.x}) and a note says so`, est && off && est.x === off.x && /추정한 더미가 있는 bar 가 없음/.test(notes) && (await dummiesDrawn()) === 0, { estX: est?.x, note: /추정한/.test(notes) });
      await flag('dummyEst');
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
