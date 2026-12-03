// 7단계 차례 1 걸음 4-2 (S7_차례1_걸음4_걸음0 §1 · S7-30 §3): the equipment × model grid's options — its colour (the window's ·
// a new question when changed): a phenomenon's share (현상 지도 B) or a quality number (설비 비교 — rc8's: the model-adjusted
// MARGIN's middle · C or worse · B or worse), and the lines' order · hiding (map A's). The two ribbon lines are two kinds
// sharing this and one body — they differ only in the colour they open with (the frame has no option preset for an open
// line; core stays as it is).
import type { OptionDef } from '../core/windows/kind';
import { PHENOMENA } from './eqmapBody';
import { EQMAP_OPTIONS, viewOf } from './eqmapOptions';
import type { Metric } from './eqview/question';
import type { Order, View } from './eqgrid/order';

export const QUALITY = ['q.mid', 'q.c', 'q.b'] as const;
/** The phenomena a map B can colour by (the L1 families — 'other' is map A's only). */
export const PH_B = PHENOMENA.filter((p) => p !== 'other');

export function gridOptions(initial: string): OptionDef[] {
  return [
    { key: 'colour', term: 'baro.opt.eqgrid.colour', scope: 'window', type: 'pick', toolsOne: true, initial, calc: true, onTarget: 'keep', place: { tools: 5, ribbon: true, menu: true },
      values: [...PH_B.map((id) => ({ id, term: `baro.eqmap.ph.${id}` })), ...QUALITY.map((id) => ({ id, term: `baro.opt.eqgrid.colour.${id}` }))] },
    // (rc5 #6 · rc8 CompareGrid: the order — map A's three and rc8's two: 제품 모델끼리 묶기 · 설비 효과 순)
    ...EQMAP_OPTIONS.map((o) => (o.key === 'order' ? { ...o, values: [...(o.values ?? []), { id: 'bymodel', term: 'baro.opt.eqgrid.order.bymodel' }, { id: 'byeffect', term: 'baro.opt.eqgrid.order.byeffect' }] } : o)),
    // (걸음 5 · U-125: '[가를 수 있는 것만]' — the rows · columns the split can tell apart; a phenomenon's colour only)
    { key: 'canOnly', term: 'baro.opt.eqgrid.canOnly', scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { tools: 20, menu: true } },
  ];
}
export const EQMAPB_OPTIONS = gridOptions('settle');
export const EQCOMPARE_OPTIONS = gridOptions('q.mid'); // (S7-30 §3 ③: rc8's first picture)

export type Colour = { k: 'ph'; ph: string } | { k: 'q'; metric: Metric };
/** The window's colour (an unknown one → the kind's first). */
export function colourOf(opt: Record<string, unknown>, initial: string): Colour {
  const c = String(opt.colour ?? initial);
  if ((QUALITY as readonly string[]).includes(c)) return { k: 'q', metric: c.slice(2) as Metric };
  if (PH_B.includes(c)) return { k: 'ph', ph: c };
  return colourOf({}, initial);
}

/** Columns are models here — their own order (unlike map A's phenomena). */
export const gridView = (opt: Record<string, unknown>): View => ({ ...viewOf(opt), ...(opt.order === 'bymodel' || opt.order === 'byeffect' ? { order: opt.order as Order } : {}), keepCols: false });
