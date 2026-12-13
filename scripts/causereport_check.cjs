// 7단계 차례 8 걸음 1 (S7_차례8_걸음0_보고서_옵션 §1-2 · 검토 S7-55 §2): the 원인 분석 window's report — ① the ribbon's
// [보고서 복사] copies the window's report: rc8's text first, then '[어골도 · Sankey]' with one fishbone and one Sankey line per
// family (the families = the server's) · ② the ribbon's [Markdown 으로] saves the same text (원인분석_<EQ>_<M>_<day>.md) ·
// ③ with no 원인 분석 window in use [보고서 복사] goes to the old frame as before (the line's badge) · no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/causereport_check.cjs <base> [img dir] [equipment]
const fs = require('fs');
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.argv[4] || 'EQ008'; // (DB 사본: a family found on its rolls)
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
    const copyCmd = p.locator('.core-ribbon [data-cmd="baro.cause.copy"]').first(), mdCmd = p.locator('.core-ribbon [data-cmd="baro.export.md"]').first();
    const off0 = { copyOld: (await copyCmd.getAttribute('aria-disabled')) ?? '', md: (await mdCmd.getAttribute('aria-disabled')) ?? '' };
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(500);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    const nr = Math.min(3, await p.locator('[role=treeitem][aria-level="4"]').count());
    await row(4, 0).click(); for (let i = 1; i < nr; i++) await row(4, i).click({ modifiers: [MOD] }); await p.waitForTimeout(400);
    await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    const body = p.getByTestId('cause-body').first();
    await body.locator('[data-testid=cause-found]').waitFor({ timeout: 90000 }); await p.waitForTimeout(800);
    const eq = await body.getAttribute('data-eq'), rolls = (await body.getAttribute('data-rolls')).split(',').filter(Boolean), ds = await body.getAttribute('data-ds');
    const api = await p.evaluate(async ([e, r, d]) => (await fetch(`/api/equipments/${e}/cause?rolls=${r.join(',')}&dataset=${d}`)).json(), [eq, rolls, ds]);
    await copyCmd.click(); await p.waitForTimeout(600);
    const text = await p.evaluate(() => navigator.clipboard.readText());
    const head = text.split('\n')[0], fams = api.families ?? [];
    const sec = text.split('\n[어골도 · Sankey]\n')[1] ?? '';
    const fishN = (sec.match(/^ {2}어골도 큰 뼈: /gm) || []).length, sankN = (sec.match(/^ {2}Sankey\(추정\): /gm) || []).length;
    check(`① [보고서 복사] (${eq} · 롤 ${rolls.length}): head "${head.slice(0, 40)}" · families ${fams.length}${fams.length ? '' : ` (verdict "${api.verdict}" in the text ${text.includes(api.verdict ?? '¤')})`} · fishbone lines ${fishN} · Sankey lines ${sankN}`,
      head.startsWith(`[원인 분석] ${eq} · 롤 ${rolls.length}개`) && (fams.length > 0 ? fishN === fams.length && sankN === fams.length && fams.every((f) => text.includes(`- ${f.title}: ${f.verdict}`))
        : !!api.verdict && text.includes(api.verdict) && fishN === 0 && sankN === 0) /* (12/2: a data set where no candidate fits the prior — '사전에 맞는 후보가 없음', no family: the report says that) */, { head, n: fams.length, fishN, sankN });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), mdCmd.click()]);
    const md = fs.readFileSync(await dl.path(), 'utf8'), fname = dl.suggestedFilename();
    check(`② [Markdown 으로]: "${fname}" · holds the copied text ${md.includes(text)}`, /^원인분석_EQ\d+(_.+)?_\d{4}-?\d{2}-?\d{2}\.md$/.test(fname) /* (U-178: the target is the equipment — no model in the name) */ && md.includes(text), { fname });
    check(`③ before a 원인 분석 window: [보고서 복사] the old frame's (off: "${off0.copyOld}") · [Markdown 으로] off "${off0.md}"`, off0.md === 'true', off0);
    if (OUT) await shot(p, { path: `${OUT}/S7_8_1_cause_report_d1920.png` });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 3 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
