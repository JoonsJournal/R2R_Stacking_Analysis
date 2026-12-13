// 5단계 차례 5 걸음 0 (S5_차례5_걸음0_사슬_진단_경향.md — the old frame's picture before the windows' steps touch it):
// ③ 롤 화면's lower tabs 품질 사슬 (`?tab=chain`) and 롤 경향 (`?tab=trend`) — no roll chosen (the matrix's first) · two
// rolls · 롤 경향 with a span left out ('뺌' — the analysis condition) — and the 진단 drawer (two rolls), light 1920. `save`
// keeps them as the baseline; `compare` says, per scene, how many pixels differ (the verdicts of old_fp_pix: same ≤ 40 px ·
// channel ≤ 16 · no large difference; look: under 0.1 %; fail: 0.1 % or more).
// Usage: NODE_PATH=frontend/node_modules node scripts/old_chain_trend_pix.cjs <base url> save <dir>
//        NODE_PATH=frontend/node_modules node scripts/old_chain_trend_pix.cjs <base url> compare <baseline dir> <out dir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [BASE, MODE, DIR, OUT] = process.argv.slice(2);
let step = '';
const DS = '5888e29e79', EQ = 'EQ001', P = 'CM03', TWO = 'R00101000@20261109T1052,R00101001@20261111T0805';
const SCENES = [
  { name: 'chain_none', rolls: '', tab: 'chain' }, { name: 'chain_two', rolls: TWO, tab: 'chain' },
  { name: 'trend_none', rolls: '', tab: 'trend' }, { name: 'trend_two', rolls: TWO, tab: 'trend' },
  { name: 'trend_drop', rolls: TWO, tab: 'trend', drop: true }, { name: 'diag_two', rolls: TWO, tab: 'trend', diag: true },
];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('r2r.ui.theme', 'light'); } catch { /* none */ } });
    const shots = {};
    for (const sc of SCENES) {
      const p = await ctx.newPage(); step = sc.name;
      await p.goto(`${BASE}/roll/${EQ}?product=${P}&dataset=${DS}${sc.rolls ? `&rolls=${encodeURIComponent(sc.rolls)}` : ''}&tab=${sc.tab}&shell=old`, { waitUntil: 'networkidle' });
      const ready = sc.tab === 'chain' ? p.getByTestId('chain-svg') : p.getByTestId('rt-tools');
      await ready.waitFor({ timeout: 120000 }); await p.waitForTimeout(2500);
      if (sc.drop) { // a span dragged over the trend's first chart, then '뺌' — the condition leaves those bars out
        const g = await p.getByTestId('roll-trend').locator('svg').first().boundingBox();
        await p.mouse.move(g.x + g.width * 0.3, g.y + g.height * 0.5); await p.mouse.down(); await p.mouse.move(g.x + g.width * 0.45, g.y + g.height * 0.5, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(600);
        await p.getByTestId('rt-span-drop').click(); await p.getByTestId('rt-cond').waitFor({ timeout: 30000 }); await p.getByTestId('rt-tools').waitFor({ timeout: 120000 }); await p.waitForTimeout(3000);
      }
      if (sc.diag) { await p.getByTestId('rt-diag-open').click(); await p.locator('[data-testid=diag-panel][data-level]').waitFor({ timeout: 120000 }); await p.waitForTimeout(1500); }
      const loc = sc.diag ? p.getByTestId('diag-panel') : sc.tab === 'chain' ? p.getByTestId('quality-chain') : p.getByTestId('roll-trend');
      await p.mouse.move(5, 5); await p.waitForTimeout(300);
      await loc.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
      // (11/26: a native <select> was drawn 4 px wider or narrower within one boot — the same code differed; the picture is
      //  of our code, not of the system's controls: drawn without the native look in both the baseline and the compare)
      await p.addStyleTag({ content: 'select { -webkit-appearance: none !important; appearance: none !important; }' }); await p.waitForTimeout(200);
      // (a server's time — "55 ms" · "2.1 s" — differs every run, its width too: written as "0 ms" first)
      await loc.evaluate((e) => { for (const el of e.querySelectorAll('*')) if (el.childElementCount === 0 && /^\s*\d+(\.\d+)? (ms|s)\s*$/.test(el.textContent ?? '')) el.textContent = '0 ms'; });
      shots[sc.name] = await loc.screenshot();
      await p.close();
    }
    if (MODE === 'save') {
      fs.mkdirSync(DIR, { recursive: true });
      for (const [k, v] of Object.entries(shots)) fs.writeFileSync(path.join(DIR, `${k}.png`), v);
      check(`baseline saved (${Object.keys(shots).join(' · ')}) in ${DIR}`, true);
    } else {
      fs.mkdirSync(OUT, { recursive: true });
      const p = await ctx.newPage();
      for (const [k, v] of Object.entries(shots)) {
        fs.writeFileSync(path.join(OUT, `${k}.png`), v);
        const a = fs.readFileSync(path.join(DIR, `${k}.png`)).toString('base64'), bb = v.toString('base64');
        const r = await p.evaluate(async ([x, y]) => {
          const load = (u) => new Promise((f) => { const im = new Image(); im.onload = () => f(im); im.src = 'data:image/png;base64,' + u; });
          const g = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const t = c.getContext('2d'); t.drawImage(im, 0, 0); return t.getImageData(0, 0, im.width, im.height).data; };
          const ia = await load(x), ib = await load(y);
          if (ia.width !== ib.width || ia.height !== ib.height) return { size: [ia.width, ia.height, ib.width, ib.height] };
          const da = g(ia), db = g(ib); let diff = 0, most = 0, big = 0;
          for (let i = 0; i < da.length; i += 4) { const m = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2])); if (m > 2) { diff++; most = Math.max(most, m); if (m > 64) big++; } }
          return { diff, most, big, px: ia.width * ia.height };
        }, [a, bb]);
        const pct = r.px ? (100 * r.diff) / r.px : 100;
        const verdict = r.size ? 'fail' : r.diff <= 40 && r.most <= 16 && r.big === 0 ? 'same' : pct < 0.1 && r.big === 0 ? 'look' : 'fail';
        check(`${k}: ${verdict} — ${JSON.stringify(r)}`, verdict !== 'fail', r);
      }
    }
  } catch (e) { check(`the script ran to the last step (at ${step})`, false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? "ok  " : "FAIL"} ${r.name}${r.ok ? "" : ` — ${JSON.stringify(r.got)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
