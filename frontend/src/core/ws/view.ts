// The typed workspace, derived from the flat model (docs/v070/arch/ARCH_01 6.1), and the bridge to core/targets:
// sets, steps back and each sync group's target live under their own keys.
import type { Group, TargetsModel } from '../targets/act';
import type { Binding, TargetSet } from '../targets/types';
import { K, unpart, type Change, type Model } from './model';

export type Place = { host: string; board: string; slot: string } | null;
/** One window: what kind, which group, how it is bound, where it is. Unknown kinds are kept as they are. */
export type WinHead = { kind: string; group: string; link?: Record<string, boolean>; binding: Binding; place: Place };
export type Win = WinHead & { opt: Record<string, unknown>; view: { for: string; v: unknown } | null; own?: Record<string, unknown> };
export type Host = { frame: boolean; boards: unknown[]; at: unknown; side: unknown; closed?: string[] };

export type Workspace = {
  app: Record<string, unknown>;
  /** The app's options, one key each (`app.opt.<name>`). */
  appOpt: Record<string, unknown>;
  root: string | null;
  roots: Record<string, Record<string, unknown>>;
  sets: Record<string, TargetSet>;
  back: Record<string, TargetSet[]>;
  groups: Record<string, { target: string | null; pos: Record<string, unknown>; view: Record<string, unknown> }>;
  windows: Record<string, Win>;
  kinds: Record<string, Record<string, unknown>>;
  hosts: Record<string, Host>;
};

const slot = <T,>(o: Record<string, T>, k: string, make: () => T): T => (o[k] ??= make());

/** Build the workspace from the live entries (tombstones are skipped). */
export function view(m: Model): Workspace {
  const w: Workspace = { app: {}, appOpt: {}, root: null, roots: {}, sets: {}, back: {}, groups: {}, windows: {}, kinds: {}, hosts: {} };
  const winParts: Record<string, Partial<Win>> = {};
  for (const [key, e] of m) {
    if (e.gone) continue;
    const v = e.value;
    const p = key.split('.').map(unpart);
    switch (p[0]) {
      case 'app': if (p[1] === 'opt' && p.length === 3) w.appOpt[p[2]] = v; else w.app[p[1]] = v; break;
      case 'root': w.root = v as string; break;
      case 'roots': slot<Record<string, unknown>>(w.roots, p[1], () => ({}))[p[2]] = v; break;
      case 'set': w.sets[p[1]] = v as TargetSet; break;
      case 'back': w.back[p[1]] = v as TargetSet[]; break;
      case 'group': {
        const g = slot(w.groups, p[1], () => ({ target: null, pos: {}, view: {} }));
        if (p[2] === 'target') g.target = v as string;
        else if (p[2] === 'pos') g.pos[p[3]] = v;
        else if (p[2] === 'view') g.view[p[3]] = v;
        break;
      }
      case 'win': {
        const x = slot<Partial<Win>>(winParts, p[1], () => ({}));
        if (p.length === 2) Object.assign(x, v as WinHead);
        else if (p[2] === 'opt') x.opt = v as Record<string, unknown>;
        else if (p[2] === 'view') x.view = v as Win['view'];
        else if (p[2] === 'own' && p.length === 4) (x.own ??= {})[p[3]] = v;
        break;
      }
      case 'kind': slot<Record<string, unknown>>(w.kinds, p[1], () => ({}))[p[3]] = v; break;
      case 'host': {
        const h = slot(w.hosts, p[1], () => ({ frame: false, boards: [], at: null, side: null }));
        if (p.length === 2) h.frame = !!(v as { frame?: boolean })?.frame;
        else if (p[2] === 'boards') h.boards = v as unknown[];
        else if (p[2] === 'at') h.at = v;
        else if (p[2] === 'side') h.side = v;
        else if (p[2] === 'closed') h.closed = Array.isArray(v) ? (v as string[]) : [];
        break;
      }
      default: break; // a key this build does not know: kept in the model and in storage, never dropped (ARCH_01 6.6)
    }
  }
  for (const [id, x] of Object.entries(winParts)) {
    if (!x.kind) continue; // only options or a view left of a window whose head was removed
    w.windows[id] = { ...(x as WinHead), opt: x.opt ?? {}, view: x.view ?? null, ...(x.own ? { own: x.own } : {}) };
  }
  return w;
}

/** The part core/targets works on. */
export function targetsOf(w: Workspace): TargetsModel {
  const groups: Record<string, Group> = {};
  for (const [id, g] of Object.entries(w.groups)) if (g.target) groups[id] = { target: g.target, back: w.back[id] ?? [] };
  return { sets: w.sets, groups };
}

/** The changes that turn `before` into `after` (what targets.act did) — only the keys that changed. */
export function targetChanges(before: TargetsModel, after: TargetsModel): Change[] {
  const out: Change[] = [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  for (const [id, s] of Object.entries(after.sets)) if (!same(before.sets[id], s)) out.push({ key: K.set(id), value: s });
  for (const id of Object.keys(before.sets)) if (!after.sets[id]) out.push({ key: K.set(id), gone: true });
  for (const [id, g] of Object.entries(after.groups)) {
    const b = before.groups[id];
    if (!b || b.target !== g.target) out.push({ key: K.groupTarget(id), value: g.target });
    if (!b || !same(b.back, g.back)) out.push({ key: K.back(id), value: g.back });
  }
  // a sync group that is gone: its target and its step back go too (review S3-26). targets.act does not remove groups
  // yet (groups are made and removed by core/sync — K4); this keeps the bridge right when it does.
  for (const id of Object.keys(before.groups)) {
    if (after.groups[id]) continue;
    out.push({ key: K.groupTarget(id), gone: true }, { key: K.back(id), gone: true });
  }
  return out;
}
