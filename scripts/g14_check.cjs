// 판 14 — 요인 폭포 한 장 (검토 S8-10 §3 · rc9): the switch barcause on (this PC) → the 요인 폭포 window on a bar whose grade
// changes ① the head's four (grade · branch · main factor · decisive point) ② a waterfall row's check = ② 만약's chip (one value) ·
// the grade boxes · ○ → ● ③ ① 결정 카메라: the decisive corner = the head's decisive point · the rates smallest first (eight) ④ ③ Datum:
// three dots · one line ⑤ [자세히 ▸] → the panel's own form · [◂ 한 장으로] back ⑥ 1366: the three panels fold (two rows) · no side
// scroll · switch off → the panel as before. 검토 S8-12 G-1 · G-2 · G-3 · G-4 · G-6 · G-7 (G-5: the usual words only with a usual tick). 검토 S8-13e G-9 (the main factor on at the first open) · G-5 (no "흰 금"). Pictures (OUT): CMP_G14 dark 1920 · light 1366.
// Usage: node scripts/g14_check.cjs <base> [out]   (the big copy)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
async function open(b, w, h, scheme, on = true) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
  await ctx.addInitScript((v) => { if (v) localStorage.removeItem('anda.baro.cardPlate.barcause'); else localStorage.setItem('anda.baro.cardPlate.barcause', '0'); }, on); // (검토 S8-13e §1: on = the first value now · off = this PC's '0')
  const p = await ctx.newPage(); p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
  await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  for (let i = 0; i < 2 && (await p.evaluate(() => document.documentElement.dataset.theme)) !== scheme; i++) { await p.click('[data-cmd="theme"]').catch(() => {}); await p.waitForTimeout(400); }
  if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
  await W.closeAll(p);
  const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
  await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(600); await row(5, 5).click(); await p.waitForTimeout(400); // (Bar6 of the big copy's first roll — its grade changes)
  await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barcause"]').first().click();
  await p.getByTestId(on ? 'g14' : 'cause-waterfall').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(2000);
  return p;
}
const shot = async (target, name) => { if (!OUT) return; const p = target.page(), vs = p.viewportSize(); await p.setViewportSize({ width: vs.width, height: 2000 }); await p.waitForTimeout(1200); // (the whole plate — not cut by the window's height)
  const { shot: s } = require('./shot_guard.cjs'); await s(target, { path: `${OUT}/${name}.png` }); await p.setViewportSize(vs); await p.waitForTimeout(800); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const p = await open(b, 1920, 1200, 'dark'), g = p.getByTestId('g14').first();
    const head = await g.evaluate((el) => ['g14-grade', 'g14-branch', 'g14-main', 'g14-point'].map((k) => (el.querySelector(`[data-testid=${k}]`)?.textContent ?? '').replace(/\s+/g, ' ').trim()));
    check(`① 머리 넷: ${head.join(' | ')}`, head.every((x) => x.length > 0) && /→|[A-E]/.test(head[0]), head);
    // 검토 S8-13e G-9: at the first open the main factor's line is on — the 만약 shows its grade at once (no empty panel)
    await p.waitForTimeout(4000);
    const wiNow = async () => ({ chips: await g.getByTestId('g14-wi-chip').count(), from: await g.getByTestId('g14-wi-from').count(), to: await g.getByTestId('g14-wi-to').count(), scale: await g.getByTestId('g14-wi-scale').count(),
      on: await g.locator('[data-testid=g14-wf] [data-testid=wf-check][data-on="1"]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-key'))) });
    const w0 = await wiNow(), mainName = (head[2] ?? '').split(' −')[0];
    const chip0 = (await g.getByTestId('g14-wi-chip').first().innerText().catch(() => '')).trim();
    check(`G-9 처음 열 때 주 요인 켬 — 칩 '${chip0}' · 머리 '${mainName}' · 등급 상자 ${w0.from + w0.to}`, w0.chips === 1 && w0.from === 1 && w0.to === 1 && w0.scale === 1 && !!mainName && chip0.includes(mainName), { w0, mainName, chip0 });
    const k2 = await g.locator('[data-testid=g14-wf] [data-testid=wf-check][data-on="0"]').first().getAttribute('data-key'); // (held by its key — the 'off' list changes on the click)
    const wc = g.locator(`[data-testid=g14-wf] [data-testid=wf-check][data-key="${k2}"]`); await wc.click(); await p.waitForTimeout(4000);
    const wi = { ...(await wiNow()), clicked: await wc.getAttribute('data-on') };
    await wc.click(); await p.waitForTimeout(4000); const wBack = await wiNow();
    check(`② 폭포 줄 체크 → 만약의 칩 ${wi.chips} · 등급 상자 ${wi.from + wi.to} · 눈금 ${wi.scale} · 다시 끄면 칩 ${wBack.chips}`, wi.clicked === '1' && wi.chips === 2 && wi.from === 1 && wi.to === 1 && wi.scale === 1 && wBack.chips === 1, { wi, wBack });
    const white = await g.evaluate((el) => (el.textContent ?? '').includes('흰 금'));
    check(`G-5 머리글에 '흰 금' 없음(세로 금)`, !white, {});
    await shot(g, 'CMP_G14_BarCause_dark_1920');
    const cam = await g.evaluate((el) => ({ dec: el.querySelector('[data-testid=g14-cam-corner][data-dec="1"]')?.getAttribute('data-ch') ?? null, n: Number(el.querySelector('[data-testid=g14-cam-rates]')?.getAttribute('data-n') ?? 0),
      head: (el.querySelector('[data-testid=g14-point]')?.textContent ?? '').trim() }));
    check(`③ 결정 카메라 ${cam.dec} = 머리 '${cam.head.slice(0, 12)}' · 마진율 ${cam.n} 개`, !!cam.dec && cam.head.startsWith(cam.dec) && cam.n >= 4, cam);
    const dt = { dots: await g.getByTestId('g14-base-dot').count(), line: (await g.getByTestId('g14-datum-line').first().innerText().catch(() => '')).trim() };
    check(`④ Datum 점 ${dt.dots} · '${dt.line}'`, dt.dots === 3 && dt.line.length > 0, dt);
    // 검토 S8-12 G-1 ~ G-7: the dots on the same scale as the lines · the whisker seen · the cloud's points · the main factor's group open ·
    // the gap at the rate's end · the 만약's words inside their box
    const s12 = await g.evaluate((el) => {
      const dots = [...el.querySelectorAll('[data-testid=g14-base-dot]')].map((d) => { const row = d.closest('svg'); const lim = (gg) => Number(row.querySelector(`[data-testid=g14-base-lim][data-g="${gg}"]`)?.getAttribute('data-x') ?? NaN);
        return { v: Number(d.getAttribute('data-v')), x: Number(d.getAttribute('data-x')), g: d.getAttribute('data-g'), xA: lim('A'), xB: lim('B'), xC: lim('C') }; });
      const lims = {}; for (const t of el.querySelectorAll('[data-testid=g14-wf] .waterfall text')) { const m = /^([ABC]) (\d+(\.\d+)?)$/.exec(t.textContent.trim()); if (m) lims[m[1]] = Number(m[2]); }
      const side = (d) => ['A', 'B', 'C'].every((gg) => lims[gg] == null || Number.isNaN(d['x' + gg]) || (d.v >= lims[gg]) === (d.x >= d['x' + gg]));
      const se = el.querySelector('[data-testid=g14-se]'), seW = se ? Number(se.getAttribute('data-x2')) - Number(se.getAttribute('data-x1')) : null;
      const main = (el.querySelector('[data-testid=g14-main]')?.textContent ?? '').replace(/\s*[−-][\d.]+\s*%p.*/, '').trim();
      const openG = [...el.querySelectorAll('[data-testid=g14-wf] [data-testid=cause-group][data-open="1"]')].length;
      const facts = [...el.querySelectorAll('[data-testid=g14-wf] [data-testid=cause-factor]')].map((f) => f.getAttribute('data-name') ?? '');
      const gap = el.querySelector('[data-testid=g14-wf] [data-testid=cause-rate] [data-testid=g14-gap]');
      const wiBox = el.querySelector('[data-testid=g14-wi-scale] svg')?.getBoundingClientRect();
      const wiIn = ['g14-wi-a', 'g14-wi-b'].every((k) => { const t = el.querySelector(`[data-testid=${k}]`)?.getBoundingClientRect(); return !t || !wiBox || (t.top >= wiBox.top - 0.5 && t.bottom <= wiBox.bottom + 0.5); });
      const [ra, rb] = ['g14-wi-a', 'g14-wi-b'].map((k) => el.querySelector(`[data-testid=${k}]`)?.getBoundingClientRect());
      const apart = !ra || !rb || ra.right <= rb.left + 0.5 || rb.right <= ra.left + 0.5;
      return { dots, side: dots.every(side), seW, pts: el.querySelectorAll('[data-testid=g14-cloud] [data-testid=cloud-pt]').length,
        spread: Math.max(0, ...[...el.querySelectorAll('[data-testid=g14-cloud] [data-testid=cloud-side]')].map((sd) => { const d = sd.querySelector('[data-testid=cloud-datum]')?.getBoundingClientRect(); if (!d) return 0;
          const cx = d.left + d.width / 2, cy = d.top + d.height / 2; return Math.max(0, ...[...sd.querySelectorAll('[data-testid=cloud-pt]')].map((c) => { const r = c.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy); })); })), ptsNone: el.querySelectorAll('[data-testid=g14-cloud] [data-testid=cloud-none]').length,
        main, openG, mainShown: facts.some((n) => main && n.includes(main)), gap: gap?.textContent ?? null, wiIn, apart };
    });
    check(`G-1 Datum 점이 제 등급 쪽에(${s12.dots.map((d) => `${d.v.toFixed(1)}${d.g}`).join(' · ')}) · x(점) < x(A) 인 B 점`, s12.dots.length === 3 && s12.side, s12.dots);
    check(`G-2 수염 폭 ${s12.seW == null ? '—' : s12.seW.toFixed(0)} px`, s12.seW == null || s12.seW >= 12, s12.seW);
    check(`G-3 구름의 층 점 ${s12.pts} · ✕ 에서 가장 먼 점 ${s12.spread.toFixed(0)} px${s12.ptsNone ? ' · 없음 줄' : ''}`, (s12.pts > 0 && s12.spread >= 15) || s12.ptsNone === 1, s12);
    check(`G-4 주 요인 '${s12.main}' 의 묶음 펼침(${s12.openG}) · 그 줄 보임`, s12.openG >= 1 && s12.mainShown, s12);
    check(`G-6 문턱 말이 결정 점 마진율 줄 끝에: '${s12.gap}'`, !!s12.gap, s12.gap);
    check(`G-7 만약의 두 수 — 상자 안 ${s12.wiIn} · 안 겹침 ${s12.apart}`, s12.wiIn && s12.apart, s12);
    await g.getByTestId('g14-more').click(); await p.waitForTimeout(1200);
    const old = { wf: await p.getByTestId('cause-waterfall').count(), back: await p.getByTestId('g14-back').count() };
    await p.getByTestId('g14-back').first().click().catch(() => {}); await p.waitForTimeout(1200);
    check(`⑤ [자세히 ▸] → 지금 꼴(폭포 ${old.wf}) · [◂ 한 장으로] → 판 14 ${await p.getByTestId('g14').count()}`, old.wf >= 1 && old.back === 1 && (await p.getByTestId('g14').count()) === 1, old);
    await p.context().close();
    const q = await open(b, 1366, 900, 'light'), qg = q.getByTestId('g14').first();
    const geo = await qg.evaluate((el) => { const ps = [...el.querySelectorAll('[data-testid=g14-cam], [data-testid=g14-whatif], [data-testid=g14-datum]')].map((x) => Math.round(x.getBoundingClientRect().top)); const body = el.closest('.core-win-body') ?? el.parentElement;
      return { rows: new Set(ps).size, scroll: body ? body.scrollWidth > body.clientWidth + 1 : false }; });
    check(`⑥ 1366 — 아래 세 패널 ${geo.rows} 줄 · 옆 스크롤 ${geo.scroll}`, geo.rows === 2 && !geo.scroll, geo);
    await shot(qg, 'CMP_G14_BarCause_light_1366');
    await q.context().close();
    const o = await open(b, 1920, 1200, 'dark', false);
    check(`⑦ 스위치 꺼짐 → 지금 꼴(판 14 ${await o.getByTestId('g14').count()} · 폭포 ${await o.getByTestId('cause-waterfall').count()})`, (await o.getByTestId('g14').count()) === 0 && (await o.getByTestId('cause-waterfall').count()) >= 1, {});
    await o.context().close();
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 15 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
