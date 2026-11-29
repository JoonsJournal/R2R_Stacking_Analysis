// Stage 4 차례 4 걸음 9 (ARCH_05 6.4 · 6.9 ⑥ · REQ-리본-3): the FP 연속 차트 window's commands — the ribbon's tab of the
// kind comes while a window of it is in use (and goes with it) · its options are commands there (NG · 줄 …: pressed as
// they are, a press sets the window's option — the chart follows) · 전체 보기 (needs the drawing — the window does it) ·
// the quick menu on a bar: Bar 보기에서 열기 · 이 bar 를 분석에서 빼기 (the group's analysis condition — the chart
// shows it) · no request fails · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fprun_cmds_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine, menuTexts } = require('./lib/menuLine.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const failed = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('response', (r) => { const u = r.url(); if (u.includes('/api/') && r.status() >= 400) failed.push(`${r.status()} ${u.replace(/^https?:\/\/[^/]+/, '')}`); });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const tab = p.locator('.core-ribbon-tabs [data-tab="win.fprun"]');
    check('no window of the kind: no tab of it', (await tab.count()) === 0);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const w = p.locator('[data-testid=fprun-body]').first();
    const wf = p.locator('.core-win', { has: w }).first(); // (step 11: the window's frame)
    await w.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    await w.click({ position: { x: 40, y: 10 } }); await p.waitForTimeout(200); // (the window in use)
    check('a window of the kind in use: its tab comes (REQ-리본-3)', (await tab.count()) === 1, await tab.count());
    const selNow = await p.locator('.core-ribbon-tabs [aria-selected=true]').getAttribute('data-tab');
    check(`S4-57 ①: it comes without the ribbon going to it (the tab shown: ${selNow})`, selNow !== 'win.fprun', selNow);
    const tabs = await p.locator('.core-ribbon-tabs [data-tab]').evaluateAll((e) => e.map((x) => x.dataset.tab));
    check(`its tab is at the right end, marked (S4-53 — after ${tabs[tabs.length - 2]})`, tabs[tabs.length - 1] === 'win.fprun' && tabs[tabs.length - 2] === 'tab.help' && (await tab.getAttribute('class')).includes('core-tab-context'), tabs);
    await tab.click(); await p.waitForTimeout(200);
    // an option as a command: NG — pressed as it is; a press sets the window's option and the chart follows
    const ng = p.locator('[data-cmd="opt.fprun.ng"]').first();
    const hid = () => wf.locator('[data-note=ng]').count();
    const before = [await ng.getAttribute('aria-pressed'), await hid()];
    await ng.click(); await p.waitForTimeout(1500);
    const after = [await ng.getAttribute('aria-pressed'), await hid()];
    check(`NG on the tab — pressed as the window's option (${before}) · a press sets it and the chart follows — "NG n개 숨김" (${after})`, before[0] === 'true' && before[1] === 0 && after[0] === 'false' && after[1] === 1, { before, after });
    await p.click('[data-cmd="opt.fprun.rows.modes"]'); await p.waitForTimeout(1500);
    const modes = await w.locator('[data-testid=fprun-label] b').first().textContent();
    check(`줄: 모드별 from the tab — the chart's rows by mode (first row "${modes}")`, modes && !/^FP\d/.test(modes.trim()), modes);
    await p.click('[data-cmd="opt.fprun.rows.cams"]'); await p.waitForTimeout(1200);
    // 전체 보기 (needs the drawing): a zoom made by the wheel goes
    const plot = await w.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.move(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5);
    const zk = await p.evaluate(() => (/Mac/.test(navigator.platform) ? 'Meta' : 'Control'));
    await p.keyboard.down(zk); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -60); await p.waitForTimeout(40); } await p.keyboard.up(zk);
    await p.waitForTimeout(600);
    const z1 = await w.locator('[data-testid=fprun]').getAttribute('data-zoom');
    await p.click('[data-cmd="fprun.full"]'); await p.waitForTimeout(800);
    const z2 = await w.locator('[data-testid=fprun]').getAttribute('data-zoom');
    check(`전체 보기 (the window does it): zoomed ${z1 ? 'yes' : 'no'} → ${z2 || 'the whole run'}`, !!z1 && !z2, { z1, z2 });
    // the quick menu on a bar: the window's rows
    await p.mouse.click(plot.x + plot.width * 0.45, plot.y + plot.height * 0.5, { button: 'right' }); await p.waitForTimeout(400);
    const items = await menuTexts(p); // (걸음 2-5 ②: a menu over twelve has lines one level down — every line read)
    check('the quick menu on a bar: Bar 보기에서 열기 · 이 bar 를 분석에서 빼기', items.some((x) => x.includes('Bar 보기에서 열기')) && items.some((x) => x.includes('이 bar 를 분석에서 빼기')), items);
    // S4-52: a pick's values under its name — "이상 bar ▸" opens 포함 · 제외 · 이상만 (the one in use marked); no bare value line
    // (걸음 2-5 ②: over twelve — the window's option lines under '이 창의 표시': opened first)
    const ownFold = p.locator('[data-testid=quick-menu] [data-cmd="own"]'); if (await ownFold.count()) { await ownFold.first().dispatchEvent('click'); await p.waitForTimeout(300); }
    const parent = p.locator('[data-testid=quick-menu] [aria-haspopup=menu][data-cmd^="opt.fprun."]', { hasText: '이상 bar' }).first(); // (the option's own line — a folded line holds its words too)
    await parent.hover(); await p.waitForTimeout(300);
    const pid = await parent.getAttribute('data-cmd'); // (its own list — beside it, wherever it sits: the top or under 이 창의 표시)
    const vals = await p.locator(`[data-testid=quick-menu] [data-sub="${pid}"] > [role=menuitemradio]`).evaluateAll((e) => e.map((x) => `${x.textContent.trim()}${x.getAttribute('aria-checked') === 'true' ? '*' : ''}`));
    const bare = await p.locator('[data-testid=quick-menu] > .core-menu-scroll > .core-menu-group > [role=menuitem]').evaluateAll((e) => e.map((x) => x.textContent.trim()));
    check(`S4-52: "이상 bar ▸" holds its values (${vals.join(' · ')}) · no bare value line at the top`, vals.length === 3 && vals[0].endsWith('*') && !bare.some((x) => ['포함', '제외', '이상만', '점', '선'].includes(x)), { vals, bare });
    await (await menuLine(p, 'fprun.dropBar')).click(); await p.waitForTimeout(1200);
    const cond = await wf.locator('[data-note=cond]').textContent({ timeout: 1000 }).catch(() => null);
    check(`이 bar 를 분석에서 빼기 → the group's analysis condition — the chart says it ("${(cond ?? '').slice(0, 40)}")`, !!cond, cond);
    // the window closed: its tab goes
    await tab.click(); await p.waitForTimeout(200); // (S4-57 ②: its tab shown when the window goes)
    await p.locator('.core-win', { has: p.locator('[data-testid=fprun-body]') }).first().locator('[data-cmd="win.close"]').click(); await p.waitForTimeout(600);
    const selEnd = await p.locator('.core-ribbon-tabs [aria-selected=true]').getAttribute('data-tab').catch(() => null);
    check(`S4-57 ②: the tab shown when its window went — back to 홈 (${selEnd})`, selEnd === 'tab.home', selEnd);
    check('the window closed: its tab goes', (await p.locator('[data-testid=fprun-body]').count()) === 0 && (await tab.count()) === 0, { windows: await p.locator('[data-testid=fprun-body]').count(), tab: await tab.count() });
    check(`no request failed (4xx · 5xx — ${failed.length})`, failed.length === 0, failed);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
