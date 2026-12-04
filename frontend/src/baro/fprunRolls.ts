// What the FP 연속 차트 window draws, from its resolve, and the chart's keys → the options (step 4): the rolls (`EQ|model|roll` ids — one model's, U-49),
// their data set and the bar marked first (a bar picked → its roll with the bar marked — ARCH_07 6.3 M1).
import type { Resolved } from '../core/targets/types';

export function rollsOf(r: Resolved): { dataset: string | null; eq: string; product: string | null; rolls: string[]; bar: string | null } {
  const units = r.units.filter((u) => u.ref.kind === 'roll');
  const [eq = '', product = null] = units[0]?.ref.id.split('|') ?? [];
  return {
    dataset: units[0]?.ref.root ?? null, eq, product,
    rolls: units.map((u) => u.ref.id.split('|')[2]).filter(Boolean),
    bar: units.flatMap((u) => u.marks).find((m) => m.kind === 'bar')?.id ?? null,
  };
}

/** The chart's keys (rc8's session keys) → the registered options (baro/fprunOptions — UI_05 1장). */
export const FPRUN_KEYS: Record<string, string> = {
  'fprun.value': 'value', 'fprun.ng': 'ng', 'fprun.stitch': 'stitch', 'fprun.xmode': 'xmode', 'fprun.rows': 'rows', 'fprun.part': 'part',
  'fprun.shown': 'shown', 'fprun.comps': 'comps', 'fprun.two': 'two', 'fprun.others': 'others', 'fprun.flip': 'flip', // (U-183 B)
  'fprun.tool3': 'tool', 'fprun.autoFit': 'autoFit', 'fprun.common2': 'common', 'fprun.grid': 'grid', 'fprun.gridStep': 'gridStep', 'fprun.maOn': 'maOn', 'fprun.ma': 'ma', 'fprun.datumOn': 'datumOn',
  'fprun.lim': 'lim', 'fprun.band': 'band', 'fprun.camsegs': 'camsegs', 'fprun.summary': 'summary', 'fprun.pauses': 'pauses',
  lineRowH: 'lineRowH',
};
/** #24 — the analyzer's rows: one value of the chart, three options. */
export const FPRUN_RT = { band: 'rt.band', reset: 'rt.reset', out: 'rt.out' } as const;

/** The chart's values that are not options — kept by the window's body while it lives: the hand-made value axes (now
 *  only — ARCH_요약 4장 #26) · 겹쳐 보기 (its own analysis window — UI_05 1.5). */
export const FPRUN_LOCAL = ['fprun.vaxesBy', 'fprun.overlay'];
