// The old frame's picture gate (docs/v070/arch/ARCH_05 6.9 · ARCH_시험 T-1 · G-b): the FP run chart of the old frame
// in eight states, on two servers (A = before / the base, B = after), element pictures of the chart area (the value
// canvas and the mark canvas together), compared channel by channel. Headless Chrome, device pixel ratio 1, motion
// reduced. A pixel differs when a channel differs by more than 2. Each state is (review S4-40):
//   same — at most NOISE.px differing pixels, no channel by more than NOISE.channel, none differing by more than 40
//          (the noise of one build against itself — SPIKE_4: 0 ~ 35 pixels);
//   look — beyond that but under 0.1 % with none by more than 40: not passed by itself — `<state>_D.png` marks the
//          differing pixels (red) for the eye, and a run that says so is not run again to make it go away;
//   fail — 0.1 % or more, or any pixel by more than 40.
// Exit code 0 only when every state is "same".
// Usage: A=http://… B=http://… OUT=dir NODE_PATH=frontend/node_modules node scripts/old_frame_pix.cjs
// or A_DIR=<a saved run's folder> (its `<state>_B.png` — the baseline ~/r2r_v070/baseline_T1, which equalled rc8) in place
// of A: one server only (review S4-17 — a second server holding the large dataset is not needed).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const A = process.env.A, B = process.env.B, OUT = process.env.OUT || '.', A_DIR = process.env.A_DIR;
const DS = '5888e29e79', EQ = 'EQ097', P = 'CM27';
const ROLLS = 'R09701000@20261109T0747,R09701001@20261110T1224,R09701002@20261111T1000';
const STATES = ['none', 'point', 'matrixBar', 'span', 'zoomPoint', 'pointerFrom', 'twoLanes', 'playhead'];
const BOUND = { channel: 2, pct: 0.1 };
const NOISE = { px: 40, channel: 16 }; // (S4-40 — the noise of one build against itself)

async function shots(base) {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1065 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('r2r.shell', 'old'); sessionStorage.setItem('r2r.vs.roll.side.stack', JSON.stringify(['fprun'])); } catch { /* */ }
  });
  const out = {};
  for (const st of STATES) {
    const p = await ctx.newPage();
    await p.goto(`${base}/roll/${EQ}?product=${P}&dataset=${DS}&rolls=${encodeURIComponent(ROLLS)}`, { waitUntil: 'networkidle' });
    const row = p.locator('[data-testid=fprun-chart]').first();
    await row.scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
    let bb = await row.boundingBox();
    const at = (fx) => [bb.x + bb.width * fx, bb.y + bb.height * 0.5];
    if (st === 'point') await p.mouse.click(...at(0.4));
    if (st === 'span') { await p.mouse.move(...at(0.3)); await p.mouse.down(); await p.mouse.move(...at(0.45), { steps: 8 }); await p.mouse.up(); }
    if (st === 'zoomPoint') {
      await p.click('[data-testid=fprun-tool-zoom]');
      await p.mouse.move(...at(0.3)); await p.mouse.down(); await p.mouse.move(...at(0.6), { steps: 8 }); await p.mouse.up();
      await p.waitForTimeout(800);
      await p.click('[data-testid=fprun-tool-select]');
      bb = await row.boundingBox();
      await p.mouse.click(...at(0.5));
    }
    if (st === 'twoLanes') { await p.click('[data-testid=fprun-split-two]'); await p.waitForTimeout(800); }
    // ③ ⑥ ⑧ come from another window (the matrix's pick through the shared selection · a linked pointer · the playhead):
    // a second page learns a bar and layer from this page's own pointer, then sends the message as that window would
    if (st === 'matrixBar' || st === 'pointerFrom' || st === 'playhead') {
      const other = await ctx.newPage();
      await other.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
      await other.evaluate(() => { window.__got = null; const ch = new BroadcastChannel('r2r-link'); ch.onmessage = (e) => { if (e.data?.t === 'ptr' && e.data.p?.uid) window.__got = e.data.p; }; window.__ch = ch; });
      await p.bringToFront();
      await p.mouse.move(...at(0.55)); await p.waitForTimeout(600);
      const g = await other.evaluate(() => window.__got);
      await p.mouse.move(5, 5); await p.waitForTimeout(400);
      if (!g) throw new Error(`${st}: no pointer heard from the chart`);
      await other.evaluate(([kind, gg, eq, product, ds, rolls]) => {
        const m = kind === 'matrixBar'
          ? { t: 'sel', from: 'pixgate', seq: 1, s: { roll: null, uid: gg.uid, layer: null, span: null, from: 'pixgate', at: Date.now() + 1000, n: 1, ds, eq, product, rolls } }
          : kind === 'pointerFrom' ? { t: 'ptr', from: 'pixgate', seq: 1, p: { uid: gg.uid, layer: gg.layer ?? null, play: null } }
            : { t: 'ptr', from: 'pixgate', seq: 1, p: { uid: null, layer: null, play: { uid: gg.uid, layer: gg.layer ?? 1 } } };
        window.__ch.postMessage(m);
      }, [st, g, EQ, P, DS, ROLLS.split(',')]);
      await other.close();
      await p.bringToFront();
    }
    await p.mouse.move(5, 5);
    await p.waitForTimeout(800);
    const area = p.locator('[data-testid=fprun-chart]').first().locator('xpath=..');
    out[st] = {
      png: (await area.screenshot()).toString('base64'),
      sel: await p.locator('[data-tool][data-sel]').first().getAttribute('data-sel').catch(() => null),
      selUid: await p.locator('[data-sel-uid]').first().getAttribute('data-sel-uid').catch(() => null),
      play: await p.locator('canvas[data-play]').first().getAttribute('data-play').catch(() => null),
      split: await p.locator('[data-testid=fprun-split]').first().getAttribute('data-split').catch(() => null),
    };
    await p.close();
  }
  await browser.close();
  return out;
}

