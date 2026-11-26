// 5단계 차례 4 걸음 0 (START_S5 §2 · S5_차례4_걸음0_풀링_마진.md — the old frame's picture before the windows' steps touch
// it): ③ 롤 화면's lower tabs 롤 내 풀링 추세 (`?tab=pooled` — the panel with the 풀링 지수 select) and 마진·Grade
// (`?tab=margin` — `margin-grade`) in three scenes (pooled · margin with no roll chosen · margin with two rolls), light 1920. `save` keeps them as the baseline; `compare` says, per card and scene,
// how many pixels differ (the verdicts of old_fp_pix: same ≤ 40 px · channel ≤ 16 · no large difference; look: under
// 0.1 %; fail: 0.1 % or more).
// Usage: NODE_PATH=frontend/node_modules node scripts/old_pooled_margin_pix.cjs <base url> save <dir>
//        NODE_PATH=frontend/node_modules node scripts/old_cards_pix.cjs <base url> compare <baseline dir> <out dir>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [BASE, MODE, DIR, OUT] = process.argv.slice(2);
const DS = '5888e29e79', EQ = 'EQ001', P = 'CM03', TWO = 'R00101000@20261109T1052,R00101001@20261111T0805';
const SCENES = [{ name: 'pooled', rolls: '', tab: 'pooled' }, { name: 'margin_none', rolls: '', tab: 'margin' }, { name: 'margin_two', rolls: TWO, tab: 'margin' }];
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
      await p.goto(`${BASE}/roll/${EQ}?product=${P}&dataset=${DS}${sc.rolls ? `&rolls=${encodeURIComponent(sc.rolls)}` : ''}&tab=${sc.tab}&shell=old`, { waitUntil: 'networkidle' });
      const loc = sc.tab === 'pooled' ? p.locator('.panel', { has: p.locator('select[aria-label="풀링 지수"]') }).last() : p.getByTestId('margin-grade');
      await loc.waitFor({ timeout: 60000 }); await p.waitForTimeout(3500); await p.mouse.move(5, 5); await p.waitForTimeout(300);
      await loc.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
      // (11/26: a native <select> was drawn 4 px wider or narrower within one boot — the same code differed; the picture is
      //  of our code, not of the system's controls: drawn without the native look in both the baseline and the compare)
      await p.addStyleTag({ content: 'select { -webkit-appearance: none !important; appearance: none !important; }' }); await p.waitForTimeout(200);
      // (the server's time the 마진·Grade head says — "55 ms" — differs every run, its width too: written as "0 ms" first)
      await loc.evaluate((e) => { for (const el of e.querySelectorAll('*')) if (el.childElementCount === 0 && /^\s*\d+ ms\s*$/.test(el.textContent ?? '')) el.textContent = '0 ms'; });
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
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
