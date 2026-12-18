// The process side's tree (docs/v070/arch/ARCH_02 6.1 TreeProvider · UI_07 12장 "baro 가 줄 것"): data set ›
// equipment › product model › roll › bar. Equipment, models and rolls come in one read per data set (`/explorer`), a
// roll's bars when the roll opens (`/explorer/bars`) — once each; a failed read says why and can be asked again.
// Ids: equipment `EQ001` · model `EQ001|CM03` · roll `EQ001|CM03|R00101000@20261109T1052` · bar its uid.
import type { TreeView } from '../core/targets/tree';
import { AskError, type Job } from '../core/results/types';
import { nOfN, t } from '../core/terms';
import { leaveUrl, realServer, type BaroServer } from './server';
import type { Fence, Kind, TargetRef } from '../core/targets/types';

// names are taken as stable in step 2 ②-a; a roll can be split again by the roll correction (NOTE_Q3) — its anchor
// (`stable: 'tree'`) comes with the tree's version (ARCH_02 6.1). The layer, a positional kind, comes with the windows.
export const BARO_KINDS: Kind[] = [
  { id: 'dataset', parent: null, term: 'baro.k.dataset', stable: true, positional: false, pick: false },
  { id: 'eq', parent: 'dataset', term: 'baro.k.eq', stable: true, positional: false, pick: true },
  { id: 'product', parent: 'eq', term: 'baro.k.product', stable: true, positional: false, pick: true },
  { id: 'roll', parent: 'product', term: 'baro.k.roll', stable: true, positional: false, pick: true },
  { id: 'bar', parent: 'roll', term: 'baro.k.bar', stable: true, positional: false, pick: true },
];

type Roll = { roll: string; n_bars: number; n_all: number; worst: string | null; start: string | null; end?: string | null; gshare?: number[] | null };
type RawTree = { equipments: { equip: string; n_bars: number; products: { product: string; n_bars: number; rolls: Roll[] }[] }[]; n_rolls: number };
type RawBar = { uid: string; label: string; grade: string | null; n_layers: number; status: string; start: string | null };

/** What the explorer shows of a node. */
/** `ng`: a roll's NG bars — not in `count` (the valid ones), but in its bar list (S4-61). */
export type NodeInfo = { label: string; full?: string; count?: number; ng?: number; unit?: 'roll' | 'bar' | 'layer'; mark?: string | null; start?: string | null; end?: string | null;
  /** A roll's layer-grade shares [A … E] (the explorer's — 3-나 걸음 2: a folded band of the roll matrix draws them). */
  gshare?: number[] | null };
type Load = { state: 'loading' } | { state: 'failed'; why: string } | { state: 'ready' }
  | { state: 'busy'; say: string; detail?: string; share?: number; note?: string; action?: { text: string; run: () => void } };
/** The server's rebuild job (backend app/rebuild.py — S4-24), as the one server adapter gives it (S4-31). */
type RebuildJob = Job;

/** "남은 약 n분" · "남은 n초" (S4-24 — the time left). */
function left(s: number): string {
  return s >= 90 ? t('baro.rebuild.etaMin', { n: Math.round(s / 60) }) : t('baro.rebuild.etaSec', { n: Math.max(1, Math.round(s)) });
}
/** How far a rebuild is: "지수 계산 · 312 / 874" (under "이 판으로 다시 만드는 중"; the time left goes by the bar). */
export function rebuildSay(j: RebuildJob): string {
  return [j.stage, j.total ? nOfN(j.n ?? 0, j.total) : null].filter(Boolean).join(' · ');
}
/** "남은 약 6분" · "남은 40초" — none while it cannot be said yet. */
export const rebuildLeft = (j: RebuildJob): string | undefined => (j.etaS != null ? left(j.etaS) : undefined);

const naturally = (a: string, b: string) => a.localeCompare(b, 'ko', { numeric: true });
const ROLL_CODE = /@.*$/;

/** A fence that narrows (any filter key with ids) — 걸음 3-1. */
export const fenced = (f: Fence): boolean => !!f.period || (!!f.only && Object.values(f.only).some((l) => l.length > 0));

