// 6단계 요인 폭포 — first light: barcause opens on the group's bar · rc8's CausePanel asks the server of the WINDOW's data set
// (margin-cause · what-if carry dataset= — rc8 asked the old frame's) · a grade-change layer pressed → the group's layer (its
// NUMBER — the host turns rc8's place back) · a camera chip → the window's own focus · what-if checked → the window's own
// what-if (asked with dataset=) · unchecked → gone · and the 3D's layer click now reaches the group (its setter through the host).
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/barcause_check.cjs <base url>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [], asked = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error' && !/status of 409/.test(m.text())) errors.push(m.text().slice(0, 160)); });
    p.on('response', (r) => { if (/\/(margin-cause|whatif)/.test(r.url())) asked.push({ url: r.url(), status: r.status() }); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await rollToBars(p); // (걸음 2-4: the Bar windows take bars — the roll's bars picked through 넘기기, as a person goes down)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barcause"]');
    const body = p.getByTestId('barcause-body').first(); await body.getByTestId('cause-panel').waitFor({ timeout: 60000 });
    await body.getByTestId('cause-conclusion').waitFor({ timeout: 60000 }).catch(() => {});
    const ds = await body.getAttribute('data-ds');
    const mc = asked.filter((a) => /margin-cause/.test(a.url));
    check(`opens on the roll's first bar (${(await body.getAttribute('data-uid'))?.split('|')[3]}) · the waterfall's answer asked of the window's data set (${mc.length} asked · dataset=${ds} · ${[...new Set(mc.map((a) => a.status))]})`,
      /Bar1\|/.test((await body.getAttribute('data-uid')) ?? '') && mc.length > 0 && mc.every((a) => a.url.includes(`dataset=${ds}`) && a.status === 200) && (await body.getByTestId('cause-conclusion').count()) === 1, mc.slice(0, 2));
    { // 걸음 12 (S6-4 §4): the values in their own column — every '%p' text starts right of every bar
      const g = await body.getByTestId('cause-waterfall').evaluate((svg) => {
        const bars = [...svg.querySelectorAll('rect')].map((r) => r.getBoundingClientRect().right);
        const vals = [...svg.querySelectorAll('text')].filter((t) => /%p$/.test(t.textContent ?? '')).map((t) => t.getBoundingClientRect().left);
        return { barR: Math.max(...bars), valL: Math.min(...vals), n: vals.length, w: Math.round(svg.getBoundingClientRect().width) };
      });
      check(`the waterfall's values right of the bars (bars end ${Math.round(g.barR)} · values start ${Math.round(g.valL)} · ${g.n} values · drawing ${g.w} px)`, g.n > 0 && g.valL > g.barR, g);
    }
    { // 걸음 12 (S6-4 §4): a group whose only factor has its name — once in the what-if line
      const names = await body.getByTestId('whatif').evaluate((w) => [...w.querySelectorAll('label')].map((l) => l.textContent.trim()));
      const dup = names.filter((n, i) => names.indexOf(n) !== i);
      check(`the what-if line: no name twice (${names.length} names · twice: ${dup.join(', ') || 'none'})`, names.length > 3 && dup.length === 0, { names, dup });
    }
    // a bar whose grade changed: its layer buttons → the group's layer
    await p.locator('.core-win:has([data-testid=barcause-body]) .core-win-head').click();
    for (let k = 0; k < 20 && !(await body.getByTestId('cause-drop').count()); k++) { const u = await body.getAttribute('data-uid'); await p.keyboard.press('PageDown'); await p.waitForFunction((x) => document.querySelector('[data-testid=barcause-body]')?.getAttribute('data-uid') !== x, u, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(1200); }
    const drop = body.getByTestId('cause-drop').first();
    const text = (await drop.textContent()) ?? '', n = /^(\d+)층/.exec(text)?.[1];
    await drop.click(); await p.waitForTimeout(800);
    check(`a grade-change layer pressed ("${text}" on ${(await body.getAttribute('data-uid'))?.split('|')[3]}) → the group's layer ${await body.getAttribute('data-layer')}`, n != null && (await body.getAttribute('data-layer')) === n, { text, layer: await body.getAttribute('data-layer') });
    // review S6-5 §3: the waterfall's choices are the group's — a layer-profiles window of the same group sees them (as rc8's Bar
    // screen) · read back by the waterfall itself through the group (its chip · its check)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barprof"]'); await W.arrange(p, 'side'); // (rc5 탭 = 창: a window put behind as a tab is not drawn — the two side by side, as a person reads both)
    const prof = p.getByTestId('barprof-body').first(); await prof.getByTestId('layer-profiles').waitFor({ timeout: 60000 }); await p.waitForTimeout(800);
    check(`a layer-profiles window of the group on the same bar (${(await prof.getAttribute('data-uid'))?.split('|')[3]})`, (await prof.getAttribute('data-uid')) === (await body.getAttribute('data-uid')), null);
    const chip = body.getByTestId('cause-cam').first(); const pos = await chip.getAttribute('data-pos');
    await chip.click(); await p.waitForTimeout(400); const on1 = /\bon\b/.test((await chip.getAttribute('class')) ?? '');
    await chip.click(); await p.waitForTimeout(400); const on2 = /\bon\b/.test((await chip.getAttribute('class')) ?? '');
    check(`a camera chip (${pos}) → the group's focus, read back: on ${on1} → pressed again: ${on2}`, on1 && !on2, { pos, on1, on2 });
    const grp = body.getByTestId('cause-group').first(); await grp.dispatchEvent('click'); await p.waitForTimeout(400);
    { // (U-191 · 그림 문자: the opened group's shape-index factors carry their D glyph — the others none; the key the row's own)
      for (const g of await body.getByTestId('cause-group').all()) { if ((await g.getAttribute('data-open')) === '0') { await g.dispatchEvent('click'); await p.waitForTimeout(200); } }
      const fk = await body.locator('[data-testid=cause-factor]').evaluateAll((l) => l.map((e) => e.dataset.key)), gk = await body.getByTestId('cause-factor-glyph').evaluateAll((l) => l.map((e) => e.dataset.key));
      const SOLID = ['tilt', 'bow', 'twist', 'scale_drift', 'scale_profile', 'zigzag', 'shear_drift', 'anisotropy', 'periodic', 'step', 'kink', 'overlap'];
      const want = fk.filter((k) => SOLID.includes(String(k).replace(/^f_/, '')));
      check(`그림 문자: 요인 폭포 요인 ${fk.length} 가운데 형상 지수 ${want.length} · 그림 ${gk.length} (${gk.join(',')})`, want.length > 0 && JSON.stringify(gk.sort()) === JSON.stringify(want.sort()), { fk, gk }); }
    const fac = body.locator('[data-testid=cause-factor][data-col]').first(); const col = await fac.getAttribute('data-col');
    await fac.dispatchEvent('click'); await p.waitForTimeout(600);
    const focused = await prof.locator('.lp-col.focused').evaluateAll((l) => l.map((x) => x.dataset.testid));
    check(`a factor of the waterfall (column ${col}) → the layer profiles mark it (${focused.join(', ') || 'none'})`, focused.length > 0 && focused.every((x) => x === `profile-${col}` || (col === 't' && /profile-t[xy]/.test(x))), { col, focused });
    // what-if: checked → asked of the window's data set · the group's → the profiles' margin column dashes it · unchecked → gone
    const n0 = asked.length; const g = body.getByTestId('whatif-group').first();
    const wiOf = () => prof.locator('[data-testid^=profile-][data-whatif]').evaluateAll((l) => l.map((x) => x.dataset.whatif));
    await g.check(); await p.waitForFunction(() => !!document.querySelector('[data-testid=whatif-result]'), null, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(500);
    const wi = asked.slice(n0).filter((a) => /whatif/.test(a.url)), on = await wiOf();
    await g.uncheck(); await p.waitForTimeout(800); const off = await wiOf();
    check(`what-if checked → asked with dataset= (${wi.length} · ${wi[0]?.status}) · the profiles' margin column dashes it (${on.filter((x) => x === '1').length}) · unchecked → gone (${off.filter((x) => x === '1').length})`,
      wi.length > 0 && wi.every((a) => a.url.includes(`dataset=${ds}`) && a.status === 200) && on.includes('1') && !off.includes('1'), { wi: wi.slice(0, 1), on, off });
    // the 3D's layer click reaches the group now (Bar3D's setter through the host)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.bar3d"]'); await W.arrange(p, 'side'); // (rc5 탭 = 창: a window put behind as a tab is not drawn — the two side by side, as a person reads both)
    const d3 = p.getByTestId('bar3d-body').first(); await p.waitForFunction(() => { const c = document.querySelector('[data-testid=bar3d-body] canvas'); return !!c && c.width > 10; }, null, { timeout: 60000 }); await p.waitForTimeout(2000);
    const before = await d3.getAttribute('data-layer');
    const cv = await d3.locator('canvas').first().boundingBox(); let after = before;
    for (const fy of [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65]) { await p.mouse.click(cv.x + cv.width / 2, cv.y + cv.height * fy); await p.waitForTimeout(500); after = await d3.getAttribute('data-layer'); if (after != null && after !== before) break; }
    const k3 = await d3.getAttribute('data-k'), uid3 = await d3.getAttribute('data-uid');
    const idx = await p.evaluate(async ([u, d]) => (await (await fetch(`/api/bar?uid=${encodeURIComponent(u)}&ref=datum&mode=all&dataset=${d}`)).json()).layers.layer_idx, [uid3, ds]);
    check(`a layer clicked in the 3D → the group's layer ${before ?? 'none'} → ${after} (its place ${k3} = the bar's own list ${idx.indexOf(Number(after))})`, after != null && after !== before && Number(k3) === idx.indexOf(Number(after)), { before, after, k3 });
    check('no page error · no console error (no 422)', errors.length === 0 && asked.every((a) => a.status < 400), { errors: errors.slice(0, 4), bad: asked.filter((a) => a.status >= 400).slice(0, 2) });
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
