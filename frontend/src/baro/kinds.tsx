// The app's one list of window kinds (ARCH_05 6.1 — fixed, checked at once). Stage 4 step 2 ①: the first kind only;
// its body — rc8's chart given its rolls · options · view from outside — from 차례 4 걸음 4 (baro/fprunBody).
import { EQ_DETAIL } from './eqDetailParts';

/** 원인 분석's tabs in a window (views/CauseView — the evidence table first). */
const CAUSE_TABS = ['evidence', 'fishbone', 'sankey', 'eq_roll', 'position', 'sway', 'camera', 'timeline', 'restart', 'jig', 'similar', 'impact', 'data'];
import { FprunBody } from './fprunBody';
import { withDoubleLooks } from './doubleLook';
import { FpchartBody } from './fpchartBody';
import { FPRUN_COMMANDS, FPRUN_MAP } from './fprunCommands';
import { rollsOf } from './fprunRolls';
import { FPRUN_OPTIONS } from './fprunOptions';
import { FPCHART_OPTIONS } from './fpchartOptions';
import { FPCHART_COMMANDS } from './fpchartCommands';
import { CARDS_OPTIONS } from './cardsOptions';
import { MARGIN_OPTIONS, POOLED_OPTIONS } from './order4Options';
import { PooledBody } from './pooledBody';
import { EqmapBody, EqmapPicked, EqmapResult } from './eqmapBody';
import { WhatifBody } from './whatifBody';
import { ImpactBody, ImpactResult } from './impactBody';
import { SimilarBody, SimilarTargetPart } from './similarBody';
import { SIMILAR } from './similar';
import { ModelfitBody, ModelfitPickedPart, ModelfitResultPart, ModelfitTargetPart } from './modelfitBody';
import { MODELFIT } from './modelfit';
import { EQMAP_CARRY, EQMAP_OPTIONS } from './eqmapOptions';
import { makeGridBody, makeGridParts } from './eqgridBody';
import { EQTIMELINE_OPTIONS, EqtimelineBody, EqtimelinePicked, EqtimelineResult } from './eqtimelineBody';
import { EQSUMMARY_OPTIONS, EqsummaryBody, EqsummaryPicked, EqsummaryResult } from './eqsummaryBody';
import { EQCONTROL_OPTIONS, EqcontrolBody, EqcontrolPicked, EqcontrolResult, EQCONTROL_COMMANDS } from './eqcontrolBody';
import { ROLL_DETAIL } from './rollDetailParts';
import { ROLLCMP_COMMANDS, ROLLCMP_OPTIONS, RollcmpBody, RollcmpPicked, RollcmpResult } from './rollcmpBody';
import { ROLLSTATS_OPTIONS, RollstatsBody } from './rollstatsBody';
import { ROLLOVERLAY_OPTIONS, RolloverlayBody, RolloverlayPicked, RolloverlayResult, ROLLOVERLAY_COMMANDS } from './rolloverlayBody';
import { EQRANK_OPTIONS, EqrankBody, EqrankPicked, EqrankResult } from './eqrankBody';
import { EQCAND_OPTIONS, EqcandBody, EqcandPicked, EqcandResult } from './eqcandBody';
import { RELATION_OPTIONS, RelationBody, RelationPicked, RelationResult } from './relationBody';
import { CauseflowBody, CauseflowPicked, CauseflowResult } from './causeflowBody';
import { withEmptyMenus } from './emptyMenu';
import { KIND_LEVEL } from './levels';
import { EqlevelsBody, EqlevelsPicked, EqlevelsResult } from './eqlevelsBody';
import { EqparetoBody, EqparetoPicked, EqparetoResult } from './eqparetoBody';
import { EQFACTORS_OPTIONS, EqfactorsBody, EqfactorsPicked, EqfactorsResult } from './eqfactorsBody';
import { CauseBody } from './causeBody';
import { EQCOMPARE_OPTIONS, EQMAPB_OPTIONS } from './eqgridOptions';
import { MarginBody } from './marginBody';
import { MARGIN_COMMANDS } from './marginCommands';
import { CHAIN_OPTIONS, DIAG_OPTIONS, TREND_OPTIONS } from './order5Options';
import { CHAIN_COMMANDS, TREND_COMMANDS } from './order5Commands';
import { DATUM_OPTIONS } from './order6Options';
import { HEAT_OPTIONS } from './order7Options';
import { DATUM_COMMANDS } from './order6Commands';
import { DatumBody } from './datumBody';
import { HeatBody } from './heatBody';
import { Bar3DBody } from './bar3dBody';
import { BAR3D_OPTIONS } from './bar3dOptions';
import { BarCauseBody } from './barCauseBody';
import { BarConclBody } from './barConclBody';
import { BarFpAllBody } from './barFpAllBody';
import { FPALL_OPTIONS } from './fpallOptions';
import { BarIndexBody, BarIndexResult } from './barIndexBody';
import { BARINDEX_OPTIONS } from './barindexOptions';
import { BarOverlapBody } from './barOverlapBody';
import { BarProfBody, BarProfResult } from './barProfBody';
import { BAR_DETAIL, withMargin } from './barDetailParts';
import { FactorLevelsPart } from './factorLevelsPart';
import { BARPROF_OPTIONS } from './barprofOptions';
import { BARPROF_COMMANDS } from './barprofCommands';
import { BARFPALL_COMMANDS } from './barfpallCommands';
import { EQTIMELINE_COMMANDS } from './eqtimelineCommands';
import { eqgridCommands } from './eqgridCommands';
import { PARTCMP_COMMANDS, PARTCMP_OPTIONS } from './partcmpOptions';
import { PARTCMP_DETAIL, PartcmpBody } from './partcmpBody';
import { BAR3D_COMMANDS, BAR3D_MAP } from './bar3dCommands';
import { BarLayerBody } from './barLayerBody';
import { BARLAYER_OPTIONS } from './barlayerOptions';
import { AnimBody } from './animBody';
import { ANIM_OPTIONS } from './animOptions';
import { ANIM_COMMANDS, ANIM_MAP } from './animCommands';
import { ChainBody } from './chainBody';
import { TrendBody } from './trendBody';
import { DiagBody } from './diagBody';
import type { CmdCtx } from '../core/commands/types';
import type { Takes } from '../core/targets/types';
import { baroTree } from './treeRef';
import { toLegacy } from './legacy/bridge';
import { t } from '../core/terms';
import { MATRIX_OPTIONS } from './matrixOptions';
import { MatrixBody, MatrixLegendPart } from './matrixBody';
import { MATRIX_COMMANDS } from './matrixCommands';
import { makeCardsBody } from './cardsBody';
import { defineKinds, type WindowKind } from '../core/windows/kind';
import { GRID_MAP } from '../core/windows/map';
import './terms';

// 7단계 차례 0 걸음 1 (걸음 0 §4 · §10 물음 1): the nine Bar 분석 kinds take a bar picked, nothing above it — no way down from a
// roll (`fit: 'none'`; leaving out `downFrom` alone would open every bar under an equipment — F3). Bars picked are paged (100).
// (걸음 2 — the level table's small rule, wired: a 롤 분석 window of one equipment × model opens from an equipment too when it has
//  one model — it reads down to that one (`fit: 'both'` · `downFrom: ['eq']`); several models: the table's gate says
//  '제품 모델을 고르세요' before the resolve, so no window pages an equipment's models by itself — found by menu_level_check:
//  nine such lines were listed off at a one-model equipment.)
/** 걸음 2-4 (review S7-2 §2 ① 2): a Bar window that meets a roll says what it takes — and offers the way down (the 넘기기
 *  command: the roll's bars become the pick) as a button, while that can run (one roll · 1 ~ 100 bars). */
