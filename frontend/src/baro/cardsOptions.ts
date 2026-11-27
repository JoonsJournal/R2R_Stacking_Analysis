// 5단계 차례 2 — ③'s three cards as windows (S5_차례2_걸음0_Cards.md): 롤 요약 · 프로파일 비교 · 롤 비교. Their options are
// the matrix's — one value for a sync group, so the cards and (later) the matrix look at the same index: 지수 (the
// matrix's three groups — lib/qualityMetrics, rc8's first value 최종 등급). The column form is the bars' (rc8's cards with
// no roll chosen read the matrix in bars); the period is the whole until the group's view has one (차례 3 — 기간 =
// 묶음의 보기). Not options: rc8's summary fold (the window itself).
import type { OptionDef } from '../core/windows/kind';
import { MX_GROUPS, QUALITY_DEFAULT } from '../lib/qualityMetrics';

/** The matrix's index — the group's (one value for every card of the group). */
export const METRIC: OptionDef = {
  key: 'metric', term: 'baro.opt.cards.metric', scope: 'group', type: 'pick', toolsOne: true,
  values: MX_GROUPS.flatMap((g) => g.items.map(([id]) => ({ id, term: `baro.metric.${id}` }))),
  initial: QUALITY_DEFAULT, calc: true, onTarget: 'keep', place: { tools: 10, detail: true, menu: true },
};

/** The columns — the group's (5단계 차례 3-가: the matrix's 열 기준 · 프로파일 비교's x — one value for the group, S5-2 §6). */
export const COL: OptionDef = { key: 'col', term: 'baro.opt.matrix.col', scope: 'group', type: 'pick', toolsOne: true,
  values: ['bar', 'cum', 'norm', 'time'].map((id) => ({ id, term: `baro.opt.matrix.col.${id}` })), initial: 'bar', calc: true, onTarget: 'keep', place: { tools: 20, detail: true, menu: true } };

export const CARDS_OPTIONS: OptionDef[] = [METRIC, COL];
