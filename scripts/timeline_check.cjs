// 7단계 차례 3 걸음 2 (S7_차례3_걸음0_타임라인 §3 · 검토 S7-33 §2): 설비 타임라인 in a 2판 window (a work build):
//   ① nothing picked → the data set whole, by name — the first drawing (the ribbon click → the rows drawn) ≤ 1 s at 1920
//   ② the band colour (S7-34 §2): by default rc8's meaning — one roll = one colour (its C-or-worse share on the grade colours):
//      a 0 % roll = the legend's A · A : the paper ≥ 3 : 1; the option '등급의 몫' → each roll's grades side by side, A = the legend's A
//   ③ the window is its frame: no shell of the old screen · no '타임라인 | 설비 비교' switch · no rc8 side panel · no notice pill
//   ④ the explorer's pick narrows it: two equipment picked → '설비 2대'
//   ⑤ no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/timeline_check.cjs <base url> [img dir]
const { chromium } = require('playwright');

const BASE = process.argv[2], OUT = process.argv[3];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    const body = '[data-testid=eqtimeline-body]';
    const t0 = Date.now();
    await p.locator('.core-ribbon [data-cmd="open.eqtimeline"]').first().click();
    await p.waitForSelector(`${body} [data-testid=tl-roll-fill]`, { timeout: 30000 });
    const first = (Date.now() - t0) / 1000;
    const count = async () => (await p.locator(`${body} [data-testid=tl-count]`).innerText().catch(() => '')).trim();
    const sort = await p.locator(`${body} select`).first().inputValue().catch(() => '');
    check(`① nothing picked: the data set whole ("${await count()}") · by name (${sort}) · drawn in ${first.toFixed(2)} s (≤ 1 s)`, /설비 \d+대/.test(await count()) && sort === 'name' && first <= 1, first);
    const measure = (mode) => p.evaluate(([sel, mode]) => {
      const rgb = (x) => (x.startsWith('#') ? [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)) : x.match(/[\d.]+/g).slice(0, 3).map(Number));
      const lum = (v) => { const f = (u) => { u /= 255; return u <= 0.03928 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(v[0]) + 0.7152 * f(v[1]) + 0.0722 * f(v[2]); };
      const sw = document.querySelector(`${sel} [data-testid=grade-legend] .sw`);
      let A, n;
      if (mode === 'dist') { const r = document.querySelector(`${sel} [data-testid=tl-dist] rect[data-g="A"]`); A = r && rgb(r.getAttribute('fill')); n = document.querySelectorAll(`${sel} [data-testid=tl-dist] rect`).length; }
      else { const fills = [...document.querySelectorAll(`${sel} [data-testid=tl-roll-fill]`)].map((r) => rgb(r.getAttribute('fill')).join(','));
        const k = {}; for (const f of fills) k[f] = (k[f] ?? 0) + 1; const top = Object.entries(k).sort((a, b) => b[1] - a[1])[0]; A = top && top[0].split(',').map(Number); n = fills.length; }
      if (!A) return { n, band: '(none)', legend: '', ratio: 0 };
      let el = document.querySelector(`${sel} [data-testid=tl-roll-fill]`), bg = 'rgba(0, 0, 0, 0)'; while (el && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { el = el.parentElement; bg = el ? getComputedStyle(el).backgroundColor : bg; }
      const L = rgb(getComputedStyle(sw).backgroundColor), B = rgb(bg);
      const [x, y] = [lum(A), lum(B)].sort((m, q) => q - m);
      return { n, band: A.join(','), legend: L.join(','), ratio: (x + 0.05) / (y + 0.05), dist: document.querySelectorAll(`${sel} [data-testid=tl-dist]`).length };
    }, [body, mode]);
    const q = await measure('quality');
    check(`② 품질(처음): ${q.n} rolls one colour each (tl-dist ${q.dist}) · the most rolls' colour ${q.band} = legend A ${q.legend} · : the paper ${q.ratio.toFixed(2)} (≥ 3)`, q.n > 0 && q.dist === 0 && q.band === q.legend && q.ratio >= 3, q);
    if (OUT) await p.screenshot({ path: `${OUT}/S7_3_2_timeline_quality_d1920.png` });
    await p.locator('.core-win button:has-text("품질(롤 하나")').first().click(); await p.waitForTimeout(200);
    await p.locator('[role=menuitemradio]:has-text("등급의 몫"), [role=menuitem]:has-text("등급의 몫"), [role=option]:has-text("등급의 몫"), button:has-text("등급의 몫")').first().click({ timeout: 5000 }).catch(async () => { if (!(await p.locator('.core-win button:has-text("등급의 몫")').count())) throw new Error('no 등급의 몫 choice'); });
    await p.waitForSelector(`${body} [data-testid=tl-dist] rect`, { timeout: 15000 }).catch(() => {});
    const d = await measure('dist');
    check(`② 등급의 몫(옵션): ${d.n} pieces · A ${d.band} = legend A ${d.legend} · : the paper ${d.ratio.toFixed(2)} (≥ 3)`, d.n > 0 && d.band === d.legend && d.ratio >= 3, d);
    if (OUT) await p.screenshot({ path: `${OUT}/S7_3_2_timeline_dist_d1920.png` });
    const frame = await p.evaluate((sel) => ({ shell: document.querySelectorAll(`${sel} .shell, ${sel} header`).length, view: !!document.querySelector(`${sel} [data-testid=tl-view]`),
      side: !!document.querySelector(`${sel} .tl-side`), notice: !!document.querySelector(`${sel} [data-testid=grade-notice]`) }), body);
    check(`③ the window is its frame — shell ${frame.shell} · switch ${frame.view} · side panel ${frame.side} · notice ${frame.notice}`, frame.shell === 0 && !frame.view && !frame.side && !frame.notice, frame);
    const tr = (n) => p.locator('[role=treeitem][aria-level="2"]').nth(n);
    await tr(0).click(); await tr(1).click({ modifiers: [MOD] });
    await p.waitForFunction((sel) => /설비 2대/.test(document.querySelector(`${sel} [data-testid=tl-count]`)?.textContent ?? ''), body, { timeout: 15000 }).catch(() => {});
    check(`④ two equipment picked in the explorer → "${await count()}"`, /설비 2대/.test(await count()));
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 5 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
