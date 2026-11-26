// rc1 field F6 (review S5-14d §2) — the old frame (rc1's first frame): every ribbon row, pressed on each tab from a few
// screens (home · a model's roll screen · a bar · cause) → no page error · no server 5xx · the server answers. The frame
// is set back after each press (the screen's address again). Rows off are not pressed.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/menu_sweep_old_check.cjs <base url> <eq> <product>
const { chromium } = require('playwright');

const [BASE, EQ = 'EQ001', P = 'CM03'] = process.argv.slice(2);
const SCREENS = [['home', '/?shell=new'], ['roll', `/roll/${EQ}?product=${P}&shell=new`], ['bar', `/bar?shell=new`], ['cause', `/cause?eq=${EQ}&shell=new`]];
const TWICE = new Set(['view.dark', 'view.light', 'view.explorer', 'view.detail']);
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  let errs = [], bad = [];
  const fails = [];
  let pressed = 0;
  p.on('pageerror', (x) => errs.push(String(x).split('\n')[0].slice(0, 160)));
  p.on('response', (r) => { if (r.status() >= 500 && r.url().includes('/api/')) bad.push(`${r.status()} ${new URL(r.url()).pathname}`); });
  p.on('filechooser', () => {}); p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const alive = async () => { try { return (await fetch(`${BASE}/api/datasets`)).ok; } catch { return false; } };
  try {
    for (const [name, url] of SCREENS) {
      await p.goto(`${BASE}${url}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      const tabs = await p.getByRole('navigation', { name: '리본 탭' }).getByRole('tab').allTextContents();
      for (const tab of tabs) {
        await p.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: tab }).click().catch(() => {}); await p.waitForTimeout(150);
        const ids = await p.locator('.ns-ribbon [data-cmd]').evaluateAll((l) => l.filter((e) => e.getAttribute('aria-disabled') !== 'true' && !e.hasAttribute('disabled') && !e.classList.contains('dim')).map((e) => e.getAttribute('data-cmd')));
        for (const id of [...new Set(ids)]) {
          await p.goto(`${BASE}${url}`, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(800);
          await p.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: tab }).click({ timeout: 5000 }).catch(() => {});
          errs = []; bad = [];
          const c = p.locator(`.ns-ribbon [data-cmd="${id}"]`).first();
          if (!(await c.count()) || (await c.getAttribute('aria-disabled')) === 'true' || /\bdim\b/.test((await c.getAttribute('class')) ?? '')) continue; // (off here — its reason in its tooltip)
          await c.click({ timeout: 5000 }).catch((e) => fails.push({ name, tab, id, e: [`not pressed: ${String(e).split('\n')[0].slice(0, 90)}`] }));
          if (TWICE.has(id)) { await p.waitForTimeout(300); await c.click({ timeout: 3000 }).catch(() => {}); }
          await p.waitForTimeout(1500); await p.keyboard.press('Escape').catch(() => {});
          const ok = await alive();
          pressed++;
          if (errs.length || bad.length || !ok) fails.push({ name, tab, id, e: errs.slice(0, 2), s: bad.slice(0, 2), alive: ok });
        }
      }
    }
  } catch (e) { fails.push({ name: '-', tab: '-', id: 'the script', e: [String(e).split('\n')[0]] }); }
  await b.close();
  console.log(`pressed ${pressed} · failed ${fails.length}`);
  for (const f of fails) console.log(`FAIL ${f.name} · ${f.tab} · ${f.id} — ${JSON.stringify({ e: f.e, s: f.s, alive: f.alive }).slice(0, 300)}`);
  process.exit(fails.length ? 1 : 0);
})();
