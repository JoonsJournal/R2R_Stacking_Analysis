// 7단계 차례 0 걸음 2-5 ② (U-129 — twelve lines): a quick menu over twelve has some lines one level down — the window's options
// under '이 창의 표시' (own) · the pick lines under '선택' (pick) · the edit lines under '편집' (edit). A check that presses a line
// opens the line it sits under first, when it is not at the top.
const Q = '[data-testid=quick-menu]';
/** The line `id` of the open quick menu — under a folded line opened first if need be. */
async function menuLine(p, id) {
  const at = p.locator(`${Q} [data-cmd="${id}"]`);
  if (await at.count()) return at.first();
  for (const fold of ['own', 'ownCmd', 'pick', 'edit', 'pass', 'win', 'page', 'baro.filter']) {
    const f = p.locator(`${Q} [data-cmd="${fold}"]`);
    if (!(await f.count())) continue;
    await f.first().dispatchEvent('click'); await p.waitForTimeout(300);
    if (await at.count()) return at.first();
  }
  return at.first();
}
/** Every line's words of the open quick menu — the folded ones' too (each fold opened in turn). */
async function menuTexts(p) {
  const out = [];
  const add = async () => { for (const x of await p.locator(`${Q} [role=menuitem], ${Q} [role=menuitemradio], ${Q} [role=menuitemcheckbox]`).allTextContents()) if (!out.includes(x)) out.push(x); };
  await add();
  for (const fold of ['own', 'ownCmd', 'pick', 'edit', 'pass', 'win', 'page', 'baro.filter']) { const f = p.locator(`${Q} [data-cmd="${fold}"]`); if (await f.count()) { await f.first().dispatchEvent('click'); await p.waitForTimeout(250); await add(); } }
  return out;
}
module.exports = { menuLine, menuTexts };
