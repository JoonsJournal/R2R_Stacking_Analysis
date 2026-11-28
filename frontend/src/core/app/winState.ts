// A window's state from its resolve (review S4-14 — FrameApp split; ARCH_02 6.6): the frame's words.
import type { WinState } from '../frame';
import type { Resolved } from '../targets';

/** The window's state from its resolve (ARCH_02 6.6) — the frame's words; "over" offers the picked tab. */
export function stateOf(r: Resolved | null, showPicked: () => void, words: Partial<Record<string, string>> = {}, paged = false, offer: { term: string; run: () => void } | null = null): WinState {
  if (!r) return { k: 'ok' };
  const s = r.state;
  if (s.k === 'ok') return { k: 'ok' };
  // (review S5-5 ⑧: nothing picked — the body's own word; something picked but nothing of it here — said, never a blank body
  //  nor a wait: "loading" is only for what is still being read)
  if (s.k === 'empty') return r.n.picked > 0 ? { k: 'say', term: 'core.state.none', tone: 'info' } : { k: 'ok' };
  // (the kind's own words; 걸음 2-4: what it does not take — the kind's offered command under them, while it can run)
  if (words[s.k]) return { k: 'say', term: words[s.k]!, slots: 'n' in s ? { n: s.n as number } : {}, tone: 'warn', ...(s.k === 'unfit' && offer ? { action: offer } : {}) };
  if (s.k === 'loading') return { k: 'say', term: 'core.state.loading', tone: 'wait' };
  // (over what the kind takes but paged — `takes.over === 'page'`: the current one is drawn; a refused set speaks — S4-59)
  if (s.k === 'over' && paged && r.units.length) return { k: 'ok' }; // (G5 ④: paged past `pageMax` the resolve refuses — no unit: said, never a blank body)
  if (s.k === 'over') return { k: 'say', term: 'core.state.over', slots: { n: s.n, max: s.max }, tone: 'warn', action: { term: 'core.detail.picked', run: showPicked } };
  if (s.k === 'few') return { k: 'say', term: 'core.state.few', slots: { min: s.min } };
  if (s.k === 'unfit') return { k: 'say', term: 'core.state.unfit', slots: { n: s.refs.length }, tone: 'info', ...(offer ? { action: offer } : {}) };
  return { k: 'say', term: `core.state.${s.k}`, tone: 'warn' };
}
