// Stage 4 12-나 (review S4-23 (가) · U-109): the FP 연속 차트 window's picture (PNG — the ribbon's [그림으로] on while a window
// gives one) and its xlsx — [Excel 로] on the ribbon is off (with why) until a window
// that gives a table is in use · then it gives the file (the server's job — the same one as rc8's [xlsx]) · the window's
// own command gives it too · the 2판 file's cells are rc8's: the old frame's [xlsx] on the same rolls, compared cell by
// cell (the sheets' XML and shared strings inside the two files) · no request fails · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fprun_export_check.cjs <base url>
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

// (the frame shows ten tool buttons, the rest behind '⋯' — core/frame/parts: a command may sit in either; since 5f73d22 the
// FP run window has eleven and '옵션' is behind '⋯')
const pressTool = async (p, win, cmd) => {
  const inRow = win.locator(`.core-win-tools [data-cmd="${cmd}"]`);
  if (await inRow.count()) { await inRow.first().click(); return 'row'; }
  await win.locator('.core-win-tools [data-cmd="win.toolsMore"]').first().click(); await p.waitForTimeout(300);
  await p.locator(`[data-cmd="${cmd}"]:visible`).first().click(); return 'more';
};
const BASE = process.argv[2];
const DS = '5888e29e79', EQ = 'EQ097', P = 'CM27', ROLLS = ['R09701000@20261109T0747', 'R09701001@20261110T1224'];
const OUT = fs.mkdtempSync('/tmp/fprun_export_');
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const failed = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 }, acceptDownloads: true });
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('response', (r) => { const u = r.url(); if (u.includes('/api/') && r.status() >= 400) failed.push(`${r.status()} ${u.replace(/^https?:\/\/[^/]+/, '')}`); });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const xl = p.locator('.core-ribbon [data-cmd="baro.export.xlsx"]').first();
    const im = p.locator('.core-ribbon [data-cmd="baro.export.img"]').first(); // (U-109)
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.waitForTimeout(150);
    const off0 = [await xl.getAttribute('aria-disabled'), await xl.getAttribute('data-tip-off')];
    check(`[Excel 로] off until a window gives a table ("${off0[1]}")`, off0[0] === 'true' && !!off0[1], off0);
    const offI = [await im.getAttribute('aria-disabled'), await im.getAttribute('data-tip-off')];
    check(`U-109: [그림으로] off until a window gives a picture ("${offI[1]}")`, offI[0] === 'true' && !!offI[1], offI);
    await p.fill('[data-testid=explorer-filter]', ROLLS[0].split('@')[0].slice(0, -1)); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="4"]', { hasText: ROLLS[0].split('@')[0] }).first().click();
    await p.locator('[role=treeitem][aria-level="4"]', { hasText: ROLLS[1].split('@')[0] }).first().click({ modifiers: ['Meta'] });
    await p.fill('[data-testid=explorer-filter]', ''); await p.waitForTimeout(300);
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const w = p.locator('[data-testid=fprun-body]').first();
    await w.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    await p.locator('.core-win', { has: w }).first().locator('.core-win-head').click({ position: { x: 30, y: 8 } }); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.waitForTimeout(150);
    const on1 = await xl.getAttribute('aria-disabled');
    if (on1 != null) throw new Error(`[Excel 로] is still off with a window in use (${await xl.getAttribute('data-tip-off')})`);
    // (a fresh job for the leave test — a moving-average count the server has not made a file for; set back to 31 after)
    const maOdd = 5 + 2 * Math.floor(Math.random() * 48);
    await pressTool(p, p.locator('.core-win', { has: w }).first(), 'fprun.options'); await p.waitForTimeout(400);
    const maIn = p.locator('[data-testid=detail-options] input[data-opt="ma"]'); await maIn.fill(String(maOdd === 31 ? 33 : maOdd)); await maIn.press('Enter'); await p.waitForTimeout(2500);
    // S4-25 (다): [기다리지 않기] in the job list — the file is not given by itself; when made, the list has [받기]
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.waitForTimeout(150);
    let gotAuto = 0; const onDl = () => { gotAuto++; }; p.on('download', onDl);
    await xl.click(); await p.waitForTimeout(400);
    await p.click('[data-cmd="status.jobs"]'); await p.waitForTimeout(300);
    const leave = p.locator('[data-testid=jobs-dialog] [data-cmd="jobs.leave"]').first();
    // (night 12/15 · 검토 S8-15 §1: [기다리지 않기] is there only while the job runs — a job done before the dialog opened gave its
    //  file itself: that too passes, said)
    const left = await leave.waitFor({ timeout: 10000 }).then(() => true, () => false); // (the first export of this file — the job runs a few seconds)
    if (left) await leave.click();
    const getB = p.locator('[data-testid=jobs-dialog] [data-cmd="jobs.get"]').first();
    const hasGet = left ? await getB.waitFor({ timeout: 60000 }).then(() => true, () => false) : false;
    await p.waitForTimeout(1500);
    const auto = gotAuto; p.off('download', onDl);
    const d4 = hasGet ? (await Promise.all([p.waitForEvent('download', { timeout: 30000 }), getB.click()]))[0] : null;
    if (left) check(`S4-25 (다): let go — no file by itself (${auto}) · made → [받기] gives it (${d4?.suggestedFilename() ?? 'no [받기]'})`, auto === 0 && !!d4 && /\.xlsx$/.test(d4.suggestedFilename()), { auto, hasGet });
    else check(`S4-25 (다): the job ended before [기다리지 않기] could be pressed — its file came by itself (${auto})`, auto === 1, { auto });
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await maIn.fill('31'); await maIn.press('Enter'); await p.waitForTimeout(2500); // (back to rc8's — the comparison below)
    const [d1] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), xl.click()]);
    const f2 = path.join(OUT, 'v07.xlsx'); await d1.saveAs(f2);
    const said = await p.locator('.core-say-float').textContent().catch(() => '');
    check(`a window in use: [Excel 로] gives the file (${d1.suggestedFilename()} · the line: "${(said ?? '').slice(0, 30)}")`, on1 == null && fs.statSync(f2).size > 1000, { on1, said });
    // U-109: [그림으로] — on while the window gives a picture; the picture as seen
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.waitForTimeout(150);
    const onI = await im.getAttribute('aria-disabled');
    if (onI != null) throw new Error(`[그림으로] is still off with a window in use (${await im.getAttribute('data-tip-off')})`);
    const [dp] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), im.click()]);
    const fp = path.join(OUT, 'v07.png'); await dp.saveAs(fp);
    const head = fs.readFileSync(fp).subarray(0, 8).toString('hex');
    const corner = await p.evaluate(async (b64) => { const im = new Image(); await new Promise((f) => { im.onload = f; im.src = 'data:image/png;base64,' + b64; }); const c = document.createElement('canvas'); c.width = 4; c.height = 4; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return [...g.getImageData(1, 1, 1, 1).data].slice(0, 3); }, fs.readFileSync(fp).toString('base64'));
    const theme = await p.evaluate(() => document.documentElement.dataset.theme);
    check(`S4-25 (가): the picture on the theme's paper (${theme} — corner rgb(${corner.join(',')}))`, theme !== 'dark' || corner.every((v) => v < 80), { theme, corner });
    check(`U-109: a window in use — [그림으로] gives its picture (${dp.suggestedFilename()} · ${Math.round(fs.statSync(fp).size / 1024)} KB · PNG)`, head === '89504e470d0a1a0a' && fs.statSync(fp).size > 10000, { head, name: dp.suggestedFilename() });
    await p.click('.core-ribbon-tabs [data-tab="win.fprun"]'); await p.waitForTimeout(150);
    const [dp2] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('[data-cmd="fprun.png"]')]);
    check('U-109: the window\'s own command (its tab) is the same picture', dp2.suggestedFilename() === dp.suggestedFilename(), dp2.suggestedFilename());
    // the window's own command (its tab)
    await p.click('.core-ribbon-tabs [data-tab="win.fprun"]'); await p.waitForTimeout(150);
    const [d2] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('[data-cmd="fprun.xlsx"]')]);
    const f3 = path.join(OUT, 'v07b.xlsx'); await d2.saveAs(f3);
    check('the window\'s own command (its tab) gives it too', fs.statSync(f3).size > 1000, d2.suggestedFilename());
    // rc8: the old frame's [xlsx] on the same rolls
    const old = await ctx.newPage();
    old.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    await old.addInitScript(() => { try { sessionStorage.setItem('r2r.vs.roll.side.stack', JSON.stringify(['fprun'])); } catch { /* */ } });
    await old.goto(`${BASE}/roll/${EQ}?product=${P}&dataset=${DS}&rolls=${encodeURIComponent(ROLLS.join(','))}&shell=old`, { waitUntil: 'networkidle' });
    await old.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 }); await old.waitForTimeout(1500);
    const [d0] = await Promise.all([old.waitForEvent('download', { timeout: 120000 }), old.locator('[data-testid=fprun-xlsx]').first().click()]);
    const f1 = path.join(OUT, 'rc8.xlsx'); await d0.saveAs(f1);
    // (the cells: each sheet's XML and the shared strings inside the two files — the same server code writes both; only the
    //  documents' own stamps (docProps) may differ)
    const py = `
import zipfile, sys, json, re
a, b = zipfile.ZipFile(sys.argv[1]), zipfile.ZipFile(sys.argv[2])
na = sorted(n for n in a.namelist() if n.startswith('xl/worksheets/') or n == 'xl/sharedStrings.xml')
nb = sorted(n for n in b.namelist() if n.startswith('xl/worksheets/') or n == 'xl/sharedStrings.xml')
out = {'sheets': [na, nb], 'cells': 0, 'diff': []}
for n in na:
    if n not in nb: out['diff'].append(['missing', n]); continue
    x, y = a.read(n), b.read(n)
    out['cells'] += len(re.findall(rb'<c ', x))
    if x != y: out['diff'].append([n, len(x), len(y)])
print(json.dumps(out))`;
    const r = JSON.parse(execFileSync('python3', ['-c', py, f1, f2], { encoding: 'utf8' }).trim().split('\n').pop());
    check(`the 2판 file's cells are rc8's (${r.cells} cells in ${r.sheets[1].length} parts — ${r.diff.length} differ)`, r.cells > 100 && r.diff.length === 0 && r.sheets[0].join() === r.sheets[1].join(), r);
    check(`no request failed (4xx · 5xx — ${failed.length})`, failed.length === 0, failed);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
