// S8-1 (rc8): the cause analysis one page and the diagnosis one page are on by default — a check of the old body (its tabs ·
// 찾은 것 · 진단 panel) turns those two off in every page it opens (this browser's switches, as 설정 › 지역과 언어 ›
// '현장 카드를 판 대로'), so both forms keep being checked. The plate cards (plateOff) are a separate switch set.
const KEYS = ['cause', 'diag'];
const off = () => { for (const c of ['cause', 'diag']) { try { localStorage.setItem(`anda.baro.cardPlate.${c}`, '0'); } catch { /* */ } } };
exports.onePagesOff = (target) => target.addInitScript(off);
/** Every context (and page) this browser makes starts with the two one pages off. */
exports.oldPagesFor = (browser) => {
  const nc = browser.newContext.bind(browser);
  browser.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(off); return c; };
  const np = browser.newPage.bind(browser);
  browser.newPage = async (...a) => { const p = await np(...a); await p.addInitScript(off); return p; };
  return browser;
};
exports.KEYS = KEYS;