export class BaroTree implements TreeView {
  private trees = new Map<string, Load>(); // root → the /explorer read
  private warmed = new Set<string>();
  /** 검토 S7-52 §2 (G7 앞 — 첫 물음의 찬 캐시): a data set read for the first time — its first windows' answers are made in the
   *  background once (the server's job 'warm' · the frame's job list) — never waited for, a failure says nothing. */
  private warm(root: string): void {
    if (this.warmed.has(root) || typeof fetch !== 'function' || typeof window === 'undefined') return;
    this.warmed.add(root);
    void fetch(`/api/eqview/warm?dataset=${encodeURIComponent(root)}`, { method: 'POST' }).catch(() => {});
  }
  private kids = new Map<string, TargetRef[]>(); // node key → children in tree order
  private up = new Map<string, TargetRef>(); // node key → parent
  private info = new Map<string, NodeInfo>();
  private bars = new Map<string, Load>(); // roll key → the /explorer/bars read
  private order = new Map<string, number>(); // node key → rank among its kind
  private listeners = new Set<() => void>();
  private stamp = 0;
  private follows = new Map<string, ReturnType<typeof setTimeout>>(); // root → the next look at its rebuild
  private followed = new Map<string, string>(); // root → the rebuild job it follows (left when the page goes — S4-33)
  private shown: string | null = null; // the data set the explorer shows now (a rebuild of another is let go)
  /** `waiter`: this browser window (the place that waits for a rebuild — the server's job list counts it). */
  constructor(private base = '/api', private waiter: () => string = () => 'tree', private every = 1000) {
    // S4-33: a page that goes stops waiting at once (not "a place waiting" for the server's 10 minutes)
    if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { for (const id of this.followed.values()) this.leave(id, true); });
  }
  /** The data set the explorer shows (the explorer's source tells it — a rebuild of another is not followed). */
  /** The data set the explorer shows now (null: none yet) — a window with no unit reads its root here (U-215 모델 고르기). */
  shownRoot(): string | null { return this.shown; }

  showing(root: string): void {
    if (this.shown === root) return;
    this.shown = root;
    for (const r of [...this.followed.keys()]) if (r !== root) this.letGo(r);
  }
  /** The one server adapter (S4-31 — the /q addresses and the stamps are known there only). */
  private srvOf: BaroServer | null = null;
  private get srv(): BaroServer { return (this.srvOf ??= realServer({ base: this.base })); }
  private leave(jobId: string, beacon = false) {
    if (beacon && typeof navigator !== 'undefined' && navigator.sendBeacon) { navigator.sendBeacon(leaveUrl(this.base, jobId, this.waiter())); return; }
    void this.srv.leave(jobId, this.waiter()).catch(() => {});
  }
  /** Stop following a root's rebuild (it goes on on the server); opened again, it is asked again. */
  private letGo(root: string) {
    clearTimeout(this.follows.get(root));
    this.follows.delete(root);
    const id = this.followed.get(root);
    this.followed.delete(root);
    if (id) this.leave(id);
    this.trees.delete(root);
  }

  /** Bumped whenever something new is known (the explorer redraws; resolve may change). */
  get version(): number { return this.stamp; }
  subscribe(fn: () => void): () => void { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private tell() { this.stamp++; for (const f of this.listeners) f(); }
  /** rc6 걸음 2: an answer the windows read came (the representative bars — baro/rep) — the windows read again. */
  poke() { this.tell(); }

  static key = (r: TargetRef) => `${r.root}/${r.kind}:${r.id}`;
  rootRef = (root: string): TargetRef => ({ root, kind: 'dataset', id: root });

  /** The state of a node's children: ready, loading (asked now if never asked), or failed with why. */
  loadOf(ref: TargetRef): Load {
    if (ref.kind === 'dataset') { const s = this.trees.get(ref.root); if (!s) { void this.readTree(ref.root); return { state: 'loading' }; } return s; }
    if (ref.kind === 'roll') { const s = this.bars.get(BaroTree.key(ref)); if (!s) { void this.readBars(ref); return { state: 'loading' }; } return s; }
    if (ref.kind === 'bar') return { state: 'ready' };
    return this.loadOf(this.rootRef(ref.root)); // equipment · model: with the data set's tree
  }
  /** Ask again after a failure ([다시 읽기]). */
  reread(ref: TargetRef): void {
    if (ref.kind === 'roll') { this.bars.delete(BaroTree.key(ref)); void this.readBars(ref); }
    else { this.trees.delete(ref.root); void this.readTree(ref.root); }
  }
  describe(ref: TargetRef): NodeInfo { return this.info.get(BaroTree.key(ref)) ?? { label: ref.id }; }

  private async readTree(root: string) {
    this.trees.set(root, { state: 'loading' });
    // S4-24: a data set made again for this version answers at once with its job — the tree is read when it is done
    // (no tree without this version's grades before). An older server (no such address) is read as before.
    try {
      const a = await this.srv.openRoot(root, this.waiter());
      if (a.state === 'rebuilding') { this.follow(root, a.job); return; }
    } catch { /* (an older server: read the tree as before) */ }
    try {
      const r = await fetch(`${this.base}/explorer?dataset=${encodeURIComponent(root)}`);
      if (!r.ok) throw new Error(`${r.status}`);
      const t = (await r.json()) as RawTree;
      const rootRef = this.rootRef(root);
      const eqs = [...t.equipments].sort((a, b) => naturally(a.equip, b.equip));
      this.setKids(rootRef, eqs.map((e) => ({ root, kind: 'eq', id: e.equip })));
      this.info.set(BaroTree.key(rootRef), { label: root, count: t.n_rolls, unit: 'roll' }); // (E-5: 롤 n)
      for (const e of eqs) {
        const er: TargetRef = { root, kind: 'eq', id: e.equip };
        this.info.set(BaroTree.key(er), { label: e.equip, count: e.products.reduce((n, p) => n + p.rolls.length, 0), unit: 'roll' });
        const ps = [...e.products].sort((a, b) => naturally(a.product, b.product));
        this.setKids(er, ps.map((p) => ({ root, kind: 'product', id: `${e.equip}|${p.product}` })));
        for (const p of ps) {
          const pr: TargetRef = { root, kind: 'product', id: `${e.equip}|${p.product}` };
          this.info.set(BaroTree.key(pr), { label: p.product, count: p.rolls.length, unit: 'roll' });
          const rs = [...p.rolls].sort((a, b) => naturally(a.roll, b.roll));
          this.setKids(pr, rs.map((x) => ({ root, kind: 'roll', id: `${e.equip}|${p.product}|${x.roll}` })));
          for (const x of rs) this.info.set(BaroTree.key({ root, kind: 'roll', id: `${e.equip}|${p.product}|${x.roll}` }), { label: x.roll.replace(ROLL_CODE, ''), full: x.roll, count: x.n_bars, ng: Math.max(0, (x.n_all ?? x.n_bars) - x.n_bars), unit: 'bar', mark: x.worst, start: x.start, end: x.end ?? x.start, gshare: x.gshare ?? null });
        }
      }
      this.rerank();
      this.trees.set(root, { state: 'ready' });
      this.warm(root);
    } catch (e) { this.trees.set(root, { state: 'failed', why: e instanceof Error ? e.message : String(e) }); }
    this.tell();
  }

  /** Show the rebuild on the root's row and look at it again until it ends — then the tree is read. */
  private follow(root: string, job: RebuildJob) {
    const share = job.total ? Math.min(1, (job.n ?? 0) / job.total) : undefined;
    this.followed.set(root, job.id);
    this.trees.set(root, { state: 'busy', say: t('baro.rebuild.head'), detail: rebuildSay(job) || undefined, share, note: rebuildLeft(job), action: { text: t('baro.rebuild.noWait'), run: () => this.noWait(root, job.id) } });
    this.tell();
    clearTimeout(this.follows.get(root));
    this.follows.set(root, setTimeout(async () => {
      this.follows.delete(root);
      if (this.shown && root !== this.shown) { this.letGo(root); return; }
      let j: RebuildJob;
      try {
        j = await this.srv.job(job.id, this.waiter());
      } catch (e) {
        if (e instanceof AskError && e.gone) { void this.readTree(root); return; } // (forgotten · the server restarted: ask again)
        this.follow(root, job); return; // (not heard — keep the last words, look again)
      }
      if (j.status === 'done') { this.followed.delete(root); void this.readTree(root); return; }
      if (j.status === 'failed' || j.status === 'cancelled') {
        this.followed.delete(root);
        // (S4-33 ①: words, never the status itself)
        this.trees.set(root, { state: 'failed', why: j.error ? t('baro.rebuild.failed', { why: j.error }) : t(j.status === 'cancelled' ? 'baro.rebuild.stopped' : 'baro.rebuild.failedNoWhy') });
        this.tell();
        return;
      }
      this.follow(root, j);
    }, this.every));
  }

  /** [기다리지 않기]: this window stops waiting — the work goes on on the server; [다시 기다리기] follows it again. */
  private noWait(root: string, jobId: string) {
    clearTimeout(this.follows.get(root));
    this.follows.delete(root);
    this.followed.delete(root);
    this.leave(jobId);
    this.trees.set(root, { state: 'busy', say: t('baro.rebuild.left'), detail: t('baro.rebuild.leftMore'), action: { text: t('baro.rebuild.wait'), run: () => { void this.readTree(root); } } });
    this.tell();
  }

  private async readBars(roll: TargetRef) {
    const k = BaroTree.key(roll);
    this.bars.set(k, { state: 'loading' });
    const [eq, product, code] = roll.id.split('|');
    try {
      const q = new URLSearchParams({ dataset: roll.root, eq, product, roll: code });
      const r = await fetch(`${this.base}/explorer/bars?${q}`);
      if (!r.ok) throw new Error(`${r.status}`);
      const bs = ((await r.json()) as RawBar[]).slice().sort((a, b) => naturally(a.label, b.label));
      this.setKids(roll, bs.map((b) => ({ root: roll.root, kind: 'bar', id: b.uid })));
      for (const b of bs) this.info.set(BaroTree.key({ root: roll.root, kind: 'bar', id: b.uid }), { label: b.label.replace(/^Bar(\d)/, 'Bar $1'), full: b.uid, count: b.n_layers, unit: 'layer', mark: b.grade });
      this.rerank();
      this.bars.set(k, { state: 'ready' });
    } catch (e) { this.bars.set(k, { state: 'failed', why: e instanceof Error ? e.message : String(e) }); }
    this.tell();
  }

  /** A bar whose roll is not read yet (the current one kept over a reload · picked from an answer): its uid begins with its
   *  equipment · model — read the bars of that model's rolls, once, so its roll is found and the windows following the group
   *  resolve (3-나 걸음 7: on data whose roll names carry no time every window of the group waited for good, by turns). */
  private hunted = new Set<string>();
  private hunt(bar: TargetRef): void {
    const [eq, product] = bar.id.split('|');
    if (!eq || !product) return; // (a file's bar: no equipment · model in its id)
    if (this.loadOf(this.rootRef(bar.root)).state !== 'ready') return; // (the tree not read yet: asked again after it)
    const model: TargetRef = { root: bar.root, kind: 'product', id: `${eq}|${product}` };
    const k = BaroTree.key(model);
    if (this.hunted.has(k)) return;
    this.hunted.add(k);
    for (const r of this.kids.get(k) ?? []) this.loadOf(r);
  }
  /** A node's parent known by another answer before its level is read (the roll matrix's cell: its bar · its roll) — the
   *  frame can then tell a bar picked there is inside the set's model (3-나: a click in a roll not read yet replaced the set). */
  place(child: TargetRef, parent: TargetRef): void {
    const k = BaroTree.key(child);
    if (this.up.has(k)) return;
    this.up.set(k, parent);
    this.tell();
  }
  private setKids(parent: TargetRef, kids: TargetRef[]) {
    this.kids.set(BaroTree.key(parent), kids);
    for (const c of kids) this.up.set(BaroTree.key(c), parent);
  }
  private rerank() {
    const seen = new Map<string, number>();
    const walk = (r: TargetRef) => {
      for (const c of this.kids.get(BaroTree.key(r)) ?? []) { const n = seen.get(c.kind) ?? 0; seen.set(c.kind, n + 1); this.order.set(BaroTree.key(c), n); walk(c); }
    };
    for (const root of this.trees.keys()) walk(this.rootRef(root));
  }

  /** The ancestors of a node, root first, from what is known — a bar's roll is in its uid only after the roll read. */
  path(ref: TargetRef): TargetRef[] | undefined {
    if (ref.kind === 'dataset') return [];
    const out: TargetRef[] = [];
    for (let r = this.parent(ref); r; r = this.parent(r)) out.unshift(r);
    return out.length || ref.kind === 'eq' ? out : this.guessPath(ref);
  }
  /** A node not read yet (a bar chosen elsewhere): its path from its own id — equipment · model · roll prefixes. */
  private guessPath(ref: TargetRef): TargetRef[] | undefined {
    const root = this.rootRef(ref.root);
    const parts = ref.kind === 'bar' ? undefined : ref.id.split('|');
    if (!parts) return undefined;
    const out: TargetRef[] = [root];
    for (let i = 1; i < parts.length; i++) out.push({ root: ref.root, kind: ['eq', 'product', 'roll'][i - 1], id: parts.slice(0, i).join('|') });
    return out;
  }

  // ── TreeView (core/targets) ──
  kind(id: string): Kind | undefined { return BARO_KINDS.find((k) => k.id === id); }
  parent(ref: TargetRef): TargetRef | null | undefined {
    if (ref.kind === 'dataset') return null;
    if (ref.kind === 'eq') return this.rootRef(ref.root);
    const p = this.up.get(BaroTree.key(ref));
    if (p) return p;
    if (ref.kind === 'product' || ref.kind === 'roll') { const parts = ref.id.split('|'); return { root: ref.root, kind: ref.kind === 'product' ? 'eq' : 'product', id: parts.slice(0, -1).join('|') }; }
    if (ref.kind === 'bar') this.hunt(ref);
    return undefined; // a bar not read yet (its model's rolls are being read — hunt)
  }
  children(ref: TargetRef, fence: Fence): TargetRef[] | undefined {
    if (this.loadOf(ref).state !== 'ready') return undefined;
    const kids = this.kids.get(BaroTree.key(ref)) ?? [];
    return fenced(fence) ? kids.filter((k) => this.inFence(k, fence) !== false) : kids;
  }
  rank(ref: TargetRef): number | undefined { return this.order.get(BaroTree.key(ref)); }
  /** 걸음 3-1 (U-152): inside the filter — its equipment among \`only.eq\` · its model's name among \`only.model\` (a key left
   *  empty keeps all). The period comes with 걸음 3-5. A bar whose roll is not read yet: not known. */
  inFence(ref: TargetRef, fence: Fence): boolean | undefined {
    if (!fenced(fence) || ref.kind === 'dataset') return true;
    const at = ref.kind === 'bar' ? this.path(ref)?.find((r) => r.kind === 'roll' || r.kind === 'product') : ref;
    if (!at) return undefined;
    const [eq, model] = at.id.split('|');
    const keep = (k: string, v: string | undefined) => { const l = fence.only?.[k]; return !l?.length || v === undefined || l.includes(v); };
    // (걸음 3-5 · review S7-23 §3: a roll — a bar: its roll — that OVERLAPS the period: its start ≤ the period's end and its
    //  end ≥ the period's start — the roll matrix (by its bars' times) and the map show the same rolls · an end given as a
    //  date: the whole day · the same text form both sides ('YYYY-MM-DDTHH:mm:ss'))
    const roll = at.kind === 'roll' ? at : ref.kind === 'bar' ? this.path(ref)?.find((r) => r.kind === 'roll') : undefined;
    const d = roll ? this.describe(roll) : undefined;
    const at0 = d?.start ?? undefined, at1 = d?.end ?? at0, to = fence.period?.[1] ?? '';
    const inPeriod = !fence.period || !roll || !at0 || (at0 <= (to.length === 10 ? `${to}T23:59:59` : to) && (at1 ?? at0) >= fence.period[0]);
    return keep('eq', eq) && keep('model', model) && inPeriod;
  }
  between(a: TargetRef, b: TargetRef, fence: Fence): TargetRef[] | undefined {
    void fence;
    if (a.kind !== b.kind || a.root !== b.root) return undefined;
    const ra = this.rank(a), rb = this.rank(b);
    if (ra === undefined || rb === undefined) return undefined;
    const [lo, hi] = ra <= rb ? [ra, rb] : [rb, ra];
    const out: TargetRef[] = [];
    const walk = (r: TargetRef) => {
      for (const c of this.kids.get(BaroTree.key(r)) ?? []) { if (c.kind === a.kind) { const n = this.order.get(BaroTree.key(c))!; if (n >= lo && n <= hi) out.push(c); } else walk(c); }
    };
    walk(this.rootRef(a.root));
    return out.length === hi - lo + 1 ? out : undefined; // a level not read across the range: not known yet
  }
  find(): { k: 'same' } { return { k: 'same' }; }
}
