// U-185: one chart's controls in a check — the zoom key + wheel over its plot narrows `data-range` · Home brings it back.
// zoomCheck(page, box locator) → { r0, r1, r2, ok }
async function zoomCheck(p, ob) {
  await ob.scrollIntoViewIfNeeded().catch(() => {});
  const r0 = await ob.getAttribute('data-range'), bb = await ob.boundingBox();
  await p.mouse.move(bb.x + bb.width * 0.6, bb.y + bb.height * 0.4); const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
  await p.keyboard.down(MOD); await p.mouse.wheel(0, -300); await p.keyboard.up(MOD); await p.waitForTimeout(400);
  const r1 = await ob.getAttribute('data-range'); await p.keyboard.press('Home'); await p.waitForTimeout(400); const r2 = await ob.getAttribute('data-range');
  return { r0, r1, r2, ok: !!r0 && r1 !== r0 && r2 === r0 };
}
module.exports = { zoomCheck };
