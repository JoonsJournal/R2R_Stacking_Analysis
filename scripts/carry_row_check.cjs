// 잇기 대조표 R3 (U-181 §2-2): a roll matrix row marked by the phenomenon shown (겹치기 '현상' · its ●) — pressed: that meaning
// is carried to the cause analysis opened next on its equipment (the family · its evidence tab · that roll), as a map cell's.
// The ● rows are read off the row heads' canvas (the mark's orange). Big copy: EQ=EQ001 MODEL=CM03 (a settle roll) — the phenomenon with a
// marked roll there is found from /eqview/rollmarks. Usage: [EQ= MODEL=] node scripts/carry_row_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], EQ = process.env.EQ || 'EQ001', MODEL = process.env.MODEL || 'CM03';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    const ph = await p.evaluate(async ([eq, m]) => {
      const ds = await (await fetch('/api/datasets')).json(); const d = (ds.find((x) => x.default) ?? ds[0]).id;
      for (const k of ['settle', 'radius', 'sway', 'cam_noise', 'jig']) {
        const a = await (await fetch(`/api/eqview/rollmarks?ph=${k}&eqs=${eq}&dataset=${d}`)).json();
        if ((a.rolls ?? []).some((r) => r.eq === eq && r.product === m && r.state === 'hit')) return k;
      }
      return null;
    }, [EQ, MODEL]);
    if (!ph) throw new Error(`no phenomenon with a marked roll on ${EQ}|${MODEL}`);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    const e2 = p.locator('[role=treeitem][aria-level="2"]').first();
    if ((await e2.getAttribute('aria-expanded')) === 'false') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: MODEL }).first().click(); await p.waitForTimeout(600);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.rollmatrix"]').first().click();
    const body = p.getByTestId('matrix-body').first(), head = body.locator('[data-testid=mx-head]');
    await head.waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
    const hb = await head.boundingBox();
    await p.mouse.click(hb.x + 20, hb.y + 8, { button: 'right' }); await p.waitForTimeout(400);
    await p.locator('[data-testid=quick-menu] [data-cmd="win.options"]').first().dispatchEvent('click'); await p.waitForTimeout(500);
    await p.locator('[data-opt="overlay.ph"]').first().click(); await p.waitForTimeout(400);
    await p.locator(`[data-opt="markPh.${ph}"]`).first().click().catch(() => {}); await p.waitForTimeout(400);
    await p.waitForFunction(() => Number(document.querySelector('[data-testid=matrix-body] [data-testid=mx-head]')?.dataset.marks ?? 0) > 0, null, { timeout: 90000 });
    await p.waitForTimeout(800);
    // (the ● rows: the mark's orange on the head canvas — a row band with enough of those pixels)
    const rows = await head.evaluate((c) => {
      const cv = c, ctx = cv.getContext('2d'), W2 = cv.width, H2 = cv.height, d = ctx.getImageData(0, 0, W2, H2).data, out = [];
      const ratio = cv.height / cv.getBoundingClientRect().height;
      for (let y = 0; y < H2; y++) { let n = 0; for (let x = Math.floor(W2 * 0.5); x < W2; x++) { const i = (y * W2 + x) * 4; if (d[i] > 170 && d[i + 1] > 40 && d[i + 1] < 100 && d[i + 2] < 50) n++; } if (n >= 2) out.push(y / ratio); }
      return out;
    });
    if (!rows.length) throw new Error('no ● found on the row heads');
    const y = rows[Math.floor(rows.length / 2)];
    await p.mouse.click(hb.x + 30, hb.y + y); await p.waitForTimeout(600);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    const car = p.getByTestId('cause-carried').first(); await car.waitFor({ timeout: 60000 }).catch(() => {});
    const fam = await car.getAttribute('data-fam').catch(() => null), rolls = await car.getAttribute('data-rolls').catch(() => null);
    check(`R3: a ● row (${ph}) pressed → 원인 분석 carried: family ${fam} · rolls ${rolls}`, fam === ph && !!rolls && rolls.split(',').length === 1, { ph, fam, rolls });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 1 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
