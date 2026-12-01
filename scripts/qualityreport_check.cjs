// 7단계 차례 8 걸음 2 (S7_차례8_걸음0_보고서_옵션 §1-1 · 검토 S7-55 §2): the ribbon's 품질 보고서 in the 2판 — ① one equipment
// picked → a job (the frame's list) → the file: rc8's 설비 · 롤 · bar then 현상 지도 · 설비 순위 · 실험 후보 · 조건, and its
// equipment sheet holds that equipment only · ② the line is not the old frame's (no ↗) · no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/qualityreport_check.cjs <base> [img dir] [equipment]
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.argv[4] || 'EQ008';
const PY = `import sys, zipfile, re
z = zipfile.ZipFile(sys.argv[1])
names = re.findall(r'<sheet [^>]*name="([^"]+)"', z.read('xl/workbook.xml').decode())
ss = z.read('xl/sharedStrings.xml').decode() if 'xl/sharedStrings.xml' in z.namelist() else ''
s1 = z.read('xl/worksheets/sheet1.xml').decode()
print('|'.join(names)); print(sorted(set(re.findall(r'EQ\\d{3}', ss + s1))))`;
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, acceptDownloads: true })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(500);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    const cmd = p.locator('.core-ribbon [data-cmd="baro.eq.report"]').first();
    const badge = await cmd.locator('.core-badge').count(), badgeOld = await p.locator('.core-ribbon [data-cmd="baro.eq.timeline"]').first().locator('.core-badge').count();
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 180000 }), cmd.click()]);
    const file = await dl.path();
    const [names, eqs] = execFileSync('python3', ['-I', '-c', PY, file]).toString().trim().split('\n');
    check(`① ${EQ} picked → "${dl.suggestedFilename()}" · sheets ${names} · equipment in 설비 ${eqs}`,
      names === '설비|롤|bar|현상 지도|설비 순위|실험 후보|조건' && eqs === `['${EQ}']`, { names, eqs });
    check(`② the line is the 2판's (old-frame mark ${badge} · 타임라인's ${badgeOld})`, badge === 0 && badgeOld > 0, { badge, badgeOld });
    if (OUT) await shot(p, { path: `${OUT}/S7_8_2_quality_report_d1920.png` });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 2 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
