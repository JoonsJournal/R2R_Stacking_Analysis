// The door back from the old frame (baro/legacy — review S2-27 · S4-1): drawn on the old frame's pages that have the
// step bar — its words the terms' (새 틀로 — never a key: rc1 showed ⟨baro.door.word⟩) —
// step bar, never on its detached windows (no step bar — the door would stand on the chart) nor in the new frame.
// Headless Chrome. Exit code 0 only when every check holds. Usage: NODE_PATH=frontend/node_modules node scripts/door_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const WITH = ['/', '/roll', '/bar', '/cause', '/equipment', '/data'];
// the detached windows (App.tsx routes) — opened plainly (no context) and with an unknown one: their waiting and
// failing screens too
const WITHOUT = ['/fp-window', '/roll-fp', '/roll-chart', '/roll-anim', '/fp-window?eq=NOPE&bar=NOPE', '/roll-fp?eq=NOPE&rolls=NOPE'];

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const look = async (path, shell, wait = 2000) => {
    const p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
    await p.goto(`${BASE}${path}${path.includes('?') ? '&' : '?'}shell=${shell}`, { waitUntil: 'networkidle', timeout: 120000 }).catch(() => {});
    await p.waitForTimeout(wait);
    const r = await p.evaluate(() => { const d = document.querySelector('[data-testid=frame-door]'); return { door: !!d, bar: !!document.querySelector('nav.nav[aria-label="분석 단계"]'),
      words: d ? `${d.textContent ?? ''} | ${d.getAttribute('aria-label') ?? ''} | ${d.getAttribute('title') ?? ''}` : '' }; });
    await p.close();
    return r;
  };
  // (its words from the terms — the old frame never loads the new frame's: an unregistered key showed as ⟨baro.door.word⟩ in rc1)
  for (const path of WITH) { const r = await look(path, 'old'); res.push({ name: `old frame ${path}: door — "${r.words}"`, ok: r.door && r.bar && /새 틀/.test(r.words) && !/⟨|baro\./.test(r.words), got: r }); }
  for (const path of WITHOUT) { const r = await look(path, 'old'); res.push({ name: `old frame detached ${path}: no door`, ok: !r.door, got: r }); }
  for (const path of ['/', '/roll']) { const r = await look(path, 'new'); res.push({ name: `new frame ${path}: no door`, ok: !r.door, got: r }); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
