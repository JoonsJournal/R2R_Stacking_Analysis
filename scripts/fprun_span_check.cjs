// Stage 4 S4-64 (U-7 · RC8 묶음 B — review S4-30 §1): while a span is chosen the point lives inside it — in the 2판 frame,
// where the span and the point are the sync group's choice (not the old app's link — rc8_span.spec does not reach it):
// a point outside a new span goes · a click inside moves the point and the span stays · the group's other window shows
// both · a click outside chooses nothing · a new span around the point keeps it. Read from the frames' notes (the
// point · the span — their words also in the notes' tips when a window is narrow).
// Usage: NODE_PATH=frontend/node_modules node scripts/fprun_span_check.cjs <base url>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]');
    await W.openN(p, 'fprun', 2); // (rc5 #1: one, then 새 창으로 복제 — the ribbon brings an open one forward)
    const bodies = p.locator('[data-testid=fprun-body]');
    for (let i = 0; i < 2; i++) await bodies.nth(i).locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 });
    await p.waitForTimeout(2000);
    const winOf = (i) => p.locator('.core-win:has([data-testid=fprun-body])').nth(i);
    const said = async (i) => { const w = winOf(i); return `${await w.innerText()} ${(await w.locator('[data-tip]').evaluateAll((e) => e.map((x) => x.getAttribute('data-tip')).join(' ')))}`; };
    const pt = async (i) => (/점: (Bar\d+ · \d+층)/.exec(await said(i)) ?? [])[1] ?? '';
    // (12/2 — the frame shortens a note when its line is full (data-short · '선택' alone); its whole words stay in aria-label —
    //  on a big data set the span's words are long and the point's take the room: read the note itself)
    const span = async (i) => { const n = winOf(i).locator('[data-note=sel]').first(); const al = (await n.count()) ? (await n.getAttribute('aria-label')) ?? '' : '';
      return (/선택: ([^|\n]*?층(?: ~ [^|\n]*?층)?)/.exec(al || await said(i)) ?? [])[1] ?? ''; };
    const cv = await bodies.nth(0).locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    const at = (f) => ({ x: cv.x + cv.width * f, y: cv.y + cv.height / 2 });
    const click = async (f) => { await p.mouse.click(at(f).x, at(f).y); await p.waitForTimeout(700); };
    const drag = async (f0, f1) => { await p.mouse.move(at(f0).x, at(f0).y); await p.mouse.down(); await p.mouse.move(at(f1).x, at(f1).y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(900); };
    await click(0.15);
    const p0 = await pt(0);
    await drag(0.4, 0.6);
    const s1 = await span(0), p1 = await pt(0);
    check(`a point (${p0}) outside a new span (${s1}) goes`, !!p0 && !!s1 && p1 === '', { p0, s1, p1 });
    await click(0.5);
    const inside = await pt(0), s2 = await span(0);
    check(`a click inside the span: a point there (${inside}) · the span stays (${s2})`, !!inside && s2 === s1, { inside, s2 });
    { // (S7-65 §2 ①: a shortened note — the tooltip shows its whole words)
      const n = winOf(0).locator('[data-note=sel][data-short]').first();
      if (await n.count()) {
        await n.hover(); await p.waitForTimeout(900);
        const tipText = ((await p.locator('[role=tooltip], .core-tip').first().innerText().catch(() => '')) ?? '').replace(/\n/g, ' ');
        check(`the span's note shortened ('선택') — its tooltip says it all ("${tipText.slice(0, 60)}")`, /층 ~ .*층/.test(tipText), { tipText });
      } else console.log('  (the span note fits — not shortened here)');
    }
    const o = [await pt(1), await span(1)];
    check(`the group's other window shows both (${o[0]} · ${o[1]})`, o[0] === inside && o[1] === s2, o);
    await click(0.85);
    const p3 = await pt(0), s3 = await span(0);
    check(`a click outside the span chooses nothing (the point ${p3} · the span ${s3})`, p3 === inside && s3 === s2, { p3, s3 });
    await drag(0.45, 0.55);
    const p4 = await pt(0), s4 = await span(0);
    check(`a new span around the point (${s4}) keeps it (${p4})`, p4 === inside && !!s4 && s4 !== s2, { p4, s4 });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
