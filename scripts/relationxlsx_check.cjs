// 7단계 차례 8 걸음 3 (S7_차례8_걸음0_보고서_옵션 §1-3 · 검토 S7-55 §2): 관계 보기 → the ribbon's 'Excel 로' — ① the file's rows =
// the window's table rows, in its order (the parameter names) · sheets 관계 · 조건 · ② before the table is here the line is off
// (no window: off with why) · no page error. Usage: NODE_PATH=frontend/node_modules node scripts/relationxlsx_check.cjs <base> [img dir]
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
const PY = `import sys, zipfile, re, json
z = zipfile.ZipFile(sys.argv[1])
names = re.findall(r'<sheet [^>]*name="([^"]+)"', z.read('xl/workbook.xml').decode())
ss = re.findall(r'<si>(.*?)</si>', z.read('xl/sharedStrings.xml').decode(), re.S) if 'xl/sharedStrings.xml' in z.namelist() else []
txt = lambda s: ''.join(re.findall(r'<t[^>]*>([^<]*)</t>', s))
sh = z.read('xl/worksheets/sheet1.xml').decode()
first = []
for row in re.findall(r'<row [^>]*>(.*?)</row>', sh, re.S)[1:]:
    c = re.search(r'<c r="A\\d+"([^>]*)>(.*?)</c>', row, re.S)
    if not c: first.append(None); continue
    v = re.search(r'<v>([^<]*)</v>', c.group(2)); t = re.search(r'<is>(.*?)</is>', c.group(2), re.S)
    first.append(txt(ss[int(v.group(1))]) if 't="s"' in c.group(1) and v else txt(t.group(1)) if t else (v.group(1) if v else None))
print(json.dumps({'names': names, 'first': first}, ensure_ascii=False))`;
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, acceptDownloads: true })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.waitForTimeout(200);
    const x = p.locator('.core-ribbon [data-cmd="baro.export.xlsx"]').first();
    const off0 = (await x.getAttribute('aria-disabled')) ?? '';
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.relation"]').first().click();
    const body = p.getByTestId('relation-body').first();
    await body.locator('[data-testid=relation-table]').waitFor({ timeout: 180000 }); await p.waitForTimeout(500);
    const shown = await body.locator('[data-testid=relation-row] td:first-child b').allInnerTexts();
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.waitForTimeout(200);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), x.click()]);
    const got = JSON.parse(execFileSync('python3', ['-I', '-c', PY, await dl.path()]).toString());
    check(`① "${dl.suggestedFilename()}" · sheets ${got.names.join(' · ')} · rows ${got.first.length} = the window's ${shown.length} · same order ${JSON.stringify(got.first) === JSON.stringify(shown)}`,
      got.names.join('|') === '관계|조건' && shown.length > 0 && JSON.stringify(got.first) === JSON.stringify(shown), { first: got.first.slice(0, 5), shown: shown.slice(0, 5) });
    check(`② no window in use: 'Excel 로' off (${off0})`, off0 === 'true', { off0 });
    if (OUT) await shot(p, { path: `${OUT}/S7_8_3_relation_xlsx_d1920.png` });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 400)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 2 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
