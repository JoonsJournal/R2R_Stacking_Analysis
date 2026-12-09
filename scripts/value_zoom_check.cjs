// 차트 조작 대조표의 남은 것(검토 S7-152a §1-2): the value axis' zone — the zoom key + wheel over a chart's left edge zooms its values ·
// Home brings both axes back. 롤 경향 · Datum 줄 · 품질 사슬 (일부 → 됨) · 롤 비교 · 풀링 추세 (빠짐 → 됨 — cardZoom) · 설비 타임라인
// (빠짐 → 됨: the zoom key + wheel zooms the time · a drag moves it · Home the whole time).
// Usage: node scripts/value_zoom_check.cjs <base>   (the first equipment's first model)
const { chromium } = require('playwright');
const T = { rolltrend: '[data-testid=rt-row-Tx]', rolldatum: '[data-testid=datum-rows] svg.datum-spark[height]:not([height="22"])', rollchain: '[data-testid=chain-svg]', rollstats: '[data-testid=roll-stats-nav]', rollpooled: '[data-testid=pooled-nav]' };
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, got) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` — got ${JSON.stringify(got).slice(0, 200)}`}`); };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    for (const kind of Object.keys(T)) {
      const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage(); p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
      await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
      if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await row(3, 0).click(); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator(`.core-ribbon [data-cmd="open.${kind}"]`).first().click();
      const el = p.locator(T[kind]).first(); await el.waitFor({ timeout: 90000 }); await p.waitForTimeout(2000);
      const sig = async () => (kind === 'rollstats' || kind === 'rollpooled' ? el.getAttribute('data-vz') : el.evaluate((e) => [...e.querySelectorAll('text,rect,line,path,circle')].slice(0, 400).map((x) => x.textContent || x.getAttribute('y') || x.getAttribute('y1') || x.getAttribute('cy') || '').join('|')));
      const bb = await el.boundingBox();
      const s0 = await sig();
      await p.mouse.move(bb.x + 12, bb.y + bb.height / 2); await p.keyboard.down(MOD); await p.mouse.wheel(0, -300); await p.keyboard.up(MOD); await p.waitForTimeout(600);
      const s1 = await sig();
      await p.mouse.click(bb.x + 6, bb.y + 4); await p.keyboard.press('Home'); await p.waitForTimeout(600);
      const s2 = await sig();
      check(`${kind}: ${MOD} + wheel on the value axis' zone zooms the values (${s0 !== s1}) · Home back (${s2 === s0})`, s0 !== s1 && s2 === s0, { kind });
      await p.context().close();
    }
    { // 설비 타임라인: zoom → drag moves the time across → Home back to the whole
      const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage(); p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
      await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
      if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
      await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqtimeline"]').first().click();
      const tl = p.locator('[data-testid=timeline]').first(); await tl.waitFor({ timeout: 90000 }); await p.waitForTimeout(1500);
      const bb = await tl.boundingBox(), st = () => tl.evaluate((e) => ({ z: Number(e.dataset.zoom), left: Math.round(e.scrollLeft) }));
      await p.mouse.move(bb.x + bb.width * 0.6, bb.y + 40); await p.keyboard.down(MOD); for (let i = 0; i < 4; i++) await p.mouse.wheel(0, -200); await p.keyboard.up(MOD); await p.waitForTimeout(500);
      const a = await st();
      await p.mouse.move(bb.x + bb.width * 0.6, bb.y + 40); await p.mouse.down(); await p.mouse.move(bb.x + bb.width * 0.6 - 200, bb.y + 42, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
      const d = await st();
      await p.keyboard.press('Home'); await p.waitForTimeout(500);
      const h = await st();
      check(`eqtimeline: zoom ${a.z.toFixed(2)} · drag 200 px → scroll ${a.left} → ${d.left} · Home → zoom ${h.z} · scroll ${h.left}`, a.z > 1 && d.left > a.left + 100 && h.z === 1 && h.left === 0, { a, d, h });
      await p.context().close(); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 6 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
