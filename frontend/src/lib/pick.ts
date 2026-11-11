// The rolls picked in ② — one selection for the whole app: ② (its URL ?pick=), the sidebar "롤 보기" and
// [③ 롤 보기로 비교] all open the same rolls. The last non-empty pick of a dataset is kept in this browser,
// so the sidebar still opens it after the pick was cleared or on another day.
export interface PickItem { equip: string; product: string; roll: string }
export interface PickGroup { equip: string; product: string; rolls: string[] }

const SEP = '~'; // equipment · model · roll id never hold '~' or ','

export function encodePick(items: PickItem[]): string {
  return items.map((i) => [i.equip, i.product, i.roll].join(SEP)).join(',');
}

export function decodePick(s: string | null | undefined): PickItem[] {
  if (!s) return [];
  return s.split(',').map((x) => x.split(SEP)).filter((p) => p.length === 3 && p.every(Boolean))
    .map(([equip, product, roll]) => ({ equip, product, roll }));
}

/** The pick by equipment · model, in the order first picked. */
export function pickGroups(items: PickItem[]): PickGroup[] {
  const by = new Map<string, PickGroup>();
  items.forEach((i) => {
    const k = `${i.equip}${SEP}${i.product}`;
    const g = by.get(k) ?? { equip: i.equip, product: i.product, rolls: [] };
    if (!g.rolls.includes(i.roll)) g.rolls.push(i.roll);
    by.set(k, g);
  });
  return [...by.values()];
}

/** ③ for these rolls: one equipment · model → its matrix with just them (the first 5 compared);
 *  several → ③ with a section per equipment · model. */
export function rollHref(items: PickItem[]): string | null {
  const gs = pickGroups(items);
  if (!gs.length) return null;
  const g = gs[0];
  if (gs.length === 1) {
    const ids = g.rolls.join(',');
    return `/roll/${encodeURIComponent(g.equip)}?product=${encodeURIComponent(g.product)}&only=${encodeURIComponent(ids)}&rolls=${encodeURIComponent(g.rolls.slice(0, 5).join(','))}`;
  }
  return `/roll/${encodeURIComponent(g.equip)}?product=${encodeURIComponent(g.product)}&pick=${encodeURIComponent(encodePick(items))}`;
}

const key = (ds: string) => `r2r.pick.${ds}`;

export function saveLastPick(ds: string | null, items: PickItem[]): void {
  if (!ds || !items.length) return;
  try { localStorage.setItem(key(ds), encodePick(items)); } catch { /* storage unavailable: URL and this tab only */ }
}

export function lastPick(ds: string | null): PickItem[] {
  if (!ds) return [];
  try { return decodePick(localStorage.getItem(key(ds))); } catch { return []; }
}

/** What the sidebar "롤 보기" opens: the current pick, else the last one of this dataset. */
export function pickForSidebar(ds: string | null, current: { dataset: string | null; items: PickItem[] } | null): PickItem[] {
  if (current && current.dataset === ds && current.items.length) return current.items;
  return lastPick(ds);
}
