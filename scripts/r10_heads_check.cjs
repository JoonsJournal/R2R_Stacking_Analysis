// rc10 (U-187 · rc10_todo 차례 13 ~ 17): the results' heads — words became small pictures next to them: 설비 요약 '결과' effect
// bar (#8). Each picture is compared with the same answer's numbers (data-*), at 1920 and 1366 (nothing cut).
// Needs a DB-like data set (margins) — the big copy. Usage: node scripts/r10_heads_check.cjs <base> [outDir]   env: EQ · ONLY (e.g. "8")
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.env.EQ || '';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean), want = (n) => !ONLY.length || ONLY.includes(String(n));
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
const close = (a, b, e = 0.6) => Math.abs(Number(a) - Number(b)) <= e;
const cutIn = (el) => { const pane = (el.closest('[role=tabpanel]') ?? document.body).getBoundingClientRect(), out = [];
  for (const s of el.querySelectorAll('svg, span, b')) { const r = s.getBoundingClientRect(); if (r.width && (r.right > pane.right + 1 || r.left < pane.left - 1)) out.push(s.tagName); }
  return out; };

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    for (const vw of [1920, 1366]) {
      const ctx = await b.newContext({ viewport: { width: vw, height: vw === 1920 ? 1065 : 768 }, colorScheme: 'dark' });
      const p = await ctx.newPage(), tag = `@${vw}`;
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
      await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
      if (EQ) { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(500); }
      const detail = async () => { if (!(await p.locator('[role=tab][id=dtab-result]').count())) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(600); }
        await p.locator('[role=tab][id=dtab-result]').first().click(); await p.waitForTimeout(900); };
      // ── #8 설비 요약 '결과': the effect as one interval bar (● = effect · line = ci_lo ~ ci_hi · a tick at 0)
      if (want(8)) {
        await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(300);
        await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click();
        await p.getByTestId('eqsummary-body').waitFor({ timeout: 60000 }); await detail();
        const rs = p.getByTestId('eqsummary-result').first(); await rs.waitFor({ timeout: 60000 });
        const eq = await rs.getAttribute('data-eq'), ds = await p.getByTestId('eqsummary-body').first().getAttribute('data-ds');
        const api = await p.evaluate(async ([e, d]) => (await (await fetch(`/api/compare/equip/${encodeURIComponent(e)}?cut=C&dataset=${d}`)).json()), [eq, ds]);
        const e = api.available ? api.effect : null;
        if (!e) check(`#8 설비 요약 effect${tag}: ${eq} has no effect — no bar`, (await p.getByTestId('eqsummary-effect').count()) === 0, null);
        else {
          await p.getByTestId('eqsummary-effect-bar').waitFor({ timeout: 30000 });
          const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)();
            const s = el.querySelector('[data-testid=eqsummary-effect-bar]'), m = Number(s.dataset.m), x0 = Number(s.dataset.x0), w = Number(s.dataset.w);
            const ci = s.querySelector('[data-testid=eqsummary-effect-ci]'), dot = s.querySelector('[data-testid=eqsummary-effect-dot]');
            const z = s.querySelector('[data-testid=eqsummary-effect-zero]');
            return { svgs: el.querySelectorAll('svg').length, effect: s.dataset.effect, lo: s.dataset.lo, hi: s.dataset.hi, cls: s.dataset.cls,
              cx: dot ? Number(dot.getAttribute('cx')) : null, x1: ci ? Number(ci.getAttribute('x1')) : null, x2: ci ? Number(ci.getAttribute('x2')) : null,
              zx: z ? Number(z.getAttribute('x1')) : null, m, x0, w,
              lines: el.querySelector('[data-testid=eqsummary-effect]').querySelectorAll('.t-body').length, cut: cut(el) }; }, cutIn.toString());
          const X = (v) => g.x0 + Math.max(0, Math.min(1, (v + g.m) / (2 * g.m))) * g.w;
          const ok = g.svgs === 1 && close(g.effect, e.effect, 1e-9) && close(g.lo, e.ci_lo, 1e-9) && close(g.hi, e.ci_hi, 1e-9) && g.cls === e.cls
            && close(g.cx, X(e.effect)) && close(g.x1, X(e.ci_lo)) && close(g.x2, X(e.ci_hi)) && close(g.zx, X(0)) && g.zx > g.x0 && g.zx < g.x0 + g.w && g.lines <= 1 && g.cut.length === 0;
          check(`#8 설비 요약 effect${tag} ${eq}: one bar · ● ${Number(g.effect).toFixed(2)} = effect · ends ${Number(g.lo).toFixed(2)} ~ ${Number(g.hi).toFixed(2)} = ci · 0 tick inside · ${g.cls} = cls · number lines ${g.lines} · cut ${g.cut.length}`, ok, { g, e });
          if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_8_eqsummary_effect_d1920.png` });
        }
        await W.closeAll(p);
      }
      await ctx.close();
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
