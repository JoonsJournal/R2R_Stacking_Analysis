// The window kinds (docs/v070/arch/ARCH_05 6.1): what a kind declares, and the one fixed list an app registers — not
// loaded on demand, so a build carries every kind and a test can walk them all. Step 2 ① of stage 4 uses the fields
// the frame reads now; the others are typed places the first model window fills (ARCH_05 6.9 steps).
import type { RibbonPlace } from '../commands/types';
import type { ReactNode } from 'react';
import type { Resolved, Takes } from '../targets/types';
import { hasTerm } from '../terms';

/** What a window body is given (ARCH_05 6.3): the resolve's answer and its own options — nothing else. */
export type BodyProps = { resolved: Resolved; opt: Record<string, unknown>; setOpt: (key: string, value: unknown) => void; win: string };

/** An option of a kind (ARCH_05 6.2 — the scope decides where its value lives: ARCH_01 6.1). */
export type OptionDef = { key: string; term: string; scope: 'window' | 'kind' | 'group' | 'app'; initial: unknown; calc?: boolean };

export type WindowKind = {
  id: string;
  /** Term key of the name (its icon and one-line meaning live with the term · `icon`). */
  term: string;
  icon: string;
  /** The analysis unit (a registered colour band name), or none. */
  unit?: string;
  takes: Takes;
  options: OptionDef[];
  Body: (p: BodyProps) => ReactNode;
  /** The smallest size — below it the box scrolls (REQ-본-8). */
  min: { w: number; h: number };
  /** Term keys: a kind not in this build stays in its place, off with its reason (U-46); its one-line meaning. */
  off?: string; one?: string;
  /** More places on the ribbon for its open command, beside the frame's windows group (the analysis tab where the
   *  hand looks for it — review S4-22). */
  ribbon?: RibbonPlace[];
  /** Later steps (ARCH_05 6.1): asks · Marks · hit · commands · map · detail · tip · exports · help · keep. */
};

export type Kinds = { list: WindowKind[]; get(id: string): WindowKind | undefined };

/** The app's one list of kinds — checked at once: ids and option keys unique, every text a registered term. */
export function defineKinds(list: WindowKind[]): Kinds {
  const errors = checkKinds(list);
  if (errors.length) throw new Error(`window kinds: ${errors.join(' · ')}`);
  const byId = new Map(list.map((k) => [k.id, k]));
  return { list, get: (id) => byId.get(id) };
}

export function checkKinds(list: WindowKind[]): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  for (const k of list) {
    if (ids.has(k.id)) out.push(`id ${k.id} twice`);
    ids.add(k.id);
    if (!hasTerm(k.term)) out.push(`${k.id}: term ${k.term} not registered`);
    if (!k.takes?.unit) out.push(`${k.id}: no takes`);
    if (!(k.min?.w > 0 && k.min?.h > 0)) out.push(`${k.id}: no min size`);
    const keys = new Set<string>();
    for (const o of k.options) {
      if (keys.has(o.key)) out.push(`${k.id}: option ${o.key} twice`);
      keys.add(o.key);
      if (!hasTerm(o.term)) out.push(`${k.id}: option term ${o.term} not registered`);
    }
  }
  return out;
}
