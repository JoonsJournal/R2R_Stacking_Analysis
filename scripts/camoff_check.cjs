// 6단계 (review S6-10 · S6-12 — the switched-off camera bar): on a server whose data set is a small seed set with a bar whose
// camera was off (the source's cam_off — 'rc5-집-작은시드': SEQ5 · R-011 · Bar2 · FP2 off), every Bar 분석 window opens on that
// bar and draws without a page or console error, the app's answer saying which camera is off; the layer detail's drawing and
// FP 모두 name it ('FP2 OFF'). The bar is found from the app's own answers (none hard-coded but the data set).
// Headless Chrome against a built app on that server. Usage: NODE_PATH=frontend/node_modules node scripts/camoff_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const KINDS = ['bar3d', 'barindex', 'barlayer', 'barconcl', 'barcause', 'barprof', 'baroverlap', 'barfpall', 'fpchart'];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    // the bar with an off camera, from the app's answers
    const pg = await (await b.newContext()).newPage(); await pg.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    const found = await pg.evaluate(async () => {
      const j = async (p) => (await fetch(`/api${p}`)).json();
      const ds = (await j('/datasets'))[0].id;
      for (const e of await j(`/equipments?dataset=${ds}`)) {
        for (const x of (await j(`/equipments/${encodeURIComponent(e.equip_id)}/bars?dataset=${ds}`)).bars) {
          const d = await j(`/bar?uid=${encodeURIComponent(x.uid)}&ref=datum&mode=all&dataset=${ds}`);
          const off = (d.nominal?.cameras?.points ?? []).filter((q) => q.off).map((q) => q.channel);
          if (off.length) return { ds, eq: e.equip_id, uid: x.uid, off };
        }
      }
      return null;
    });
    await pg.context().close();
    check(`a bar with an off camera in this data set (${found ? `${found.uid} · ${found.off.join(', ')} off` : 'none'})`, !!found, found);
    if (!found) throw new Error('no off-camera bar');
    const barNo = /\|Bar(\d+)\|/.exec(found.uid)?.[1];
    for (const kind of KINDS) {
      const errors = [];
      const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      p.on('console', (m) => { if (m.type() === 'error' && !/status of 409/.test(m.text())) errors.push(m.text().slice(0, 160)); });
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      // the tree: the equipment → its first model → the roll holding the bar → the bar
      const eqRow = p.locator('[role=treeitem][aria-level="2"]', { hasText: found.eq }).first();
      await eqRow.locator('.core-fold').click(); await p.waitForTimeout(500);
      const lv3 = p.locator('[role=treeitem][aria-level="3"]');
      for (let i = 0; i < await lv3.count(); i++) { const f = lv3.nth(i).locator('.core-fold'); if (await f.count()) { await f.click(); await p.waitForTimeout(300); } }
      const lv4 = p.locator('[role=treeitem][aria-level="4"]');
      let barRow = null;
      for (let i = 0; i < await lv4.count() && !barRow; i++) {
        const f = lv4.nth(i).locator('.core-fold'); if (await f.count()) { await f.click(); await p.waitForTimeout(400); }
        const cand = p.locator('[role=treeitem][aria-level="5"]', { hasText: new RegExp(`^\\s*Bar ${barNo}\\b`) });
        for (let k = 0; k < await cand.count(); k++) { if ((await cand.nth(k).getAttribute('data-key') ?? '').includes(found.uid) || (await cand.count()) === 1) { barRow = cand.nth(k); break; } }
        if (!barRow && (await f.count())) { await f.click(); await p.waitForTimeout(200); }
      }
      if (!barRow) { check(`${kind}: the bar's row in the tree`, false, null); await p.context().close(); continue; }
      await barRow.click(); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click(`.core-ribbon [data-cmd="open.${kind}"]`);
      const body = p.locator(`[data-testid=${kind}-body]`).first();
      await body.waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(4000);
      const uid = await body.getAttribute('data-uid').catch(() => null);
      const txt = ((await body.textContent().catch(() => '')) ?? '');
      const broke = /오류|실패|Error/.test(txt) && !/오류 없음/.test(txt);
      let extra = '', extraOk = true;
      if (kind === 'barlayer') { // a layer chosen (the group's — from a 3D of the same group) → the drawing names the off camera
        await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.bar3d"]');
        const d3 = p.getByTestId('bar3d-body').first(); await p.waitForFunction(() => { const c = document.querySelector('[data-testid=bar3d-body] canvas'); return !!c && c.width > 10; }, null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(2000);
        const cv = await d3.locator('canvas').first().boundingBox();
        for (const fy of [0.5, 0.45, 0.55, 0.4, 0.6]) { await p.mouse.click(cv.x + cv.width / 2, cv.y + cv.height * fy); await p.waitForTimeout(600); if (await body.getAttribute('data-layer')) break; }
        const dr = ((await body.getByTestId('ld-drawing').first().textContent().catch(() => '')) ?? '');
        extraOk = found.off.every((c) => dr.includes(`${c} OFF`)); extra = ` · layer ${await body.getAttribute('data-layer')}: the drawing says ${found.off.map((c) => `'${c} OFF'`).join(' ')} ${extraOk}`;
      }
      if (kind === 'barfpall') { extraOk = found.off.every((c) => new RegExp(`${c}[^]{0,40}OFF|OFF[^]{0,10}${c}`).test(txt)); extra = ` · names ${found.off.join(', ')} OFF ${extraOk}`; }
      check(`${kind}: opens on ${uid?.split('|')[3] ?? '?'} (the off-camera bar) · draws (${txt.length} chars${broke ? ' — an error said' : ''}) · no page / console error (${errors.length})${extra}`,
        uid === found.uid && txt.length > 20 && !broke && errors.length === 0 && extraOk, { uid, errors: errors.slice(0, 3), head: txt.slice(0, 120) });
      await p.context().close();
    }
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
