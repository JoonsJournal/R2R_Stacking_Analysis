// rc5 #1 (S9a §1-4 · 검토 S7-63 §2-8): the workspace's shape 1 → 2 — the 작업판 become tabs. A pure function from the
// keys of shape 1 to the keys of shape 2 (`load` copies them up once; the old place is never touched). Per frame: its
// boards in their order, each board's slots in order — every window a tab with ord 1, 2, 3 …; the tab in use = the first
// window of the board that was in use; that board's layout two · four becomes the arrangement 'side' · 'tile' of its
// windows (what was seen side by side stays so). Lost: the boards' names, the splits' shares and the other boards'
// layouts — said once at the start (`moved`).
import { unpart } from './model';
import type { Up } from './load';

type E = { at: number; by: string; value?: unknown; gone?: true };
type OldBoard = { id: string; layout: string; slots: (string | null)[] };

/** How many boards · windows a frame had (the start's one line — `core.say.boardsToTabs`). */
export const movedOf = (m: Map<string, E>): { boards: number; wins: number } => {
  let boards = 0, wins = 0;
  for (const [k, e] of m) if (k.startsWith('meta.moved.') && e.value && typeof e.value === 'object') { boards += Number((e.value as { boards?: number }).boards ?? 0); wins += Number((e.value as { wins?: number }).wins ?? 0); }
  return { boards, wins };
};

export const boardsToTabs: Up = (src) => {
  const out = new Map<string, E>();
  const heads = new Map<string, { key: string; e: E }>(); // window id → its head entry
  const boardsOf = new Map<string, { e: E; list: OldBoard[]; active: string }>(); // host id → its boards
  for (const [k, e] of src) {
    const p = k.split('.');
    if (p[0] === 'host' && p.length === 3 && (p[2] === 'boards' || p[2] === 'closed')) {
      if (p[2] === 'boards' && !e.gone) {
        const v = e.value as { list?: OldBoard[]; active?: string } | null;
        if (v && Array.isArray(v.list)) boardsOf.set(unpart(p[1]), { e, list: v.list.filter((b) => b && Array.isArray(b.slots)), active: String(v.active ?? '') });
      }
      continue; // (shape 2 has no list of boards)
    }
    if (p[0] === 'win' && p.length === 2 && !e.gone) heads.set(unpart(p[1]), { key: k, e });
    out.set(k, e);
  }
  const placed = new Set<string>();
  const ords = new Map<string, number>(); // host → the last ord given
  const place = (win: string, host: string, ord: number, at: number, by: string, extra: Record<string, unknown> = {}) => {
    out.set(`win.${win.replace(/%/g, '%25').replace(/\./g, '%2E')}.place`, { at, by, value: { host, at: 'tab', ord, ...extra } });
    placed.add(win);
  };
  for (const [host, b] of boardsOf) {
    const hk = host.replace(/%/g, '%25').replace(/\./g, '%2E');
    let ord = 0, wins = 0, first: string | null = null;
    const active = b.list.find((x) => x.id === b.active) ?? b.list[0];
    const arrangeHow = active && active.layout === 'two' ? 'side' : active && active.layout === 'four' ? 'tile' : null;
    for (const board of b.list) {
      for (const win of board.slots) {
        if (!win || !heads.has(win) || placed.has(win)) continue;
        const h = heads.get(win)!.e;
        ord += 1; wins += 1;
        const inArr = !!arrangeHow && board === active;
        place(win, host, ord, h.at, h.by, inArr ? { at: 'float', arr: true } : {});
        if (board === active && !first && !inArr) first = win;
      }
    }
    ords.set(host, ord);
    if (first) out.set(`host.${hk}.tab`, { at: b.e.at, by: b.e.by, value: first });
    if (arrangeHow && active.slots.some((x) => x && placed.has(x))) out.set(`host.${hk}.arr`, { at: b.e.at, by: b.e.by, value: { how: arrangeHow } });
    out.set(`meta.moved.${hk}`, { at: b.e.at, by: b.e.by, value: { boards: b.list.length, wins } });
  }
  // (a window whose head names a frame but sits in no slot — or a frame with no list kept: at the end of that frame's row,
  //  never lost)
  for (const [win, { e: h }] of heads) {
    const host = (h.value as { place?: { host?: string } } | undefined)?.place?.host;
    if (placed.has(win) || typeof host !== 'string') continue;
    const ord = (ords.get(host) ?? 0) + 1; ords.set(host, ord);
    place(win, host, ord, h.at, h.by);
  }
  // the heads without their place (shape 2 keeps it under its own key); a head with no frame keeps none
  for (const [, { key, e }] of heads) {
    const v = e.value as Record<string, unknown> | undefined;
    if (v && 'place' in v) { const { place: _p, ...head } = v; void _p; out.set(key, { ...e, value: head }); }
  }
  return out;
};
