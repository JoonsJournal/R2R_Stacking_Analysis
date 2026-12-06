// 7단계 차례 5 걸음 4 (S7_차례5_걸음4_걸음0_넓은레벨 · 검토 S7-54 §3): 원인 흐름 — opened: the bands of the first two columns at once ·
// the head says the third column is not made ('칸 0 / b') · [판정의 쪽까지 계산] → the job runs (the head 'a / b 계산 중' — a
// picture) → done: every EP made ('칸 b 모두') · the sides' bands drawn · the window's numbers = the server's · ③ the untyped and
// unread folded at first, [보이기] draws them (S7-55 §1-1). Usage:
// NODE_PATH=frontend/node_modules node scripts/causeflow_check.cjs <base> [out dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.causeflow"]').first().click();
    const body = p.getByTestId('causeflow-body').first();
    await body.locator('[data-testid=causeflow-third]').waitFor({ timeout: 120000 }); await p.waitForTimeout(500);
    const total = Number(await body.getAttribute('data-total')), done0 = Number(await body.getAttribute('data-done'));
    const head0 = ((await body.locator('[data-testid=causeflow-third]').textContent()) ?? '');
    const sides0 = await body.locator('[data-testid=sankey-band][data-to^="s:"]').count();
    check(`① opened: EPs to compute ${total} · done ${done0} · head "${head0.slice(0, 50)}" · side bands ${sides0}(롤 3 미만 칸의 '판정 못 함'만)`, total > 0 && head0.includes(`${done0} / ${total}`), { total, done0, head0 });
    await body.locator('[data-testid=causeflow-go]').click(); await p.waitForTimeout(1500);
    const running = (await body.getAttribute('data-running')) === '1';
    if (OUT) await shot(p, { path: `${OUT}/S7_5_4_causeflow_running_d1920.png` });
    for (let i = 0; i < 720 && Number(await body.getAttribute('data-done')) < total; i++) await p.waitForTimeout(1000); // (검토 S7-132: until the job's end — 138 cells take ~4 min on the Mac; 12 min at most)
    await p.waitForTimeout(2500);
    const done = Number(await body.getAttribute('data-done')), head1 = ((await body.locator('[data-testid=causeflow-third]').textContent()) ?? '');
    const sides1 = await body.locator('[data-testid=sankey-band][data-to^="s:"]').count();
    const api = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id; return (await fetch(`/api/eqview/flowmany?dataset=${ds}`)).json(); });
    check(`② the job (running seen ${running}) → done ${done} / ${total} · head "${head1.slice(0, 40)}" · side bands ${sides1} = the server's ${api.links.filter((l) => l.to.startsWith('s:')).length}`,
      done === total && head1.includes('모두') && sides1 === api.links.filter((l) => l.to.startsWith('s:')).length && sides1 >= sides0, { done, total, head1, sides1 });
    if (OUT) await shot(p, { path: `${OUT}/S7_5_4_causeflow_done_d1920.png` });
    // ③ (검토 S7-55 §1-1): '찾은 유형 없음' · '아직 읽지 않음' folded at first (said in the head) · [보이기] draws them
    const hid = ((await body.locator('[data-testid=causeflow-hidden]').textContent()) ?? '');
    const none0 = await body.locator('[data-testid=sankey-band][data-to="k:none"]').count();
    await body.locator('[data-testid=causeflow-all]').click(); await p.waitForTimeout(500);
    await p.waitForFunction(() => document.querySelectorAll('[data-testid=sankey-band][data-to="k:none"]').length > 0, null, { timeout: 30000 }).catch(() => {});
    const none1 = await body.locator('[data-testid=sankey-band][data-to="k:none"]').count();
    check(`③ folded: "${hid.slice(0, 60)}" · bands into 찾은 유형 없음 ${none0} → [보이기] ${none1}`, hid.includes('찾은 유형 없음') && none0 === 0 && none1 > 0, { hid, none0, none1 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 3 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
