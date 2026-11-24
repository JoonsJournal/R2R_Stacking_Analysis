// The bridge to the old frame (docs/v070/arch/ARCH_07 6.1 "새 → 옛" · 6.2 — slice ③-나): the one place that writes the
// old frames' keys. An analysis not moved yet opens its old screen with what is chosen: the data set (the address's
// `dataset` — the old app reads it first), the equipment · model · rolls or the bar (the address, as the old screens
// write it), and the old selection (`r2r.sel` in this tab — the old screens follow it). What the old screen cannot hold
// (rolls of two equipment or models) is narrowed to those of the first, and said. What was sent is kept (`anda.baro.
// bridge.sent`) for the way back (later — 6.1 "옛 → 새"). The address mark `shell=old` opens rc8's frame — the old frame,
// whose door comes back to the 2판 (review G4 §2 ② · S-8; the 1판 frame stays only by its own mark `shell=new`).
import type { TargetRef } from '../../core/targets';
import { barHref } from '../../lib/format';
import { rollHref } from '../../lib/pick';
import type { BaroTree } from '../tree';

export type OldScreen = 'data' | 'equipment' | 'roll' | 'bar' | 'cause';

export type Sent = { url: string; narrowed: { from: number; to: number } | null };

const enc = encodeURIComponent;

/** Where the old frame opens for these (pure — tested). `params`: the screen's own (e.g. the roll screen's `tab`). */
export function legacyAddress(tree: BaroTree, screen: OldScreen, root: string | null, members: TargetRef[], params: Record<string, string> = {}): Sent & { sel: Record<string, unknown> | null } {
  const rolls = members.filter((m) => m.kind === 'roll');
  const bars = members.filter((m) => m.kind === 'bar');
  const parts = (r: TargetRef) => r.id.split('|');
  // the rolls the old screen can hold: those of the first equipment · model (a bar stands for its roll when known)
  const fromBars = bars.map((b) => (tree.path(b) ?? []).find((x) => x.kind === 'roll')).filter((x): x is TargetRef => !!x);
  const all = rolls.length ? rolls : fromBars;
  const head = all[0] ? parts(all[0]).slice(0, 2).join('|') : null;
  const kept = head ? all.filter((r) => parts(r).slice(0, 2).join('|') === head) : [];
  const keptIds = [...new Set(kept.map((r) => r.id))];
  const allIds = [...new Set(all.map((r) => r.id))];
  const [eq0, product0] = head ? head.split('|') : (() => { const m = members.find((x) => x.kind === 'product' || x.kind === 'eq'); return m ? parts(m) : []; })();
  const rollNames = keptIds.map((id) => parts({ root: '', kind: 'roll', id }).slice(2).join('|'));
  let path: string;
  if (screen === 'data') path = '/data';
  else if (screen === 'equipment') path = '/equipment';
  else if (screen === 'bar') path = bars[0] ? barHref(tree.describe(bars[0]).full ?? bars[0].id) : '/bar';
  else if (screen === 'cause') path = eq0 ? `/cause?eq=${enc(eq0)}${rollNames.length ? `&rolls=${enc(rollNames.join(','))}` : ''}` : '/cause';
  else path = rollNames.length ? rollHref(rollNames.map((roll) => ({ equip: eq0, product: product0, roll })))! : eq0 ? `/roll/${enc(eq0)}${product0 ? `?product=${enc(product0)}` : ''}` : '/roll';
  const q = new URLSearchParams(path.split('?', 2)[1] ?? '');
  for (const [k, v] of Object.entries(params)) q.set(k, v);
  if (root) q.set('dataset', root);
  q.set('shell', 'old');
  const url = `${path.split('?', 2)[0]}?${q.toString()}`;
  const sel = eq0 ? { roll: rollNames[0] ?? null, uid: bars[0] ? tree.describe(bars[0]).full ?? bars[0].id : null, layer: null, span: null, from: 'v07', at: Date.now(), n: 0,
    ds: root, eq: eq0, product: product0 ?? null, rolls: rollNames.length ? rollNames : null, value: null } : null;
  return { url, narrowed: allIds.length > keptIds.length ? { from: allIds.length, to: keptIds.length } : null, sel };
}

/** Go: the old keys written, what was sent kept, the address changed. Narrowed: said first, then gone (1.5 s). */
export function toLegacy(o: { tree: BaroTree; screen: OldScreen; root: string | null; members: TargetRef[]; params?: Record<string, string>; say: (text: string) => void; words: (n: { from: number; to: number }) => string }): Sent {
  const a = legacyAddress(o.tree, o.screen, o.root, o.members, o.params);
  try {
    if (a.sel) sessionStorage.setItem('r2r.sel', JSON.stringify(a.sel));
    sessionStorage.setItem('anda.baro.bridge.sent', JSON.stringify({ url: a.url, sel: a.sel, at: Date.now() }));
  } catch { /* (a page that keeps nothing: the address still carries the choice) */ }
  const go = () => window.location.assign(a.url);
  if (a.narrowed) { o.say(o.words(a.narrowed)); setTimeout(go, 1500); } else go();
  return { url: a.url, narrowed: a.narrowed };
}
