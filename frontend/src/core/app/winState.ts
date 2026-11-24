// A window's state from its resolve (review S4-14 — FrameApp split; ARCH_02 6.6): the frame's words.
import type { WinState } from '../frame';
import type { Resolved } from '../targets';

/** The window's state from its resolve (ARCH_02 6.6) — the frame's words; "over" offers the picked tab. */
export function stateOf(r: Resolved | null, showPicked: () => void, words: Partial<Record<string, string>> = {}): WinState {
  if (!r) return { k: 'ok' };
  const s = r.state;
  if (s.k === 'ok' || s.k === 'empty') return { k: 'ok' };
  if (words[s.k]) return { k: 'say', term: words[s.k]!, slots: 'n' in s ? { n: s.n as number } : {}, tone: 'warn' }; // (the kind's own words)
  if (s.k === 'loading') return { k: 'say', term: 'core.state.loading', tone: 'wait' };
  // (차례 5: over what the kind takes but paged — the current one is drawn; only a refused set speaks)
  if (s.k === 'over' && r.units.length > 0) return { k: 'ok' };
  if (s.k === 'over') return { k: 'say', term: 'core.state.over', slots: { n: s.n, max: s.max }, tone: 'warn', action: { term: 'core.detail.picked', run: showPicked } };
  if (s.k === 'few') return { k: 'say', term: 'core.state.few', slots: { min: s.min } };
  if (s.k === 'unfit') return { k: 'say', term: 'core.state.unfit', slots: { n: s.refs.length }, tone: 'info' };
  return { k: 'say', term: `core.state.${s.k}`, tone: 'warn' };
}
