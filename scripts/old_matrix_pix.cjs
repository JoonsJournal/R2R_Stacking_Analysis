// 5단계 차례 3-가 걸음 0 (START_S5 §2 — the old frame's picture before the window's steps touch it): ③ 롤 화면's roll matrix
// (`.mx` — its six canvases and heads together) in four scenes (as opened · two rolls chosen · a bar chosen · zoomed by the
// zoom key + the wheel), light 1920. `save` keeps them as the baseline; `compare` says, per scene, how many pixels differ
// (the verdicts of old_fp_pix: same ≤ 40 px · channel ≤ 16 · no large difference; look: under 0.1 %; fail: 0.1 % or more).
// Usage: NODE_PATH=frontend/node_modules node scripts/old_matrix_pix.cjs <base url> save <dir>
//        NODE_PATH=frontend/node_modules node scripts/old_matrix_pix.cjs <base url> compare <baseline dir> <out dir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [BASE, MODE, DIR, OUT] = process.argv.slice(2);
const DS = '5888e29e79', EQ = 'EQ001', P = 'CM03', TWO = 'R00101000@20261109T1052,R00101001@20261111T0805';
const BAR = 'EQ001|CM03|20261109T105233|Bar1|S1';
const SCENES = [{ name: 'opened', q: '' }, { name: 'two', q: `&rolls=${encodeURIComponent(TWO)}` }, { name: 'bar', q: `&sel=${encodeURIComponent(BAR)}` }, { name: 'zoom', q: '', zoom: true }];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('r2r.ui.theme', 'light'); } catch { /* none */ } });
    const shots = {};
    for (const sc of SCENES) {
      const p = await ctx.newPage();
      await p.goto(`${BASE}/roll/${EQ}?product=${P}&dataset=${DS}${sc.q}&shell=old`, { waitUntil: 'networkidle' });
      const mx = p.locator('.mx').first();
      await mx.waitFor({ timeout: 60000 }); await p.waitForTimeout(2500); await p.mouse.move(5, 5); await p.waitForTimeout(300);
      if (sc.zoom) {
        const g = await p.getByTestId('mx-main').boundingBox();
        const zk = await p.evaluate(() => (/Mac/.test(navigator.platform) ? 'Meta' : 'Control'));
        await p.mouse.move(g.x + g.width * 0.4, g.y + g.height * 0.4);
        await p.keyboard.down(zk); for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(80); } await p.keyboard.up(zk);
        await p.waitForTimeout(800); await p.mouse.move(5, 5); await p.waitForTimeout(300);
      }
      shots[sc.name] = await mx.screenshot();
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
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
