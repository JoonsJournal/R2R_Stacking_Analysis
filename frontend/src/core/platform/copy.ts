// Copying text: one helper for the whole new frame (docs/v070/arch/ARCH_05 6.10 · REQ-본-23 · asset D-28).
// The field opens the app over plain http from other PCs (U-96), where navigator.clipboard does not exist
// (SPIKE_2 ③). So: the clipboard when the page is a secure context, else the old way (a hidden text area +
// execCommand('copy') inside the click). The result is always returned — the caller says it worked or not;
// never silently nothing (lesson 12 · 29).

export type CopyResult = { ok: boolean; how: 'clipboard' | 'old-way' | 'none'; reason?: string };

type Env = {
  secure: boolean;
  clipboard?: { writeText(t: string): Promise<void> };
  doc?: Document;
};

function env(): Env {
  const g = globalThis as unknown as { isSecureContext?: boolean; navigator?: Navigator; document?: Document };
  return { secure: g.isSecureContext === true, clipboard: g.navigator?.clipboard, doc: g.document };
}

function oldWay(text: string, doc: Document): boolean {
  // the text area takes the focus to be selected; give it back after, or keys would not reach the window in use
  const before = doc.activeElement as (HTMLElement | null);
  const ta = doc.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '-1000px';
  ta.style.opacity = '0';
  doc.body.appendChild(ta);
  const sel = doc.getSelection();
  const kept = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
  ta.select();
  let ok = false;
  try {
    ok = doc.execCommand('copy');
  } catch {
    ok = false;
  }
  doc.body.removeChild(ta);
  if (kept && sel) { sel.removeAllRanges(); sel.addRange(kept); }
  if (before && before !== doc.body && typeof before.focus === 'function') before.focus({ preventScroll: true });
  return ok;
}

/** Copy text. Call it inside the user's click — the old way needs that. */
export async function copyText(text: string, e: Env = env()): Promise<CopyResult> {
  if (e.secure && e.clipboard) {
    try {
      await e.clipboard.writeText(text);
      return { ok: true, how: 'clipboard' };
    } catch {
      // fall through to the old way (a denied permission, a page without focus)
    }
  }
  if (e.doc?.body) {
    return oldWay(text, e.doc) ? { ok: true, how: 'old-way' } : { ok: false, how: 'old-way', reason: 'blocked' };
  }
  return { ok: false, how: 'none', reason: 'no-document' };
}
