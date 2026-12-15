// 검토 S8-9a Q-3 (field 12/15b — the what-if inside the factor waterfall hid under small words; U-162's line left): the 요인 폭포
// window on one bar ① the section's title at the level of '원인 — 등급 변화' (the same font size · weight) · '가정 — 실제 판정이
// 아님' · the hint when nothing is checked ② a check before a waterfall row = the section's check (one value, both ways) ③ the
// result as big numbers (grade boxes · MARGIN a → b · the layer the grade changed) · the waterfall after at the same width ④
// [이 설비 × 모델 전체에서 ▸] → the 만약 보기 window with the chip P2 · no job until [계산] ⑤ 1366 — no side scroll. Pictures (OUT):
// dark 1920 · light 1366. Usage: node scripts/barcause_whatif_check.cjs <base> [out]   (the big copy)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
async function start(b, w, h, scheme) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
  await ctx.addInitScript(() => { try { localStorage.setItem('anda.baro.cardPlate.barcause', '0'); } catch { /* */ } }); // (검토 S8-13e §1: 판 14 is on at first — this check keeps rc8's waterfall checked; g14_check checks the plate)
  const p = await ctx.newPage(); p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
  const posts = []; p.on('request', (r) => { if (r.method() === 'POST' && /\/assume\/(run|prepare|first)/.test(r.url())) posts.push(r.url()); });
  await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  for (let i = 0; i < 2 && (await p.evaluate(() => document.documentElement.dataset.theme)) !== scheme; i++) { await p.click('[data-cmd="theme"]').catch(() => {}); await p.waitForTimeout(400); }
  if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
  await W.closeAll(p);
  const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
  await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(600); await row(5, 2).click(); await p.waitForTimeout(400);
  await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barcause"]').first().click();
  const body = p.getByTestId('barcause-body').last(); await body.getByTestId('cause-waterfall').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
  return { p, body, posts };
}
const shot = async (target, path) => { if (!OUT) return; const { shot: s } = require('./shot_guard.cjs'); await s(target, { path: `${OUT}/${path}.png` }); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const { p, body, posts } = await start(b, 1920, 1200, 'dark');
    const font = (loc) => loc.evaluate((e) => { const c = getComputedStyle(e); return `${c.fontSize}|${c.fontWeight}`; });
    const fCause = await font(body.locator('.cause-panel .panel-title').first()), title = body.getByTestId('whatif-title').first();
    const fWhat = (await title.count()) ? await font(title) : null;
    const hint = (await body.getByTestId('whatif-after-none').first().innerText().catch(() => '')).trim(), assume = (await body.getByTestId('whatif-assume').first().innerText().catch(() => '')).trim();
    check(`① 제목 '${(await title.innerText().catch(() => '')).trim()}' ${fWhat} = '원인 — 등급 변화' ${fCause} · '${assume}' · 처음 '${hint.slice(0, 30)}…'`, !!fWhat && fWhat === fCause && /실제 판정이 아님/.test(assume) && /체크를 켜면/.test(hint), { fCause, fWhat });
    // ② the waterfall's check = the section's
    const wc = body.locator('[data-testid=cause-waterfall] [data-testid=wf-check]').first(), key = await wc.getAttribute('data-key');
    await wc.click(); await p.waitForTimeout(2500);
    const sec = body.locator(`[data-testid=whatif-group][data-key="${key}"], [data-testid=whatif-factor][data-key="${key}"]`).first();
    const both1 = { wf: await wc.getAttribute('data-on'), sec: await sec.isChecked().catch(() => null) };
    await sec.uncheck().catch(() => {}); await p.waitForTimeout(800);
    const both2 = { wf: await body.locator(`[data-testid=cause-waterfall] [data-testid=wf-check][data-key="${key}"]`).first().getAttribute('data-on'), sec: await sec.isChecked().catch(() => null) };
    check(`② 폭포 줄의 체크(${key}) 켬 → 아래 체크 ${both1.sec} · 아래에서 끔 → 폭포 ${both2.wf}`, both1.wf === '1' && both1.sec === true && both2.wf === '0' && both2.sec === false, { both1, both2 });
    // ③ the big numbers
    await sec.check(); await body.getByTestId('whatif-result').first().waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(2500);
    const g = body.getByTestId('whatif-grades').first(), gr = { from: await g.getAttribute('data-from').catch(() => null), to: await g.getAttribute('data-to').catch(() => null), boxes: await g.locator('.grade-box').count() };
    const mg = (await body.getByTestId('whatif-margin').first().innerText().catch(() => '')).trim(), ly = (await body.getByTestId('whatif-layers').first().innerText().catch(() => '')).trim();
    const wA = await body.getByTestId('whatif-after-waterfall').first().evaluate((e) => Math.round(e.getBoundingClientRect().width)).catch(() => null), w0 = await body.getByTestId('cause-waterfall').first().evaluate((e) => Math.round(e.getBoundingClientRect().width));
    check(`③ 등급 상자 ${gr.boxes} (${gr.from} → ${gr.to}) · '${mg}' · '${ly}' · 개선 뒤 폭포 너비 ${wA} = ${w0}`, gr.boxes === 2 && /→/.test(mg) && (/→/.test(ly) || /등급 변화 없음/.test(ly)) && wA === w0 /* (S8-10 §2-2: none before and after — one word) */, { gr, mg, ly, wA, w0 });
    await body.getByTestId('whatif').first().scrollIntoViewIfNeeded(); await shot(p, 'S8g_Q3_barcause_whatif_dark_1920');
    // ④ the two 만약 joined
    const n0 = posts.length, wb = body.getByTestId('whatif-whole').first();
    await wb.click(); const wi = p.getByTestId('whatif-body').last(); await wi.waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(2000);
    const chips = await wi.getByTestId('wi7-chip').evaluateAll((xs) => xs.map((x) => x.dataset.kind)).catch(() => []);
    const p2 = await wi.getByTestId('wi-p2').isChecked().catch(() => null);
    check(`④ [이 설비 × 모델 전체에서 ▸] → 만약 보기 · 칩 ${chips.join(',') || (p2 ? 'P2(체크)' : '—')} · 일 ${posts.length - n0}`, (chips.includes('P2') || p2 === true) && posts.length === n0, { chips, p2 });
    await p.context().close();
    // ⑤ 1366 light
    const q = await start(b, 1366, 768, 'light');
    await q.body.locator('[data-testid=cause-waterfall] [data-testid=wf-check]').first().click(); await q.p.waitForTimeout(3000);
    const geo = await q.body.evaluate((el) => ({ scroll: el.scrollWidth > el.clientWidth + 1, over: [...el.querySelectorAll('[data-testid=whatif] *')].filter((e) => e.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).length }));
    check(`⑤ 1366 밝게 — 옆 스크롤 ${geo.scroll} · 넘친 것 ${geo.over}`, !geo.scroll && geo.over === 0, geo);
    await q.body.getByTestId('whatif').first().scrollIntoViewIfNeeded(); await shot(q.p, 'S8g_Q3_barcause_whatif_light_1366');
    await q.p.context().close();
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 5 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