const BAR_OFFER = { cmd: 'baro.go.bar', term: 'baro.pass.bars.short' };
const BAR_TAKES: Takes = { unit: 'bar', way: 'page', fit: 'none', picks: ['bar'], max: 1, over: 'page', order: 'tree', pageMax: 100 };

// (차례 8 걸음 4: the 7단계 windows — a right click no part took gets the window's empty-place quick menu: baro/emptyMenu)
/** rc5 #5 (U-165 L1): every roll window's '대상' is 롤 요약 (rollDetailParts) — a kind's own '대상' wins · 롤 요약 itself is the card. */
function withRollTarget<K extends WindowKind>(list: K[]): K[] {
  return list.map((k) => (k.unit === 'baro-unit-roll' && k.id !== 'rollsum' && !k.detail?.target ? { ...k, detail: { ...ROLL_DETAIL, ...(k.detail ?? {}) } } : k));
}

export const KINDS = defineKinds(withDoubleLooks(withRollTarget(withEmptyMenus([
  {
    id: 'fprun',
    term: 'baro.kind.fprun',
    icon: 'a-fprun',
    // also on the 롤 분석 tab, first in 층 흐름 — where the 1판's button was (review S4-22)
    ribbon: [{ tab: 'tab.roll', group: 'baro.g.flow', big: true }],
    unit: 'baro-unit-roll',
    // (ARCH_07 6.3 M1: bars → their roll + the bars marked · an equipment or model → its rolls · one model's rolls only —
    // U-49 · at most 20 rolls, more refused · in the tree's order)
    follows: 'product', takes: { unit: 'roll', way: 'concat', fit: 'both', mark: ['bar'], part: 'both', picks: ['roll', 'bar'], max: 20, over: 'refuse', same: ['product'], mixed: 'refuse', order: 'tree' },
    words: { mixed: 'baro.fprun.mixed' },
    options: FPRUN_OPTIONS, // (UI_05 1장 — stage 4 step 3)
    commands: FPRUN_COMMANDS, // (step 9 — its buttons and menu rows; its options are commands by themselves)
    carry: ['part'], // (잇기 대조표 R14: opened from 성분 비교 — 반복 · 흐름 goes on)
    map: FPRUN_MAP, // (step 12 — what the chart does besides the frame's map: its [?])
    keep: (r) => { const x = rollsOf(r); return [x.dataset, x.eq, x.product, ...x.rolls].join('|'); }, // (step 12: the zoom is the rolls' — other rolls look at the whole)
    keepKeys: ['zoom'], // (차례 5 걸음 6: the choice names its bar — the group's other kinds read it: the FP 차트)
    ownWhenBound: ['sel', 'ptr', 'rtPick', 'zoom'], // (+ zoom: each its own axis — the group shares the zoom's share: zoomShare, F2 ④) // (F2 ③: side by side for another equipment × model — its choice · pointer · picked bars are its own)
    done: true, // (step 15 — 켬: the first exemplar's seven steps and more are done; it opens here in every build)
    Body: FprunBody, // (step 4 — rc8's chart, given its rolls · options · view from outside)
    min: { w: 420, h: 280 },
  },
  {
    // 차례 5 — the second exemplar (V070_13c I · ARCH_요약 3장): ④'s FP 차트 — one camera of one bar; on since 5단계 차례 1
    // 걸음 15 (the old frame's FP 창 stays in the old frame).
    id: 'fpchart',
    term: 'baro.kind.fpchart',
    one: 'baro.kind.fpchart.one',
    icon: 'a-fp',
    ribbon: [{ tab: 'tab.bar', group: 'baro.g.cam', big: true }],
    unit: 'baro-unit-bar',
    // (one bar at a time — more bars chosen: the current one drawn, "i / n" by the frame and
    //  PageUp · PageDown to the next — UI_02 B-21; the camera is an option of the window)
    // (F3 · rc1 field: an equipment's every bar opened and waited forever → down only from a roll; 7단계 차례 0 걸음 1: bars
    //  picked only — BAR_TAKES; at most 100 bars paged)
    follows: 'bar', takes: BAR_TAKES, offer: BAR_OFFER,
    words: { unfit: 'baro.fpchart.unfit' }, // (not 'over': paging one bar at a time is that state too)
    options: FPCHART_OPTIONS,
    commands: FPCHART_COMMANDS, // (차례 1 걸음 9 — rc8's tool row's buttons that are not options)
    carry: ['value'], // (U-27: opened from the FP 연속 차트 — or another FP 차트 — the value kind looked at goes on)
    done: true, // (5단계 차례 1 걸음 15 — 켬: the second exemplar's steps 0 ~ 15; it opens here in every build)
    Body: FpchartBody, detail: BAR_DETAIL, // (NOTE_1201b §5: 대상 · 선택 항목 — the Bar windows' one part) // (step 4 — rc8's FP window, given its bar · options · the store's fields from outside)
    min: { w: 280, h: 220 }, // (rc8's floating window's smallest — ChartWindow)
  },
  // 5단계 차례 2 (S5_차례2_걸음0_Cards.md): ③'s cards as windows — rc8's card drawn in the window (걸음 4 — baro/cardsBody). The rolls: a model picked → its rolls · bars → their rolls · one model (the matrix's).
  { // 만약 보기 걸음 3 (S7_rc6_걸음0_만약보기 §4): the assumptions over the rolls of one model — computed on [계산] (the server's ASSUME switch;
    //  rc6: on as '시험' (U-192 ⑦ · 검토 S7-150 ③) — in the ribbon and the menus, '(시험)' in its line and the head; the server's
    //  ASSUME off → the window says so. Never `done`: a done kind refusing mixed gets a side-by-side line, and it is never split)
    id: 'whatif', term: 'baro.kind.whatif', one: 'baro.kind.whatif.one', icon: 'a-verdict',
    ribbon: [{ tab: 'tab.cause', group: 'baro.g.verdict' }], unit: 'baro-unit-roll',
    follows: 'product', takes: { unit: 'roll', way: 'overlay', fit: 'both', picks: ['product', 'roll'], same: ['product'], mixed: 'refuse', order: 'tree' },
    options: [{ key: 'steps', term: 'baro.opt.whatif.steps', scope: 'window' as const, initial: '', calc: false, onTarget: 'keep' as const, place: {} },
      { key: 'assume', term: 'baro.opt.assume', scope: 'window' as const, initial: '', calc: false, onTarget: 'keep' as const, place: {} },
      { key: 'stepsOpen', term: 'baro.opt.whatif.stepsOpen', scope: 'window' as const, initial: '', calc: false, onTarget: 'keep' as const, place: {} }], // (검토 S8-27c ④: the list under the chips open · folded — kept with the window) // (⑤: the result's key — carried to the roll matrix opened from here) // (the assumptions kept with the window — a reload keeps them)
    Body: WhatifBody, min: { w: 560, h: 360 },
  },
  { // 영향 보기 걸음 2 (S7_rc6_걸음0_영향보기 §6 ① ③ · U-190): the rolls' bars that went through a phenomenon much against little —
    //  seen, not reckoned ('시험' in rc6 — as 만약 보기). Its level row is 만약 보기's (an equipment × model · its rolls).
    id: 'impact', term: 'baro.kind.impact', one: 'baro.kind.impact.one', icon: 'a-verdict',
    ribbon: [{ tab: 'tab.cause', group: 'baro.g.verdict' }], unit: 'baro-unit-roll',
    follows: 'product', takes: { unit: 'roll', way: 'overlay', fit: 'both', picks: ['product', 'roll'], same: ['product'], mixed: 'refuse', order: 'tree' },
    options: [], Body: ImpactBody, detail: { result: ImpactResult } /* (rc9 §5: its cells by state — the detail pane's band counts them) */, min: { w: 560, h: 360 },
  },
  { // rc9 비슷한 것 찾기 (시험) (S8_rc9_step0_similar §0): one equipment × model (a roll · bar picked → its equipment × model; the
    //  rolls picked narrow [이상 bar]) · three tabs under one tool row · the kept parts base only. The switch similarOn — off:
    //  its open command says '시험 — 꺼짐'.
    id: 'similar', term: 'baro.kind.similar', one: 'baro.kind.similar.one', icon: 'a-compare', ...(SIMILAR.on ? {} : { off: 'baro.off.similar' }),
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.compare' }], unit: 'baro-unit-roll',
    follows: 'product', takes: { unit: 'product', way: 'page', fit: 'both', downFrom: ['eq'], mark: ['roll', 'bar'], part: 'whole', picks: ['eq', 'product', 'roll', 'bar'], max: 1, over: 'page', order: 'tree' }, // (several groups: paged — the first drawn, the line says how many)
    options: (['tab', 'cams', 'axes', 'cross', 'ref'] as const).map((key) => ({ key, term: `baro.opt.sim.${key}`, scope: 'window' as const,
      initial: ({ tab: 'odd', cams: '1111', axes: 'xy', cross: 'in', ref: 'roll' } as const)[key], calc: false, onTarget: 'keep' as const, place: {} })),
    Body: SimilarBody, detail: { target: SimilarTargetPart } /* (S8-21 ①: the bar pressed here named in '대상' — else 롤 요약) */, min: { w: 640, h: 420 },
  },
  { // rc9 모델 맞춤 보기 (시험) (U-215 · S8_rc9_step0_modelfit §1): one product model — the equipments ranked · two groups compared
    //  (margins · the between-groups waterfall · the phenomena, read only). Its level row: one model 1 · models 2 ~ 4 paged · 5 and
    //  more off (baro/levels modelRow) · the explorer's model menu only (baro/app/def gate). The switch modelfitOn — off: its open
    //  command says '시험 — 꺼짐'. The groups · the equipment · factor pressed are kept with the window (not options one sets).
    id: 'modelfit', term: 'baro.kind.modelfit', one: 'baro.kind.modelfit.one', icon: 'a-compare', ...(MODELFIT.on ? {} : { off: 'baro.off.modelfit' }),
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.compare' }], // (no unit band — an equipment analysis, as 설비 요약)
    // (REVIEW S8-24 §3 자 · S8-24b §2 ①: nothing picked — the frame draws the body with no unit (core `bodyWhenEmpty`): the body
    //  draws the model picker instead of the frame's '탐색기에서 선택하면 그립니다'; no stand-in unit, so the head's count stays 0)
    follows: 'product', takes: { unit: 'product', way: 'page', fit: 'both', downFrom: ['eq'], mark: ['roll', 'bar'], part: 'whole', picks: ['eq', 'product', 'roll', 'bar'], max: 1, over: 'page', order: 'tree' },
    ...(MODELFIT.on ? { bodyWhenEmpty: true as const } : {}),
    options: [
      { key: 'metric', term: 'baro.opt.mf.metric', scope: 'window' as const, type: 'pick' as const, initial: 'mid', calc: false, onTarget: 'keep' as const, place: { detail: true },
        values: (['mid', 'b', 'c'] as const).map((id) => ({ id, term: `baro.opt.mf.metric.${id}` })) },
      { key: 'size', term: 'baro.opt.mf.size', scope: 'window' as const, type: 'number' as const, initial: 2, min: 1, max: 4, step: 1, calc: false, onTarget: 'keep' as const, place: { detail: true } },
      { key: 'trend', term: 'baro.opt.mf.trend', scope: 'window' as const, type: 'flag' as const, initial: false, calc: false, onTarget: 'keep' as const, place: { detail: true } },
      { key: 'cam', term: 'baro.opt.mf.cam', scope: 'window' as const, type: 'flag' as const, initial: false, calc: false, onTarget: 'keep' as const, place: { detail: true } },
      ...(['good', 'low', 'sel', 'factor'] as const).map((key) => ({ key, term: `baro.opt.mf.${key}`, scope: 'window' as const, initial: '', calc: false, onTarget: 'keep' as const, place: {} })),
    ],
    Body: ModelfitBody, detail: { target: ModelfitTargetPart, picked: ModelfitPickedPart, result: ModelfitResultPart }, min: { w: 720, h: 520 },
  },
  ...(['rollsum'] as const).map((id): WindowKind => ({
    id, term: `baro.kind.${id}`, one: `baro.kind.${id}.one`, icon: 'a-report',
    ribbon: [{ tab: 'tab.roll', group: 'baro.g.overview' }], unit: 'baro-unit-roll',
    follows: 'product', takes: { unit: 'roll', way: 'overlay', fit: 'both', picks: ['product', 'roll', 'bar'], same: ['product'], mixed: 'refuse', order: 'tree' },
    options: CARDS_OPTIONS, Body: makeCardsBody('sum'), min: { w: 320, h: 220 }, done: true, // (걸음 4 — rc8's card · 15 켬)
  })),
  {
    // rc5 #4 ① (S9d 걸음 0 §3-1 · 검토 S7-81 — U-164 (가)): 프로파일 비교 — several groups (equipment × model) on one sheet: a
    // mixed pick split into its groups (the frame's `mixed: 'split'`), each group's rolls (five a group — rc8's rule, the body
    // says what is not drawn); the level table opens it for six groups at most (levels.ts groupsRow)
    id: 'rollcmp', term: 'baro.kind.rollcmp', one: 'baro.kind.rollcmp.one', icon: 'a-compare',
    ribbon: [{ tab: 'tab.roll', group: 'baro.g.overview' }], unit: 'baro-unit-roll',
    follows: 'product', takes: { unit: 'roll', way: 'overlay', fit: 'both', picks: ['product', 'roll', 'bar'], same: ['product'], mixed: 'split', order: 'tree' },
    options: ROLLCMP_OPTIONS, commands: ROLLCMP_COMMANDS /* (U-185: 전체 보기 · 값 맞춤) */, Body: RollcmpBody, detail: { picked: RollcmpPicked, result: RollcmpResult }, min: { w: 420, h: 260 }, done: true,
  },
  {
    // 롤 비교: every roll of the model — not the rolls chosen (V070_13b2 O ②: rc8 drew it beside the chosen rolls' card): a
    // roll or a bar picked goes up to its model (fit up)
    id: 'rollstats', term: 'baro.kind.rollstats', one: 'baro.kind.rollstats.one', icon: 'a-pool', ribbon: [{ tab: 'tab.roll', group: 'baro.g.overview' }], unit: 'baro-unit-roll',
    // (rc5 #4 ② · 검토 S7-81: up to six models on one sheet — a block each · the level table opens it for six at most)
    follows: 'product', takes: { unit: 'product', way: 'one', fit: 'both', downFrom: ['eq'], picks: ['eq', 'product', 'roll', 'bar'], max: 6, over: 'refuse', mixed: 'refuse', order: 'tree' },
    options: ROLLSTATS_OPTIONS, Body: RollstatsBody, min: { w: 320, h: 220 }, done: true, // (15 켬)
  },
  {
    // 5단계 차례 3-가 (S5_차례3가_걸음0_매트릭스.md · NOTE_1125): the roll matrix — the model's rolls whole (part: whole —
    // the rolls picked and the bar are marks: rc8's 둘레); rolls · bars · a model picked go up to their model; several models
    // = bands on one sheet (3-나 걸음 3 — up to 1,000 rolls drawn, the rest said; more than 1,000 models refused).
    id: 'rollmatrix', term: 'baro.kind.rollmatrix', one: 'baro.kind.rollmatrix.one', icon: 'a-matrix',
    ribbon: [{ tab: 'tab.roll', group: 'baro.g.overview', big: true }], unit: 'baro-unit-roll',
    // (7단계 차례 0 걸음 1 — the level table's E1 · E+: an equipment picked → its models as bands; down from an equipment only)
    follows: 'product', takes: { unit: 'product', way: 'one', fit: 'both', downFrom: ['eq'], mark: ['roll', 'bar'], part: 'whole', picks: ['eq', 'product', 'roll', 'bar'], max: 1000, over: 'refuse', mixed: 'refuse', order: 'tree' },
    options: MATRIX_OPTIONS, carry: ['assume'], Body: MatrixBody, detail: { result: MatrixLegendPart }, min: { w: 480, h: 280 }, done: true, // (rc5 #6: the legends in '결과') // (걸음 15 켬 — opened here in a build given out) // (만약 보기 ⑤: opened from 만약 보기 — its result's key goes on: carry)
    commands: MATRIX_COMMANDS, optionsAt: ['cell', 'empty'], map: GRID_MAP, // (걸음 10 — the grid's map: UI_02 2.2b) // (걸음 9 — its quick menu's places · its options at a cell · empty space — NOTE_1125 8.5) // (걸음 4 — rc8's MatrixPanel, given its model · marks · options)
  },
  // 5단계 차례 4 (S5_차례4_걸음0_풀링_마진.md · review S5-8 §2): 풀링 추세 · 마진·Grade — off, their places kept and why said
  // (U-46), until their bodies come (걸음 4). One model at a time — several: paged (Q4 — PageUp · PageDown, as the FP charts);
  // the rolls · bar picked are marks (마진·Grade: the rolls it weighs — none: every roll of the model).
  ...(['rollpooled', 'rollmargin'] as const).map((id): WindowKind => ({
    id, term: `baro.kind.${id}`, one: `baro.kind.${id}.one`, icon: id === 'rollpooled' ? 'a-pool' : 'a-margin',
    ribbon: id === 'rollpooled' ? [{ tab: 'tab.roll', group: 'baro.g.dist' }] : [{ tab: 'tab.roll', group: 'baro.g.quality' }, { tab: 'tab.eq', group: 'baro.g.quality' }], unit: 'baro-unit-roll',
    follows: 'product', takes: { unit: 'product', way: 'page', fit: 'both', downFrom: ['eq'], mark: ['roll', 'bar'], part: 'whole', picks: ['eq', 'product', 'roll', 'bar'], max: 1, over: 'page', order: 'tree' },
    options: id === 'rollpooled' ? POOLED_OPTIONS : MARGIN_OPTIONS, min: { w: 360, h: 240 },
    // (걸음 4 — rc8's panels, given their model · options · answers — they took the ribbon's old-frame rows' places)
    done: true, // (걸음 15 켬 — opened here in a build given out; toOld stays for 옛 틀로)
    Body: id === 'rollpooled' ? PooledBody : MarginBody, ...(id === 'rollmargin' ? { commands: MARGIN_COMMANDS } : {}),
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'roll', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, params: { tab: id === 'rollpooled' ? 'pooled' : 'margin' }, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
  })),
  // 5단계 차례 5 (S5_차례5_걸음0_사슬_진단_경향.md · review S5-10): 품질 사슬 · 롤 경향 · 진단 — off, their places kept and why
  // said (U-46), until their bodies come (걸음 4). One model at a time — several: paged; the rolls picked are marks (none: the
  // period's first roll — Q4, rc8's). 롤 경향 · 진단 carry the group's analysis condition (the FP run chart's).
  {
    // rc5 #4 ③ (S9d 걸음 0 §3-3 · 검토 S7-81 — U-165 L8): 겹쳐 보기 — the picked rolls' bars on one layer axis (rc8's overlay as a
    // window) · groups (equipment × model) split on one sheet, four at most (levels.ts 'over4') · ten rolls a group · 600 bars
    id: 'rolloverlay', term: 'baro.kind.rolloverlay', one: 'baro.kind.rolloverlay.one', icon: 'a-layers',
    ribbon: [{ tab: 'tab.roll', group: 'baro.g.dist' }], unit: 'baro-unit-roll',
    follows: 'product', takes: { unit: 'roll', way: 'overlay', fit: 'both', picks: ['product', 'roll', 'bar'], same: ['product'], mixed: 'split', order: 'tree' },
    options: ROLLOVERLAY_OPTIONS, commands: ROLLOVERLAY_COMMANDS /* (U-185) */, Body: RolloverlayBody, detail: { picked: RolloverlayPicked, result: RolloverlayResult }, min: { w: 520, h: 320 }, done: true,
  },
  ...(['rollchain', 'rolltrend', 'rolldiag'] as const).map((id): WindowKind => ({
    id, term: `baro.kind.${id}`, one: `baro.kind.${id}.one`, icon: id === 'rollchain' ? 'a-chain' : id === 'rolltrend' ? 'a-trend' : 'info',
    // (rc8's rows' places and sizes — 품질 사슬 · 롤 경향 big, 진단 small; a big one goes before the small ones of its group)
    ribbon: id === 'rollchain' ? [{ tab: 'tab.roll', group: 'baro.g.quality', big: true }] : id === 'rolltrend' ? [{ tab: 'tab.roll', group: 'baro.g.flow', big: true }] : [{ tab: 'tab.roll', group: 'baro.g.rview' }],
    unit: 'baro-unit-roll',
    follows: 'product', takes: { unit: 'product', way: 'page', fit: 'both', downFrom: ['eq'], mark: ['roll', 'bar'], part: 'whole', picks: ['eq', 'product', 'roll', 'bar'], max: 1, over: 'page', order: 'tree' },
    options: id === 'rollchain' ? CHAIN_OPTIONS : id === 'rolltrend' ? TREND_OPTIONS : DIAG_OPTIONS, min: { w: 360, h: 240 },
    // (걸음 4 — rc8's parts, given their rolls · options · answers; 품질 사슬 first. Not done — a build given out sends them to
    //  the old roll screen's tab, the model chosen)
    done: true, // (걸음 15 켬 — opened here in a build given out; toOld stays for 옛 틀로)
    Body: id === 'rollchain' ? ChainBody : id === 'rolltrend' ? TrendBody : DiagBody,
    ...(id === 'rollchain' ? { commands: CHAIN_COMMANDS } : id === 'rolltrend' ? { commands: TREND_COMMANDS } : {}),
    // (U-176 ⑤ · RC8 부품 대조 '조작 안내': rc8's rt-hint · chain-hint in the [?] — only their own lines; the rest is the frame's map)
    ...(id === 'rollchain' ? { map: [{ keys: '← →', does: 'baro.chain.map.dir' }] } : id === 'rolltrend' ? { map: [{ keys: 'core.map.k.drag', does: 'baro.rt.map.drag' }] } : {}),
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'roll', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, params: { tab: id === 'rollchain' ? 'chain' : 'trend' }, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
  })),
  // 6단계 형상 지수 — first light (U-140): the bar's indices against its equipment x model's usual (app/barnorm). Done (G6).
  {
    id: 'barindex', term: 'baro.kind.barindex', one: 'baro.kind.barindex.one', icon: 'a-index',
    ribbon: [{ tab: 'tab.bar', group: 'baro.g.index', big: true }], unit: 'baro-unit-bar',
    follows: 'bar', takes: BAR_TAKES, words: { unfit: 'baro.level.unfit.bar' }, offer: BAR_OFFER,
    options: BARINDEX_OPTIONS, /* (6단계 걸음 7) */ min: { w: 360, h: 240 },
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'bar', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    done: true, // (G6 받음 — 6단계 켬 · rc3: a build given out opens the window; toOld stays for 옛 틀로)
    Body: BarIndexBody, detail: { ...BAR_DETAIL, result: withMargin(BarIndexResult) }, // (NOTE_1201b: 지수의 이야기 = '결과' 탭)
  },
  // 6단계 FP 모두 — first light: rc8's FpAll · the chosen layer through the host · a title → the FP chart window.
  {
    id: 'barfpall', term: 'baro.kind.barfpall', one: 'baro.kind.barfpall.one', icon: 'a-fpall',
    ribbon: [{ tab: 'tab.bar', group: 'baro.g.cam', big: true }], unit: 'baro-unit-bar',
    follows: 'bar', takes: BAR_TAKES, words: { unfit: 'baro.level.unfit.bar' }, offer: BAR_OFFER,
    options: FPALL_OPTIONS, commands: BARFPALL_COMMANDS, min: { w: 480, h: 360 }, // (6단계 걸음 7)
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'bar', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    done: true, // (G6 받음 — 6단계 켬 · rc3: a build given out opens the window; toOld stays for 옛 틀로)
    Body: BarFpAllBody, detail: BAR_DETAIL, // (NOTE_1201b §5: 대상 · 선택 항목 — the Bar windows' one part)
  },
  // 6단계 상면 겹침 — first light: rc8's intersection drawing, open · an edge → the group's layer.
  {
    id: 'baroverlap', term: 'baro.kind.baroverlap', one: 'baro.kind.baroverlap.one', icon: 'a-overlap',
    ribbon: [{ tab: 'tab.bar', group: 'baro.g.shape', big: true }], unit: 'baro-unit-bar',
    follows: 'bar', takes: BAR_TAKES, words: { unfit: 'baro.level.unfit.bar' }, offer: BAR_OFFER,
    options: [], min: { w: 260, h: 300 },
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'bar', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    done: true, // (G6 받음 — 6단계 켬 · rc3: a build given out opens the window; toOld stays for 옛 틀로)
    Body: BarOverlapBody, detail: BAR_DETAIL, // (NOTE_1201b §5: 대상 · 선택 항목 — the Bar windows' one part)
  },
  // 6단계 층 성분 — first light: rc8's LayerProfiles · the chosen layer through the host (read and set).
  {
    id: 'barprof', term: 'baro.kind.barprof', one: 'baro.kind.barprof.one', icon: 'a-layers',
    ribbon: [{ tab: 'tab.bar', group: 'baro.g.shape', big: true }], unit: 'baro-unit-bar',
    follows: 'bar', takes: BAR_TAKES, words: { unfit: 'baro.level.unfit.bar' }, offer: BAR_OFFER,
    options: BARPROF_OPTIONS, /* (6단계 걸음 7) */ min: { w: 420, h: 320 }, commands: BARPROF_COMMANDS, // (2-5 — rc8's own menu's lines)
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'bar', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    done: true, // (G6 받음 — 6단계 켬 · rc3: a build given out opens the window; toOld stays for 옛 틀로)
    Body: BarProfBody, detail: { ...BAR_DETAIL, result: withMargin(BarProfResult) }, // (NOTE_1201b: 추세 표 = '결과' 탭)
  },
  // 6단계 요인 폭포 — first light: rc8's CausePanel through the host (the layer → the group's · focus · what-if → the window's own).
  {
    id: 'barcause', term: 'baro.kind.barcause', one: 'baro.kind.barcause.one', icon: 'a-water',
    ribbon: [{ tab: 'tab.bar', group: 'baro.g.index', big: true }], unit: 'baro-unit-bar',
    follows: 'bar', takes: BAR_TAKES, words: { unfit: 'baro.level.unfit.bar' }, offer: BAR_OFFER,
    options: [], min: { w: 360, h: 300 },
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'bar', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    done: true, // (G6 받음 — 6단계 켬 · rc3: a build given out opens the window; toOld stays for 옛 틀로)
    Body: BarCauseBody, detail: { ...BAR_DETAIL, result: withMargin(FactorLevelsPart) }, // (NOTE_1201b §5 · 7-나 걸음 3: '결과' = the margin card + the factors at their level)
  },
  // 6단계 결론 — first light: the server's rule table, every fragment · a layer → the group's selection. Done (G6).
  {
    id: 'barconcl', term: 'baro.kind.barconcl', one: 'baro.kind.barconcl.one', icon: 'a-concl',
    ribbon: [{ tab: 'tab.bar', group: 'baro.g.verdict', big: true }], unit: 'baro-unit-bar',
    follows: 'bar', takes: BAR_TAKES, words: { unfit: 'baro.level.unfit.bar' }, offer: BAR_OFFER,
    options: [], min: { w: 320, h: 160 },
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'bar', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    done: true, // (G6 받음 — 6단계 켬 · rc3: a build given out opens the window; toOld stays for 옛 틀로)
    Body: BarConclBody, detail: BAR_DETAIL, // (NOTE_1201b §5: 대상 · 선택 항목 — the Bar windows' one part)
  },
  // 6단계 층 상세 — first light: rc8's LayerDetail at the group's layer (its number → this bar's place). Done (G6).
  {
    id: 'barlayer', term: 'baro.kind.barlayer', one: 'baro.kind.barlayer.one', icon: 'a-layerdetail',
    ribbon: [{ tab: 'tab.bar', group: 'baro.g.shape', big: true }], unit: 'baro-unit-bar',
    follows: 'bar', takes: BAR_TAKES, words: { unfit: 'baro.level.unfit.bar' }, offer: BAR_OFFER,
    options: BARLAYER_OPTIONS, /* (6단계 걸음 7) */ min: { w: 320, h: 260 },
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'bar', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    done: true, // (G6 받음 — 6단계 켬 · rc3: a build given out opens the window; toOld stays for 옛 틀로)
    Body: BarLayerBody, detail: BAR_DETAIL, // (NOTE_1201b §5: 대상 · 선택 항목 — the Bar windows' one part)
  },
  // 6단계 걸음 3 (PRECHECK_6 — the 3D view's first light): rc8's Bar3D, one bar of the group at a time (paged as the FP chart)
  // · the values moved to the window's host (barStore.MOVED). Done (G6).
  {
    id: 'bar3d', term: 'baro.kind.bar3d', one: 'baro.kind.bar3d.one', icon: 'a-3d',
    ribbon: [{ tab: 'tab.bar', group: 'baro.g.shape', big: true }], unit: 'baro-unit-bar', // (S7-58 §4: 홈's own line — homeKinds)
    follows: 'bar', takes: BAR_TAKES, words: { unfit: 'baro.level.unfit.bar' }, offer: BAR_OFFER,
    options: BAR3D_OPTIONS /* (6단계 걸음 7 part 1) */, min: { w: 360, h: 300 }, gl: true /* (rc5 #1: the frame draws four at once) */, commands: BAR3D_COMMANDS, // (S7-14 §2 — 층 재생)
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'bar', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    done: true, // (G6 받음 — 6단계 켬 · rc3: a build given out opens the window; toOld stays for 옛 틀로)
    map: BAR3D_MAP, // (검토 S7-85 §2: rc8's hint-3d in the [?])
    Body: Bar3DBody, detail: BAR_DETAIL, // (NOTE_1201b §5: 대상 · 선택 항목 — the Bar windows' one part)
  },
  // 5단계 차례 6 (S5_차례6_걸음0_Datum추세.md · review S5-12 §5): Datum 추세 — as 품질 사슬 · 롤 경향: one model, the rolls
  // picked (only the model: the period's first roll), the group's condition; its scatter's indexes the window's (Q1). Done (걸음 15 — rc3).
  {
    id: 'rolldatum', term: 'baro.kind.rolldatum', one: 'baro.kind.rolldatum.one', icon: 'a-datum',
    ribbon: [{ tab: 'tab.roll', group: 'baro.g.flow', big: true }], unit: 'baro-unit-roll',
    follows: 'product', takes: { unit: 'product', way: 'page', fit: 'both', downFrom: ['eq'], mark: ['roll', 'bar'], part: 'whole', picks: ['eq', 'product', 'roll', 'bar'], max: 1, over: 'page', order: 'tree' },
    options: DATUM_OPTIONS, commands: DATUM_COMMANDS, min: { w: 360, h: 240 },
    map: [{ keys: 'Shift+클릭', does: 'baro.dt.map.pair' }], // (검토 S7-85 §2: rc8's datum-hint — the rest is the frame's map)
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'roll', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, params: { tab: 'datum' }, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    done: true, // (걸음 15 켬 — rc3 에 듦 (S6-25a · G6): a build given out opens the window; toOld stays for 옛 틀로)
    Body: DatumBody,
  },
  // 5단계 차례 7 · 층 히트맵 (S5_차례7_걸음0 §1 — rc4): as Datum 추세 — one model, the rolls picked (only the model: the period's
  // first roll), rc8's address keys as the window's options. Done (걸음 15 — rc3).
  {
    id: 'rollheat', term: 'baro.kind.rollheat', one: 'baro.kind.rollheat.one', icon: 'a-heat',
    ribbon: [{ tab: 'tab.roll', group: 'baro.g.dist', big: true }], unit: 'baro-unit-roll',
    follows: 'product', takes: { unit: 'product', way: 'page', fit: 'both', downFrom: ['eq'], mark: ['roll', 'bar'], part: 'whole', picks: ['eq', 'product', 'roll', 'bar'], max: 1, over: 'page', order: 'tree' },
    options: HEAT_OPTIONS, min: { w: 360, h: 240 },
    map: [{ keys: 'Ctrl+휠 (왼쪽 층 번호 위)', does: 'baro.heat.map.layers' }], // (검토 S7-85 §2: rc8's lh-hint — the rest is the frame's map)
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'roll', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, params: { tab: 'layers' }, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    done: true, // (걸음 15 켬 — rc3 에 듦 (S6-25a · G6): a build given out opens the window; toOld stays for 옛 틀로)
    Body: HeatBody,
  },
  // 5단계 차례 7 · 애니메이션 걸음 2: rc8's AnimWindow in a window (the same rolls as 층 히트맵). Done (걸음 15 — rc3).
  {
    id: 'rollanim', term: 'baro.kind.rollanim', one: 'baro.kind.rollanim.one', icon: 'a-anim',
    ribbon: [{ tab: 'tab.roll', group: 'baro.g.play', big: true }], unit: 'baro-unit-roll',
    follows: 'product', takes: { unit: 'product', way: 'page', fit: 'both', downFrom: ['eq'], mark: ['roll', 'bar'], part: 'whole', picks: ['eq', 'product', 'roll', 'bar'], max: 1, over: 'page', order: 'tree' },
    options: ANIM_OPTIONS, min: { w: 420, h: 320 },
    commands: ANIM_COMMANDS, map: ANIM_MAP, // (걸음 3 — rc8's keys through the frame's one place)
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'roll', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    done: true, // (걸음 15 켬 — rc3 에 듦 (S6-25a · G6): a build given out opens the window; toOld stays for 옛 틀로)
    Body: AnimBody,
  },
  // 7단계 차례 1 걸음 3-3 (S7_차례1_걸음0 §8): 현상 지도 A — equipment × phenomenon. Its level row is the stage's `s7.A`
  // (levels KIND_LEVEL — D · F · E+ · P, equipment 2 or more); a data set picked goes down to its equipment (inside the
  // fence), a model up to its equipment. Not done (G7): a work build opens it, marked as being made.
  {
    id: 'eqmap', term: 'baro.kind.eqmap', one: 'baro.kind.eqmap.one', icon: 'a-matrix',
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview', big: true }],
    takes: { unit: 'eq', way: 'pool', fit: 'both', mark: ['product'], picks: ['dataset', 'eq', 'product'], max: 1000, over: 'refuse', order: 'tree', empty: 'root' }, // (D: nothing picked — the data set whole · S7-29 §3)
    options: [...EQMAP_OPTIONS, EQMAP_CARRY], detail: { ...EQ_DETAIL, picked: EqmapPicked, result: EqmapResult } /* (rc5 #3: the equipment '대상' · its own two) */, Body: EqmapBody, min: { w: 480, h: 320 }, map: GRID_MAP, // (걸음 4-3: the entered cell's phenomenon — 현상 지도 B carries it)
    done: true, // (차례 1 끝 — 검토 S7-34 §1: 켬 · rc4 에 듦)
  },
  // 7단계 차례 1 걸음 4-2 (S7_차례1_걸음4_걸음0 §1 · S7-30 §3): the equipment × model grid — two ribbon lines, one body; they
  // differ only in the colour they open with (현상 지도 B: a phenomenon · 설비 비교: rc8's MARGIN middle). Level s7.A (the
  // split's strip, s7.B, comes in 걸음 5). Not done (G7) — rc8's 설비 비교 row stays for the given builds.
  ...([['eqmapb', 'settle', 'a-matrix'], ['eqcompare', 'q.mid', 'a-compare']] as const).map(([id, initial, icon]): WindowKind => ({
    id, term: `baro.kind.${id}`, one: `baro.kind.${id}.one`, icon,
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview' }],
    takes: { unit: 'eq', way: 'pool', fit: 'both', mark: ['product'], picks: ['dataset', 'eq', 'product'], max: 1000, over: 'refuse', order: 'tree', empty: 'root' },
    options: id === 'eqmapb' ? EQMAPB_OPTIONS : EQCOMPARE_OPTIONS, Body: makeGridBody(initial), detail: { ...EQ_DETAIL, ...makeGridParts(initial) } /* (rc5 #3: '대상' · its own two) */, commands: eqgridCommands(id), min: { w: 480, h: 320 }, map: GRID_MAP,
    ...(id === 'eqmapb' ? { carry: ['colour'], carryFrom: ['eqmap'] } : {}), // (걸음 4-3: opened from map A — the phenomenon of the cell entered · S8-24 §4: not 설비 × 모델 비교's quality colour)
    done: true, // (차례 1 끝 — 검토 S7-34 §1: 켬 · rc4 에 듦)
  })),
  // 7단계 차례 3 걸음 1 (S7_차례3_걸음0_타임라인 §3): 설비 타임라인 — rc8's ② timeline in a window, the data set whole by
  // name at first (takes.empty). Not done (G7); the old row '타임라인' stays for the given builds.
  {
    id: 'eqtimeline', term: 'baro.kind.eqtimeline', one: 'baro.kind.eqtimeline.one', icon: 'a-timeline',
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview', big: true }],
    takes: { unit: 'eq', way: 'pool', fit: 'both', mark: ['product', 'roll'], picks: ['dataset', 'eq', 'product', 'roll'], max: 1000, over: 'refuse', order: 'tree', empty: 'root' },
    options: EQTIMELINE_OPTIONS, commands: EQTIMELINE_COMMANDS, detail: { ...EQ_DETAIL, picked: EqtimelinePicked, result: EqtimelineResult } /* (rc5 #3: '대상' · its own two) */, Body: EqtimelineBody, // (S7-35a: no 띠의 색 option — rc8's colours; 걸음 3: the marks laid on it)
    min: { w: 640, h: 360 },
    done: true, // (차례 3 걸음 2 — 검토 S7-36 §1: 켬 · rc4 에 듦; toOld stays for 옛 틀로)
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'equipment', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
  },
  // 7단계 차례 3 걸음 4 (S7_차례3_걸음4_걸음0_설비요약): 설비 요약 — rc8's ② 설비 진단 in a window, one equipment at a time
  // (paged); a roll · model picked reads up to its equipment. Not done yet — a build given out: the old ② 설비 비교.
  {
    id: 'eqsummary', term: 'baro.kind.eqsummary', one: 'baro.kind.eqsummary.one', icon: 'info',
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview' }],
    follows: 'eq' /* (rc5 #2: the frame's '지금 묶음' at its equipment) */, takes: { unit: 'eq', way: 'page', fit: 'both', mark: ['product', 'roll'], picks: ['eq', 'product', 'roll'], max: 1, over: 'page', order: 'tree' },
    options: EQSUMMARY_OPTIONS, detail: { ...EQ_DETAIL, picked: EqsummaryPicked, result: EqsummaryResult } /* (rc5 #3: '대상' · its own two) */, Body: EqsummaryBody, min: { w: 360, h: 320 },
    carry: ['cut'], // (잇기 대조표 E10: opened from 설비 순위 — its grade line goes on)
    done: true, // (차례 3 걸음 4 — 검토 S7-40 §1: 켬 · rc4 에 듦; toOld stays for 옛 틀로)
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'equipment', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, params: { view: 'compare' }, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
  },
  // 7단계 차례 3 걸음 5 (S7_차례3_걸음5_걸음0_관리도): 관리도 — one equipment's rolls (rc8's timeline roll values) with its
  // centre · limits from its earlier rolls, the EWMA, rc8's change point and the records. Paged.
  {
    id: 'eqcontrol', term: 'baro.kind.eqcontrol', one: 'baro.kind.eqcontrol.one', icon: 'a-trend',
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview' }],
    follows: 'eq' /* (rc5 #2: the frame's '지금 묶음' at its equipment) */, takes: { unit: 'eq', way: 'page', fit: 'both', mark: ['product', 'roll'], picks: ['eq', 'product', 'roll'], max: 1, over: 'page', order: 'tree' },
    options: EQCONTROL_OPTIONS, commands: EQCONTROL_COMMANDS /* (U-185) */, detail: { ...EQ_DETAIL, picked: EqcontrolPicked, result: EqcontrolResult } /* (rc5 #3: the equipment '대상' — one part · its own two) */, Body: EqcontrolBody, min: { w: 420, h: 280 },
    done: true, // (차례 3 걸음 5 — 검토 S7-41 §1: 켬 · rc4 에 듦; no old row — rc8 had no 관리도)
  },
  // 7단계 차례 2 걸음 1 (S7_차례2_걸음0_순위_기여): 설비 순위 — rc8 ②'s equipment effects [순위 | 깔때기] in a window; the data
  // set whole at first (the computation is the data set's — a pick · the fence narrow the rows drawn). Not done yet.
  {
    id: 'eqrank', term: 'baro.kind.eqrank', one: 'baro.kind.eqrank.one', icon: 'a-index',
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview' }],
    takes: { unit: 'eq', way: 'pool', fit: 'both', mark: ['product', 'roll'], picks: ['dataset', 'eq', 'product', 'roll'], max: 1000, over: 'refuse', order: 'tree', empty: 'root' },
    options: EQRANK_OPTIONS, detail: { ...EQ_DETAIL, picked: EqrankPicked, result: EqrankResult } /* (rc5 #3: the equipment '대상' · its own two) */, Body: EqrankBody, min: { w: 400, h: 320 },
    done: true, // (차례 2 — 검토 S7-43 §1: 켬 · rc4 에 듦; toOld stays for 옛 틀로)
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'equipment', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, params: { view: 'compare' }, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
  },
  // 7단계 차례 6 (S7_차례6_걸음0_실험후보 · 검토 S7-47 §3 3): 실험 후보 — one row per equipment with the equipment windows'
  // answers joined (no new number); the data set whole at first (the ranking's computation — a pick narrows the rows). Not done yet.
  {
    id: 'eqcand', term: 'baro.kind.eqcand', one: 'baro.kind.eqcand.one', icon: 'a-index',
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview' }],
    takes: { unit: 'eq', way: 'pool', fit: 'both', mark: ['product', 'roll'], picks: ['dataset', 'eq', 'product', 'roll'], max: 1000, over: 'refuse', order: 'tree', empty: 'root' },
    options: EQCAND_OPTIONS, detail: { ...EQ_DETAIL, picked: EqcandPicked, result: EqcandResult } /* (rc5 #3: the equipment '대상' · its own two) */, Body: EqcandBody, min: { w: 640, h: 320 },
    done: true, // (차례 6 — 검토 S7-48 §1: 켬 · rc4 에 듦)
  },
  // 7단계 차례 6 (S7_차례6_걸음0_관계보기 · 검토 S7-47 §2): 관계 보기 — rc4 = the 한눈표 (one index against every parameter ·
  // three views · the states); the points' drawings rc5. The data set whole at first. Not done yet.
  {
    id: 'relation', term: 'baro.kind.relation', one: 'baro.kind.relation.one', icon: 'a-index',
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview' }],
    takes: { unit: 'eq', way: 'pool', fit: 'both', mark: ['product', 'roll'], picks: ['dataset', 'eq', 'product', 'roll'], max: 1000, over: 'refuse', order: 'tree', empty: 'root' },
    options: RELATION_OPTIONS, detail: { ...EQ_DETAIL, picked: RelationPicked, result: RelationResult } /* (rc5 #3: the equipment '대상' · its own two) */, Body: RelationBody, min: { w: 720, h: 360 },
    done: true, // (차례 6 — 검토 S7-51 §3: 셈 · 길 · 한눈표 켬 · rc4 에 듦; 점 그림 rc5)
  },
  // 검토 S7-59a (U-171 · NOTE_1201e §5): 성분 비교 — the FP run chart's 반복 · 흐름 over groups (equipment × model, up to six) and
  // rolls (up to twenty) on one sheet — a window that lays many on one sheet, so never split; a trial (시험) in rc4.
  {
    id: 'partcmp', term: 'baro.kind.partcmp', one: 'baro.kind.partcmp.one', icon: 'a-compare',
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview' }, { tab: 'tab.roll', group: 'baro.g.flow' }],
    takes: { unit: 'eq', way: 'pool', fit: 'both', mark: ['product', 'roll'], picks: ['eq', 'product', 'roll'], max: 1000, over: 'refuse', order: 'tree' },
    options: PARTCMP_OPTIONS, commands: PARTCMP_COMMANDS /* (U-185: 전체 보기 · 값 맞춤) */, Body: PartcmpBody, detail: PARTCMP_DETAIL, min: { w: 720, h: 420 },
    done: true, // (S7-59a — 시험 표식 · 12/2 18:00 에 받히지 않으면 rc5)
  },
  // 7단계 차례 5 걸음 4 (S7_차례5_걸음4_걸음0_넓은레벨 · 검토 S7-54 §3): 원인 흐름 — the wide level's Sankey (counts · the third column
  // when asked · no probability). The data set whole at first.
  {
    id: 'causeflow', term: 'baro.kind.causeflow', one: 'baro.kind.causeflow.one', icon: 'a-verdict',
    ribbon: [{ tab: 'tab.cause', group: 'baro.g.verdict' }],
    takes: { unit: 'eq', way: 'pool', fit: 'both', mark: ['product', 'roll'], picks: ['dataset', 'eq', 'product', 'roll'], max: 1000, over: 'refuse', order: 'tree', empty: 'root' },
    options: [], detail: { ...EQ_DETAIL, picked: CauseflowPicked, result: CauseflowResult } /* (rc5 #3: '대상' · its own two) */, Body: CauseflowBody, min: { w: 720, h: 360 },
    done: true, // (차례 5 걸음 4 — 검토 S7-56 §1: 켬 · rc4 에 듦)
  },
  // 7단계 차례 2 걸음 4 (D2 8.6 · S7-41a §2-2): 레벨 기여 — each index's variation in four parts counted in order; the data set
  // whole at first. New (rc8 had none) — not done yet.
  {
    id: 'eqlevels', term: 'baro.kind.eqlevels', one: 'baro.kind.eqlevels.one', icon: 'a-layers',
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview' }],
    takes: { unit: 'eq', way: 'pool', fit: 'both', mark: ['product', 'roll'], picks: ['dataset', 'eq', 'product', 'roll'], max: 1000, over: 'refuse', order: 'tree', empty: 'root' },
    options: [], detail: { ...EQ_DETAIL, picked: EqlevelsPicked, result: EqlevelsResult } /* (rc5 #3: the equipment '대상' · its own two) */, Body: EqlevelsBody, min: { w: 420, h: 300 },
    done: true, // (차례 2 — 검토 S7-43 §1: 켬 · rc4 에 듦)
  },
  // 7단계 차례 2 걸음 5 (PRECHECK_7 E): 손실 Pareto — the factors' margin use in order with the running share; the data set
  // whole at first. New (rc8 had its numbers in compare's summary line only) — not done yet.
  {
    id: 'eqpareto', term: 'baro.kind.eqpareto', one: 'baro.kind.eqpareto.one', icon: 'a-water',
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview' }],
    takes: { unit: 'eq', way: 'pool', fit: 'both', mark: ['product', 'roll'], picks: ['dataset', 'eq', 'product', 'roll'], max: 1000, over: 'refuse', order: 'tree', empty: 'root' },
    options: [], detail: { ...EQ_DETAIL, picked: EqparetoPicked, result: EqparetoResult } /* (rc5 #3: the equipment '대상' · its own two) */, Body: EqparetoBody, min: { w: 420, h: 300 },
    done: true, // (차례 2 — 검토 S7-43 §1: 켬 · rc4 에 듦)
  },
  // 7단계 차례 2 걸음 6 (S7_차례2_걸음6_걸음0_설비요인): 설비 × 요인 — every equipment's factor profile (rc8 설비 진단's) in one
  // grid; the data set whole at first. Not done yet.
  {
    id: 'eqfactors', term: 'baro.kind.eqfactors', one: 'baro.kind.eqfactors.one', icon: 'a-heat',
    ribbon: [{ tab: 'tab.eq', group: 'baro.g.eqview' }],
    takes: { unit: 'eq', way: 'pool', fit: 'both', mark: ['product', 'roll'], picks: ['dataset', 'eq', 'product', 'roll'], max: 1000, over: 'refuse', order: 'tree', empty: 'root' },
    options: EQFACTORS_OPTIONS, detail: { ...EQ_DETAIL, picked: EqfactorsPicked, result: EqfactorsResult } /* (rc5 #3: the equipment '대상' · its own two) */, Body: EqfactorsBody, min: { w: 420, h: 300 },
    done: true, // (차례 2 — 검토 S7-44 §1: 켬 · rc4 에 듦)
  },
  // 7단계 차례 4 걸음 1 (S7_차례4_걸음0_원인분석): 원인 분석 — rc8's ⑤ in a window, one equipment × model at a time (paged; an
  // equipment picked: its models in turn), the rolls marked are its rolls. Not done yet — a build given out: the old ⑤.
  {
    id: 'causean', term: 'baro.kind.causean', one: 'baro.kind.causean.one', icon: 'a-verdict', // (not 'cause' — core holds that word · L-2)
    ribbon: [{ tab: 'tab.cause', group: 'baro.g.verdict', big: true }],
    // (U-178 · 검토 S7-87d §2: the unit is the equipment — its models and rolls marked, any model mixed; several equipments paged)
    follows: 'eq' /* (rc5 #2 · U-178: the frame's '지금 묶음' at its equipment) */, takes: { unit: 'eq', way: 'page', fit: 'both', mark: ['product', 'roll'], part: 'marks', picks: ['eq', 'product', 'roll'], max: 1, over: 'page', order: 'tree' },
    // (1b: the choices inside the view, kept with the window — on no tool row · menu · detail pane; another target: reset)
    options: [
      // (rc5 #3 · S7_설비원인 §1: the tab chosen on the tool row — one button and its list; the family · the candidate stay the view's own)
      { key: 'tab', term: 'baro.opt.causean.tab', scope: 'window' as const, type: 'pick' as const, toolsOne: true, initial: 'evidence', calc: false, onTarget: 'keep' as const, place: { tools: 5, menu: true },
        values: CAUSE_TABS.map((id) => ({ id, term: `baro.opt.causean.tab.${id}` })) },
      ...(['fam', 'cand'] as const).map((key) => ({ key, term: `baro.opt.causean.${key}`, scope: 'window' as const, initial: '', calc: false, onTarget: 'reset' as const, place: {} })),
      // (U-178 · S7-87d §2-2: the rolls chosen in the window — its own, never the app's pick · another target: back to the target's)
      { key: 'rolls', term: 'baro.opt.causean.rolls', scope: 'window' as const, type: 'list' as const, initial: null, calc: false, onTarget: 'reset' as const, place: {} },
      // (차례 5 걸음 3 · S7-86 §2: Sankey A's [그래도 펼쳐 보기] — kept with the window · pressed in the folded picture · off at first)
      { key: 'expandSmall', term: 'baro.opt.causean.expandSmall', scope: 'window' as const, type: 'flag' as const, initial: false, calc: false, onTarget: 'keep' as const, place: {} },
    ],
    Body: CauseBody, min: { w: 520, h: 360 },
    done: true, // (차례 4 걸음 1 — 검토 S7-46 §2: 켬 · rc4 에 듦; toOld stays for 옛 틀로)
    toOld: (c: CmdCtx) => { const tree = baroTree(); if (tree) toLegacy({ tree, screen: 'cause', root: c.root ?? null, members: c.hit ? [c.hit] : c.members, say: (s) => c.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
  },
], Object.keys(KIND_LEVEL)))));