(async () => {
  const saved = () => Object.fromEntries(STATES.map((st) => [st, { png: fs.readFileSync(path.join(A_DIR, `${st}_B.png`)).toString('base64'), sel: null, selUid: null, play: null, split: null }]));
  const a = A_DIR ? saved() : await shots(A), b = await shots(B);
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const page = await browser.newPage();
  const res = {};
  fs.mkdirSync(OUT, { recursive: true });
  for (const st of STATES) {
    res[st] = await page.evaluate(async ([x, y, ch]) => {
      const load = (b64) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = `data:image/png;base64,${b64}`; });
      const [ia, ib] = await Promise.all([load(x), load(y)]);
      if (ia.width !== ib.width || ia.height !== ib.height) return { size: [ia.width, ia.height, ib.width, ib.height], ok: false };
      const g = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const t = c.getContext('2d'); t.drawImage(im, 0, 0); return t.getImageData(0, 0, im.width, im.height).data; };
      const da = g(ia), db = g(ib);
      let diff = 0, big = 0, most = 0;
      const mark = document.createElement('canvas'); mark.width = ia.width; mark.height = ia.height;
      const mt = mark.getContext('2d'); mt.globalAlpha = 0.25; mt.drawImage(ib, 0, 0); mt.globalAlpha = 1; mt.fillStyle = '#E00000';
      for (let i = 0; i < da.length; i += 4) {
        const m = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
        if (m > ch) { diff++; most = Math.max(most, m); if (m > 40) big++; const k = i / 4; mt.fillRect((k % ia.width) - 1, Math.floor(k / ia.width) - 1, 3, 3); }
      }
      return { w: ia.width, h: ia.height, diff, big, most, pct: +(100 * diff / (ia.width * ia.height)).toFixed(4), mark: diff ? mark.toDataURL('image/png').split(',')[1] : null };
    }, [a[st].png, b[st].png, BOUND.channel]);
    const r = res[st];
    r.verdict = r.pct === undefined ? 'fail' : r.big > 0 || r.pct >= BOUND.pct ? 'fail' : r.diff <= NOISE.px && r.most <= NOISE.channel ? 'same' : 'look';
    r.ok = r.verdict === 'same';
    if (r.mark) { fs.writeFileSync(path.join(OUT, `${st}_D.png`), Buffer.from(r.mark, 'base64')); delete r.mark; }
    res[st].state = { a: { sel: a[st].sel, selUid: a[st].selUid, play: a[st].play, split: a[st].split }, b: { sel: b[st].sel, selUid: b[st].selUid, play: b[st].play, split: b[st].split } };
    fs.writeFileSync(path.join(OUT, `${st}_A.png`), Buffer.from(a[st].png, 'base64'));
    fs.writeFileSync(path.join(OUT, `${st}_B.png`), Buffer.from(b[st].png, 'base64'));
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(res, null, 1));
  for (const st of STATES) { const r = res[st]; console.log(`${r.verdict === 'same' ? 'ok  ' : r.verdict === 'look' ? 'LOOK' : 'FAIL'} ${st.padEnd(10)} diff ${r.diff} (${r.pct} %) channel ≤ ${r.most} big ${r.big} · A ${JSON.stringify(r.state.a)} · B ${JSON.stringify(r.state.b)}`); }
  process.exit(STATES.every((s) => res[s].ok) ? 0 : 1);
})();
