// U-175 (검토 S7-85c §4): the cause ledger's verdicts on the maps — one hook for map A and map B (and the grids after):
// a chip a row (the side's sign + the verdict's words · its tooltip · pressed → the cause window on its rolls) and the
// rings: map A — the verdict's phenomena's columns of that equipment; map B — that equipment × model when the phenomenon
// shown is one of the verdict's. Nothing reckoned here: the server's ledger (main._cause → causeledger).
import { useMemo } from 'react';
import { t } from '../../core/terms';
import type { Mods } from '../../core/targets/act';
import type { TargetRef } from '../../core/targets/types';
import { setCarry, TAB_OF } from '../carry';

export type CauseMark = { verdict: string; side: string | null; pct?: string | null; keys: string[]; product: string; rolls: string[]; excluded: boolean; at: string };

const SIDE: Record<string, string> = { equip: '■', camera: '●', roll: '◆', other: '▲' };
export const sideKey = (side: string | null) => (side && side in SIDE ? side : 'none');
export const sideIcon = (side: string | null) => SIDE[side ?? ''] ?? '○';

/** The verdict column and the rings of a map. `ph`: map B's phenomenon (none: map A — rings on the verdict's columns). */
export function useCauseMarks(cause: Record<string, CauseMark> | null | undefined, root: string, pick: (r: TargetRef, m: Mods) => void,
  open: ((kind: string) => void) | undefined, ph?: string, lead?: (r: TargetRef | null) => void, pickMany?: (refs: TargetRef[]) => void) {
  return useMemo(() => {
    const c = cause ?? {};
    const rings = new Set(Object.entries(c).flatMap(([eq, m]) => (ph === undefined ? m.keys.map((k) => `${eq}|${k}`) : m.keys.includes(ph) ? [`${eq}|${m.product}`] : [])));
    const verdict = Object.keys(c).length ? {
      title: t('baro.eqmap.verdict.title'),
      of: (l: { id: string }) => { const m = c[l.id]; return m ? { icon: sideIcon(m.side), text: m.verdict } : null; },
      tip: (l: { id: string }) => { const m = c[l.id]; if (!m) return [];
        return [t('baro.eqmap.verdict.tipHead', { v: m.verdict }), t(`baro.eqmap.verdict.side.${sideKey(m.side)}`) + (m.pct ? ` · ${m.pct}` : ''),
          t('baro.eqmap.verdict.tipRolls', { n: m.rolls.length, at: m.at.slice(5, 16).replace('T', ' ') }), t(m.excluded ? 'baro.eqmap.verdict.cond.ex' : 'baro.eqmap.verdict.cond.all'),
          t('baro.eqmap.verdict.tipNot'), t('baro.eqmap.verdict.tipPress')]; },
      onPress: (l: { id: string }) => { const m = c[l.id]; if (!m || !m.rolls.length) return;
        // (U-181 §2-1: the verdict's meaning carried — its family · tab · rolls to the cause window's own; the explorer's pick as it is)
        const fam = m.keys[0];
        if (lead && fam) { setCarry({ root, eq: l.id, model: m.product, fam, tab: TAB_OF[fam] ?? 'evidence', rolls: m.rolls, from: 'verdict' }); lead({ root, kind: 'eq', id: l.id }); }
        else { const refs = m.rolls.map((r) => ({ root, kind: 'roll', id: `${l.id}|${m.product}|${r}` }));  // (검토 S7-164 §6 ②: at once)
          if (pickMany) pickMany(refs); else refs.forEach((x, i) => pick(x, i ? { ctrl: true } : {})); }
        setTimeout(() => open?.('causean'), 0); },
    } : undefined;
    return { verdict, rings };
  }, [cause, root, ph, !!lead]); // eslint-disable-line react-hooks/exhaustive-deps
}
