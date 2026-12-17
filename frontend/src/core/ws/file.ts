// G9 §3 작업 공간 파일 (`wsFile` — docs/v070_review/S8_rc9_step0_g9.md §3): the workspace as a file — what is picked, the
// windows, their options and the layouts — never results, measured values, the server's address, a path or a DB name.
// Two pure functions: `toFile` (the model → the file's text) and `fromFile` (the text → the changes that open it here);
// `openChanges` adds the tombstones of what is open now (all of it one act of this window — the stamps are the act's).
import { K, live, part, unpart, type Change, type Model } from './model';
import type { Up } from './load';
import { view, type Workspace } from './view';
import { allOf, sepHosts, shownTab, type PlaceOf, type Rect } from './place';
import type { TargetRef, TargetSet } from '../targets/types';

export const WS_FORMAT = 'anda.ws';
/** The file's name for the main window's host (the saving window's — it becomes the opening window's host). */
export const MAIN = 'main';
/** A root the file uses and its stamp when saved (the server's 'updated' of it — null: not known). */
export type RootStamp = { id: string; stamp: string | null };
export type WsFile = { format: typeof WS_FORMAT; shape: number; app: string; saved: string; made_by: string; roots: RootStamp[]; entries: Record<string, unknown> };

const WIN_PARTS = new Set(['opt', 'view', 'own', 'place']);
const GROUP_PARTS = new Set(['target', 'pos', 'view']);
/** The keys a file holds: root · roots.* · set.* · group.*(target · pos · view) · win.*(head · opt · view · own · place) ·
 *  kind.*.opt.* · host.* · layout.* — never app.* (this PC's) · back.* (the steps back) · meta.* · a key this build does
 *  not know. */
export function inFile(key: string): boolean {
  if (key === 'root') return true;
  const p = key.split('.');
  switch (p[0]) {
    case 'roots': return p.length === 3;
    case 'set': case 'layout': return p.length === 2;
    case 'group': return p.length >= 3 && GROUP_PARTS.has(p[2]);
    case 'win': return p.length === 2 || WIN_PARTS.has(p[2]);
    case 'kind': return p.length === 4 && p[2] === 'opt';
    case 'host': return p.length <= 3;
    default: return false;
  }
}

const idOf = (key: string): string => unpart(key.split('.')[1] ?? '');
const rekey = (key: string, id: string): string => { const p = key.split('.'); p[1] = part(id); return p.join('.'); };
const setsOfBinding = (h: { binding?: { set?: string; more?: Record<string, { set?: string }> } } | undefined): string[] => {
  const b = h?.binding; if (!b) return [];
  const out = typeof b.set === 'string' && b.set !== 'follow' ? [b.set] : [];
  for (const x of Object.values(b.more ?? {})) if (typeof x?.set === 'string' && x.set !== 'follow') out.push(x.set);
  return out;
};

/** This frame's windows and its open separate windows' (the other browser tabs' frames are theirs — not saved). */
function savedHosts(w: Workspace, host: string): string[] {
  return [host].concat(sepHosts(w, host).map((h) => h.host));
}
/** How many windows opening a file closes — every window in a frame (this one's, its separate windows', another browser
 *  tab's on the same workspace: all go — `openChanges`) · 0: nothing to ask. */
export const openNow = (w: Workspace): number => Object.values(w.windows).filter((x) => !!x.place).length;

/**
 * 작업 공간 저장: the file's text. `host`: the saving window's (written as MAIN) — its windows and its separate windows'
 * only. `roots`: the roots with their stamps now (only the ones used are kept: the root in use and the sets' members').
 */
