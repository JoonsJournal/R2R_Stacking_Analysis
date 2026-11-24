// 차례 5 걸음 0 (ARCH_요약 3장): the old frame's picture of ④'s FP 차트 window, before the second exemplar's steps touch it —
// three scenes (as opened · a layer clicked · zoomed by the wheel) of the window's two charts (X · Y). `save` keeps them
// as the baseline; `compare` says, per scene, how many pixels differ (S4-40's verdicts: same ≤ 40 px · channel ≤ 16 · no
// large difference; look: under 0.1 %; fail: 0.1 % or more).
// Usage: NODE_PATH=frontend/node_modules node scripts/old_fp_pix.cjs <base url> save <dir>
//        NODE_PATH=frontend/node_modules node scripts/old_fp_pix.cjs <base url> compare <baseline dir> <out dir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [BASE, MODE, DIR, OUT] = process.argv.slice(2);
const DS = '5888e29e79', BAR = 'EQ001|CM03|20261111T070534|Bar43|S1';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('r2r.ui.barFp', '1'); localStorage.setItem('r2r.ui.theme', 'light'); } catch { /* none */ } });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/bar/u/${encodeURIComponent(BAR)}?dataset=${DS}&layer=30&shell=old`, { waitUntil: 'networkidle' });
    await p.getByTestId('bar-pos').waitFor({ timeout: 60000 });
    if ((await p.getByTestId('cam-panel').getAttribute('data-open')) !== '1') await p.getByTestId('cam-toggle').click();
    await p.getByTestId('cam-fp').first().click();
    const win = p.getByTestId('fp-window').first();
    await win.getByTestId('fp-chart-x').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    await p.mouse.move(5, 5); await p.waitForTimeout(300);
    const shots = {};
    const shoot = async (name) => { shots[name] = await win.screenshot(); };
    await shoot('opened');
    const cx = await win.getByTestId('fp-chart-x').boundingBox();
    await p.mouse.click(cx.x + cx.width * 0.5, cx.y + cx.height * 0.4); await p.waitForTimeout(1200); await p.mouse.move(5, 5); await p.waitForTimeout(300);
    await shoot('layer');
    const zk = await p.evaluate(() => (/Mac/.test(navigator.platform) ? 'Meta' : 'Control'));
    await p.mouse.move(cx.x + cx.width * 0.5, cx.y + cx.height * 0.5);
    await p.keyboard.down(zk); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -60); await p.waitForTimeout(60); } await p.keyboard.up(zk);
    await p.waitForTimeout(1500); await p.mouse.move(5, 5); await p.waitForTimeout(300);
    await shoot('zoom');
    if (MODE === 'save') {
      fs.mkdirSync(DIR, { recursive: true });
      for (const [k, v] of Object.entries(shots)) fs.writeFileSync(path.join(DIR, `${k}.png`), v);
      check(`baseline saved (${Object.keys(shots).join(' · ')}) in ${DIR}`, true);
    } else {
      fs.mkdirSync(OUT, { recursive: true });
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
