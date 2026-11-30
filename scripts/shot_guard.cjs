// 검토 S7-50 §3: a picture that goes into the repository never shows a data set's name with a word kept out of it (the work
// PC's own names — e.g. a local copy's). Before a picture is written, the page's visible data set names are read: the
// explorer's root rows (what they show — a long name is cut there) and any data set whose whole name has such a word,
// anywhere in the page's visible text. One found: the picture is not written and the script stops (the name is said).
// Pictures kept only in memory (pixel comparisons — no `path`) are not pictures for the repository: not checked.
// Usage: const { shot } = require('./shot_guard.cjs'); await shot(page_or_locator, { path: … });
const WORDS = ['집', '회사', 'claude', 'company'];
const bad = (s) => WORDS.find((w) => String(s).toLowerCase().includes(w));

async function check(page) {
  const found = await page.evaluate(async (words) => {
    const has = (s) => words.find((w) => String(s).toLowerCase().includes(w));
    const out = [];
    for (const r of document.querySelectorAll('[role=treeitem][aria-level="1"]')) {
      const b = r.getBoundingClientRect();
      if (b.width && b.height && b.bottom > 0 && b.top < innerHeight && has(r.innerText)) out.push(`explorer: ${r.innerText.split('\n')[0]}`);
    }
    try { // (the data sets' whole names that hold such a word — none of them may be visible anywhere)
      const ds = await (await fetch('/api/datasets')).json();
      const text = document.body.innerText;
      for (const d of ds) if (has(d.name) && text.includes(d.name)) out.push(`page: ${d.name}`);
    } catch { /* no server — the explorer rows alone */ }
    return out;
  }, WORDS);
  return found;
}

/** Write the picture of `target` (a page or a locator) only when no kept-out name is visible; else throw (the name said). */
async function shot(target, opts = {}) {
  if (!opts.path) return target.screenshot(opts);
  const page = typeof target.page === 'function' ? target.page() : target;
  const found = await check(page);
  if (found.length) throw new Error(`shot_guard: a name kept out of pictures is visible — ${found.join(' · ')} (picture not written: ${opts.path})`);
  return target.screenshot(opts);
}

module.exports = { shot, check, bad, WORDS };