export function toFile(m: Model, o: { roots: RootStamp[]; madeBy: string; app: string; shape: number; host: string; at: number }): string {
  const w = view(m);
  const hosts = savedHosts(w, o.host);
  const wins = new Set(hosts.flatMap((h) => allOf(w, h)));
  const groups = new Set([...wins].map((id) => w.windows[id].group));
  const sets = new Set<string>();
  for (const g of groups) { const s = w.groups[g]?.target; if (s) sets.add(s); }
  for (const id of wins) for (const s of setsOfBinding(w.windows[id])) sets.add(s);
  const entries: Record<string, unknown> = {};
  for (const k of [...m.keys()].sort()) {
    const e = m.get(k)!;
    if (!live(e) || !inFile(k)) continue;
    const f = k.split('.')[0], id = idOf(k);
    if (f === 'win' && !wins.has(id)) continue;
    if (f === 'group' && !groups.has(id)) continue;
    if (f === 'set' && !sets.has(id)) continue;
    if (f === 'host' && !hosts.includes(id)) continue;
    let v = e.value;
    if (f === 'host' && id === o.host) { entries[rekey(k, MAIN)] = v; continue; }
    if (f === 'win' && k.endsWith('.place') && (v as PlaceOf | null)?.host === o.host) v = { ...(v as PlaceOf), host: MAIN };
    entries[k] = v;
  }
  // (the roots used: the one in use · the sets' members')
  const used: string[] = [];
  const use = (r: string | null | undefined) => { if (typeof r === 'string' && r && !used.includes(r)) used.push(r); };
  use(w.root);
  for (const s of sets) for (const r of w.sets[s]?.members ?? []) use(r.root);
  const roots = used.map((id) => o.roots.find((x) => x.id === id) ?? { id, stamp: null }).map((x) => ({ id: x.id, stamp: x.stamp ?? null }));
  const file: WsFile = { format: WS_FORMAT, shape: o.shape, app: o.app, saved: new Date(o.at).toISOString(), made_by: o.madeBy, roots, entries };
  return `${JSON.stringify(file, null, 1)}\n`;
}

/** What the file text must never hold (U-198): an address (`://`), a Windows path (`\\`) or a drive (`C:\` · `C:/`). */
export function leakOf(text: string): string | null {
  const m = /:\/\/|\\\\|\b[A-Za-z]:[\\/]/.exec(text);
  return m ? m[0] : null;
}

type E = { at: number; by: string; value?: unknown; gone?: true };
export type Out = { at: Rect; wins: string[]; tab: string | null };
export type FileRead =
  | { err: 'notWs' | 'newer' }
  | { err: null;
      /** the file's keys under this window's ids (the main host → `host` · windows and groups new · separate windows'
       *  windows tabs at the end of this frame — they wait for their separate window) */ changes: Change[];
      roots: RootStamp[];
      /** the separate windows to open (§2's way — the first at once, the rest one per press) */ outs: Out[];
      /** `from`: the file's shape (lifted when older) · `left`: keys left out (not of the file's families · a window in no frame) */
      said: { from: number; left: number };
      /** the file's own model (lifted, its ids) and its main host — for [창 배치만 열기] (§2's capture of it) */ file: Model; main: string;
      /** the file's windows here (new ids) · its sets */ wins: string[]; sets: string[] };

/**
 * 작업 공간 열기 — the text read: not a workspace file (or broken) → 'notWs' · a newer shape → 'newer' · an older one lifted
 * with `ups` (the same steps the browser's storage takes). `keep`: group ids kept as they are (the frame's own group —
 * the explorer's picks keep reaching the windows); every other group and every window gets a new id.
 */
