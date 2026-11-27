// rc1 field F6 (review S5-14d §2 · RULE_rc_릴리스 덧 18:56): every ribbon row and every quick-menu row of the 2판, pressed
// for each kind of target — none · an equipment · a model · one roll · rolls · one bar · bars · mixed (rolls of two models)
// → no page error · no server 5xx · the server still answers. A row that fails is named (target · row · what). Rows off
// (aria-disabled) are not pressed. After each press the frame is set back (Esc · the 2판 address again when a row went
// to the old frame · the windows closed now and then).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/menu_sweep_check.cjs <base url> [target …]
const { chromium } = require('playwright');

const BASE = process.argv[2];
const ONLY = process.argv.slice(3);
const TARGETS = ['none', 'equipment', 'model', 'roll', 'rolls', 'bar', 'bars', 'mixed'].filter((t) => !ONLY.length || ONLY.includes(t));
const SKIP = new Set(['ribbon.fold']); // (folds the ribbon itself — the sweep needs it)
// (the frame's view toggles are kept across reloads — pressed twice: the sweep leaves the explorer · detail · theme as they were)
const TWICE = new Set(['cmd.explorer', 'cmd.detail', 'cmd.theme', 'baro.view.newtab']);

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const fails = [];
  let pressed = 0;
  // (review S5-22 §2: where a press's time goes — the test's waits or the app; LIMIT_S stops early with the table)
  const T = { home: 0, choose: 0, click: 0, note: 0, settle: 0, reload: 0, reloads: 0, esc: 0 }, slow = [];
  const t0all = Date.now(), LIMIT = Number(process.env.LIMIT_S || 0) * 1000;
  const timed = async (k, f) => { const a = Date.now(); try { return await f(); } finally { T[k] += Date.now() - a; } };
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
  const p = await ctx.newPage();
  let errs = [], bad = [];
  p.on('pageerror', (x) => errs.push(String(x).split('\n')[0].slice(0, 160)));
  p.on('response', (r) => { if (r.status() >= 500 && r.url().includes('/api/')) bad.push(`${r.status()} ${new URL(r.url()).pathname}`); });
  p.on('filechooser', () => {}); // (파일 열기 — nothing chosen)
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const alive = async () => { try { const r = await fetch(`${BASE}/api/datasets`); return r.ok; } catch { return false; } };
  const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  const pick = async (l, n, mods) => { const r = row(l, n); if (await r.count()) await r.click({ timeout: 5000, ...(mods ? { modifiers: mods } : {}) }).catch(() => {}); };
  const fold = async (l, n) => { const r = row(l, n); if (!(await r.count())) return; if ((await r.getAttribute('aria-expanded', { timeout: 3000 }).catch(() => null)) === 'false') { await r.locator('.core-fold').click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(400); } };
  const home = async () => {
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(150); } // (S5-22 §2: was the 30 s default)
  };
  const choose = async (t) => {
    const foot = p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]');
    if (await foot.count()) await foot.click({ timeout: 3000 }).catch(() => {}); // (S5-22 §2: was the 30 s default — a hidden foot waited 30 s a press)
    if (t === 'none') return;
    await fold(2, 0);
    if (t === 'equipment') { await pick(2, 0); return; }
    await fold(3, 0);
    if (t === 'model') { await pick(3, 0); return; }
    if (t === 'mixed') { // (rolls of two models — the first equipment's first model's roll and the next model's)
      const m2 = (await p.locator('[role=treeitem][aria-level="3"]').count()) > 1;
      await pick(4, 0);
      if (m2) { await fold(3, 1); await p.locator('[role=treeitem][aria-level="3"]').nth(1).locator('xpath=following::*[@role="treeitem"][@aria-level="4"][1]').click({ modifiers: ['Meta'] }); }
      return;
    }
    if (t === 'roll') { await pick(4, 0); return; }
    if (t === 'rolls') { await pick(4, 0); await pick(4, 1, ['Meta']); return; }
    await fold(4, 0);
    if (t === 'bar') { await pick(5, 0); return; }
    if (t === 'bars') { await pick(5, 0); await pick(5, 1, ['Meta']); }
  };
  const settle = async (t) => {
    const ea = Date.now(); await p.keyboard.press('Escape').catch(() => {}); await p.keyboard.press('Escape').catch(() => {}); T.esc += Date.now() - ea;
    const in2 = await p.locator('[data-shell-frame]').count();
    if (!in2 || !new URL(p.url()).searchParams.toString().includes('shell=v07') && !in2) { const a = Date.now(); await home(); await choose(t); T.reload = (T.reload ?? 0) + Date.now() - a; T.reloads = (T.reloads ?? 0) + 1; }
  };
  const note = async (t, where, id) => {
    await p.waitForTimeout(1200);
    const ok = await alive();
    if (errs.length || bad.length || !ok) fails.push({ target: t, where, id, errors: errs.slice(0, 2), server: bad.slice(0, 2), alive: ok });
    errs = []; bad = []; pressed++;
    if (!ok) { for (let i = 0; i < 20 && !(await alive()); i++) await p.waitForTimeout(3000); }
  };
  try {
    for (const t of TARGETS) {
      await home(); await choose(t); await p.waitForTimeout(500); errs = []; bad = [];
      const tabs = await p.locator('.core-ribbon-tabs [data-tab]').evaluateAll((l) => l.map((e) => e.getAttribute('data-tab')));
      let n = 0;
      for (const tab of tabs) {
        await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`).catch(() => {}); await p.waitForTimeout(150);
        const ids = await p.locator('.core-ribbon-panel [data-cmd]').evaluateAll((l) => l.filter((e) => e.getAttribute('aria-disabled') !== 'true').map((e) => e.getAttribute('data-cmd')));
        for (const id of [...new Set(ids)].filter((x) => !SKIP.has(x))) {
          await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`).catch(() => {});
          const c = p.locator(`.core-ribbon-panel [data-cmd="${id}"]`).first();
          if (!(await c.count()) || (await c.getAttribute('aria-disabled')) === 'true') continue;
          const ca = Date.now();
          await timed('click', () => c.click({ timeout: 5000 }).catch((e) => fails.push({ target: t, where: tab, id, errors: [`not pressed: ${String(e).split('\n')[0].slice(0, 100)}`] })));
          slow.push([Date.now() - ca, t, tab, id]);
          if (LIMIT && Date.now() - t0all > LIMIT) throw new Error('LIMIT_S');
          if (TWICE.has(id)) { await p.waitForTimeout(300); await c.click({ timeout: 5000 }).catch(() => {}); }
          await timed('note', () => note(t, tab, id));
          await timed('settle', () => settle(t));
          if (++n % 6 === 0) { await timed('home', home); await timed('choose', () => choose(t)); }
        }
      }
      // the quick menu of the target's row (the tree) — every row of it
      if (t !== 'none' && t !== 'mixed') {
        const lvl = { equipment: 2, model: 3, roll: 4, rolls: 4, bar: 5, bars: 5 }[t];
        await home(); await choose(t);
        await row(lvl, 0).click({ button: 'right', timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
        const ids = await p.locator('.core-qmenu [data-cmd], [role=menu] [data-cmd]').evaluateAll((l) => l.filter((e) => e.getAttribute('aria-disabled') !== 'true').map((e) => e.getAttribute('data-cmd')));
        await p.keyboard.press('Escape');
        for (const id of [...new Set(ids)]) {
          if (LIMIT && Date.now() - t0all > LIMIT) throw new Error('LIMIT_S');
          await timed('home', home); await timed('choose', () => choose(t));
          await row(lvl, 0).click({ button: 'right', timeout: 5000 }).catch(() => {}); await p.waitForTimeout(300);
          const c = p.locator(`.core-qmenu [data-cmd="${id}"], [role=menu] [data-cmd="${id}"]`).first();
          if (!(await c.count())) continue;
          const ca = Date.now();
          await timed('click', () => c.click({ timeout: 5000 }).catch((e) => fails.push({ target: t, where: 'menu', id, errors: [`not pressed: ${String(e).split('\n')[0].slice(0, 100)}`] })));
          slow.push([Date.now() - ca, t, 'menu', id]);
          await timed('note', () => note(t, 'menu', id));
        }
      }
    }
  } catch (e) { if (!String(e).includes('LIMIT_S')) fails.push({ target: '-', where: '-', id: 'the script', errors: [String(e).split('\n')[0]] }); }
  const secs = (x) => (x / 1000).toFixed(0);
  console.log(`time ${secs(Date.now() - t0all)} s — home ${secs(T.home)} · choose ${secs(T.choose)} · click ${secs(T.click)} · note ${secs(T.note)} · settle ${secs(T.settle)} (Escape ${secs(T.esc)} · page again ${T.reloads}× ${secs(T.reload)})`);
  for (const [ms, t, w, id] of slow.sort((a, b) => b[0] - a[0]).slice(0, 10)) console.log(`slow ${ms} ms · ${t} · ${w} · ${id}`);
  await b.close();
  console.log(`pressed ${pressed} · failed ${fails.length}`);
  for (const f of fails) console.log(`FAIL ${f.target} · ${f.where} · ${f.id} — ${JSON.stringify({ e: f.errors, s: f.server, alive: f.alive }).slice(0, 300)}`);
  process.exit(fails.length ? 1 : 0);
})();