export function fromFile(text: string, o: { shape: number; ups: Record<number, Up>; host: string; newId: () => string; app?: string; keep?: string[] }): FileRead {
  let f: Partial<WsFile> | null = null;
  try { f = JSON.parse(text) as Partial<WsFile>; } catch { return { err: 'notWs' }; }
  if (!f || typeof f !== 'object' || f.format !== WS_FORMAT || !Number.isInteger(f.shape) || (f.shape as number) < 1
    || !f.entries || typeof f.entries !== 'object' || Array.isArray(f.entries) || (o.app && f.app !== o.app)) return { err: 'notWs' };
  const from = f.shape as number;
  if (from > o.shape) return { err: 'newer' };
  let m = new Map<string, E>(Object.entries(f.entries).map(([k, v]) => [k, { at: 1, by: 'file', value: v }]));
  for (let k = from; k < o.shape; k++) {
    const up = o.ups[k];
    if (!up) return { err: 'notWs' };
    try { m = up(m); } catch { return { err: 'notWs' }; }
  }
  let left = 0;
  const file: Model = new Map();
  for (const [k, e] of m) { if (live(e) && inFile(k)) file.set(k, e); else left += 1; }
  const roots = (Array.isArray(f.roots) ? f.roots : []).filter((r) => r && typeof r.id === 'string').map((r) => ({ id: r.id, stamp: typeof r.stamp === 'string' ? r.stamp : null }));
  const w = view(file);
  const seps = sepHosts(w, MAIN);
  const mainWins = allOf(w, MAIN), sepWins = seps.map((h) => allOf(w, h.host));
  const winMap = new Map<string, string>();
  for (const id of mainWins.concat(sepWins.flat())) winMap.set(id, o.newId());
  left += Object.keys(w.windows).filter((id) => !winMap.has(id)).length;
  const groupMap = new Map<string, string>();
  for (const id of winMap.keys()) { const g = w.windows[id].group; if (!groupMap.has(g)) groupMap.set(g, (o.keep ?? []).includes(g) ? g : o.newId()); }
  const out: Change[] = [];
  for (const [k, e] of file) {
    const p = k.split('.'), id = idOf(k), v = e.value;
    if (p[0] === 'win') {
      const nid = winMap.get(id);
      if (!nid || p[2] === 'place') continue; // (the places below — in order)
      out.push({ key: rekey(k, nid), value: p.length === 2 ? { ...(v as object), group: groupMap.get((v as { group: string }).group) } : v });
    } else if (p[0] === 'group') {
      const ng = groupMap.get(id);
      if (ng) out.push({ key: rekey(k, ng), value: v });
    } else if (p[0] === 'host') {
      if (id !== MAIN || p[2] === 'at') continue; // (a separate window's host: its window makes its own — `outs`)
      if (p[2] === 'tab') { const t = winMap.get(v as string); if (t) out.push({ key: K.hostTab(o.host), value: t }); continue; }
      if (p[2] === 'lead') { const l = v as { win?: string } | null; const t = l && typeof l.win === 'string' ? winMap.get(l.win) : undefined; if (t) out.push({ key: K.hostLead(o.host), value: { ...l, win: t } }); continue; }
      out.push({ key: rekey(k, o.host), value: v });
    } else out.push({ key: k, value: v });
  }
  // (the places: the main frame's as saved — a window that was in another browser tab comes back as a tab · the separate
  //  windows' at the end of the tab row, in their order, until their window takes them)
  let ord = 0;
  for (const id of mainWins) {
    const p = { ...w.windows[id].place! } as PlaceOf;
    p.host = o.host;
    if (p.at === 'out') { p.at = 'tab'; delete p.out; delete p.was; }
    if (p.ord > ord) ord = p.ord;
    out.push({ key: K.winPlace(winMap.get(id)!), value: p });
  }
  for (const id of sepWins.flat()) {
    const was = w.windows[id].place!, p: PlaceOf = { host: o.host, at: 'tab', ord: ++ord };
    if (was.rect) p.rect = was.rect;
    out.push({ key: K.winPlace(winMap.get(id)!), value: p });
  }
  const outs: Out[] = seps.map((h, i) => { const s = shownTab(w, h.host); return { at: h.at, wins: sepWins[i].map((id) => winMap.get(id)!), tab: s ? winMap.get(s) ?? null : null }; });
  const sets = [...file.keys()].filter((k) => k.startsWith('set.')).map(idOf);
  return { err: null, changes: out, roots, outs, said: { from, left }, file, main: MAIN, wins: mainWins.concat(sepWins.flat()).map((id) => winMap.get(id)!), sets };
}

/** The one act that opens a read file here: what is open now goes (every window · every group with its target and its
 *  steps back · this frame's tab · arrangement · lead) as tombstones — but a key the file writes is written, not removed;
 *  a layout of the same name as one in the file gives way to it. */
export function openChanges(m: Model, r: Extract<FileRead, { err: null }>, host: string): Change[] {
  const written = new Set(r.changes.map((c) => c.key));
  const names = new Set(r.changes.filter((c) => c.key.startsWith('layout.')).map((c) => String((c.value as { name?: unknown })?.name ?? '').trim()));
  const gone: Change[] = [];
  for (const [k, e] of m) {
    if (!live(e) || written.has(k)) continue;
    const p = k.split('.');
    const mine = p[0] === 'host' && idOf(k) === host && ['tab', 'arr', 'lead'].includes(p[2]);
    const sameName = p[0] === 'layout' && names.has(String((e.value as { name?: unknown })?.name ?? '').trim());
    if (p[0] === 'win' || p[0] === 'group' || p[0] === 'back' || mine || sameName) gone.push({ key: k, gone: true });
  }
  return gone.concat(r.changes);
}

/** The data changed since the file was saved: the targets no longer there leave the file's sets (the current one too) —
 *  the changes and how many left. `gone`: the app's tree says the node is not there. */
export function dropMissing(m: Model, sets: string[], gone: (r: TargetRef) => boolean): { changes: Change[]; n: number } {
  const changes: Change[] = [];
  let n = 0;
  for (const id of sets) {
    const e = m.get(K.set(id));
    if (!live(e)) continue;
    const s = e!.value as TargetSet;
    const members = (s.members ?? []).filter((r) => !gone(r));
    const curGone = !!s.cur && gone(s.cur);
    if (members.length === (s.members ?? []).length && !curGone) continue;
    n += (s.members ?? []).length - members.length;
    changes.push({ key: K.set(id), value: { ...s, members, cur: curGone ? null : s.cur } });
  }
  return { changes, n };
}
