// The process's ribbon (UI_08 2장 R-1 ~ R-27 — slice ③-나): the 1판's tabs and buttons, made into commands. An analysis
// not moved yet goes to its old screen through the bridge, with what is chosen and the data set, and carries the side
// mark (ARCH_07 6.2 — on, never kept off). What comes after keeps its place, off, with the reason (U-46). The frame's
// own (windows · boards · explorer · detail pane · theme · 발표 보기) are core's; the FP run chart is the first model
// window's (`open.fprun`). A chart's tool row (value kinds · layers · zoom — R-23) comes with that window.
import type { Command } from '../core/commands';
import { t } from '../core/terms';
import { createElement } from 'react';
import { toLegacy, type OldScreen } from './legacy/bridge';
import { About, Changes } from './panels';
import type { BaroTree } from './tree';

type P = { tab: string; group: string; big?: boolean };
type Row = { id: string; term: string; one: string; icon: string; places: P[] }
  & ({ old: OldScreen; params?: Record<string, string> } | { later: string } | { panel: 'changes' | 'about' }
    // 12-나: the window in use does it (its body's handler) — off, with why, while it cannot
    | { view: string; off: string });

const f = (group: string, big = true): P => ({ tab: 'tab.file', group, big });
const h = (group: string, big = true): P => ({ tab: 'tab.home', group, big });
const e = (group: string, big = true): P => ({ tab: 'tab.eq', group, big });
const r = (group: string, big = true): P => ({ tab: 'tab.roll', group, big });
const b = (group: string, big = true): P => ({ tab: 'tab.bar', group, big });
const c = (group: string, big = true): P => ({ tab: 'tab.cause', group, big });
const o = (group: string, big = true): P => ({ tab: 'tab.tool', group, big });
const v = (group: string, big = true): P => ({ tab: 'tab.view', group, big });
const hp = (group: string, big = true): P => ({ tab: 'tab.help', group, big });
const rollTab = (id: string, icon: string, tab: string, places: P[]): Row => ({ id, term: `baro.c.${id}`, one: `baro.c1.${id}`, icon, places, old: 'roll', params: { tab } });

export const ROWS: Row[] = [
  // 파일 · 홈
  { id: 'go.data', term: 'baro.c.go.data', one: 'baro.c1.go.data', icon: 'o-db', places: [f('baro.g.data')], old: 'data' },
  { id: 'data.db', term: 'baro.c.data.db', one: 'baro.c1.data.db', icon: 'a-dbin', places: [f('baro.g.data'), h('baro.g.import')], old: 'data' },
  { id: 'data.file', term: 'baro.c.data.file', one: 'baro.c1.data.file', icon: 'a-filein', places: [f('baro.g.data'), h('baro.g.import')], old: 'data' },
  { id: 'ws.save', term: 'baro.c.ws.save', one: 'baro.c1.ws.save', icon: 'save', places: [f('baro.g.ws'), h('baro.g.save')], later: 'baro.off.u46' },
  { id: 'ws.open', term: 'baro.c.ws.open', one: 'baro.c1.ws.open', icon: 'folder', places: [f('baro.g.ws')], later: 'baro.off.u46' },
  { id: 'export.img', term: 'baro.c.export.img', one: 'baro.c1.export.img', icon: 'img', places: [f('baro.g.export', false), h('baro.g.export', false), o('baro.g.export', false)], view: 'export.img', off: 'baro.off.imgByWindow' }, // (U-109: on while the window in use gives a picture),
  { id: 'export.xlsx', term: 'baro.c.export.xlsx', one: 'baro.c1.export.xlsx', icon: 'xls', places: [f('baro.g.export', false), h('baro.g.export', false), o('baro.g.export', false)], view: 'export.xlsx', off: 'baro.off.byWindow' },
  { id: 'export.md', term: 'baro.c.export.md', one: 'baro.c1.export.md', icon: 'md', places: [f('baro.g.export', false), h('baro.g.export', false), o('baro.g.export', false), c('baro.g.report', false)], later: 'baro.off.byWindow' },
  { id: 'home.add', term: 'baro.c.home.add', one: 'baro.c1.home.add', icon: 'plus', places: [h('baro.g.often', false)], later: 'baro.off.u46' },
  { id: 'home.edit', term: 'baro.c.home.edit', one: 'baro.c1.home.edit', icon: 'tool', places: [h('baro.g.often', false)], later: 'baro.off.u46' },
  { id: 'find.goto', term: 'baro.c.find.goto', one: 'baro.c1.find.goto', icon: 'goto', places: [h('core.group.find', false)], later: 'baro.off.u46' },
  { id: 'find.bookmark', term: 'baro.c.find.bookmark', one: 'baro.c1.find.bookmark', icon: 'star', places: [h('core.group.find', false)], later: 'baro.off.u46' },
  // 설비 분석
  { id: 'eq.timeline', term: 'baro.c.eq.timeline', one: 'baro.c1.eq.timeline', icon: 'a-timeline', places: [e('baro.g.eqview')], old: 'equipment' },
  { id: 'eq.compare', term: 'baro.c.eq.compare', one: 'baro.c1.eq.compare', icon: 'a-compare', places: [e('baro.g.eqview')], old: 'equipment', params: { view: 'compare' } },
  { id: 'eq.report', term: 'baro.c.eq.report', one: 'baro.c1.eq.report', icon: 'a-report', places: [h('baro.g.often'), e('baro.g.quality')], old: 'equipment' },
  rollTab('roll.margin', 'a-margin', 'margin', [e('baro.g.quality'), r('baro.g.quality')]),
  { id: 'go.roll', term: 'baro.c.go.roll', one: 'baro.c1.go.roll', icon: 'o-ro', places: [e('baro.g.next'), b('baro.g.next'), c('baro.g.next')], old: 'roll' },
  // 롤 분석
  { id: 'roll.matrix', term: 'baro.c.roll.matrix', one: 'baro.c1.roll.matrix', icon: 'a-matrix', places: [r('baro.g.overview')], old: 'roll' },
  rollTab('roll.trend', 'a-trend', 'trend', [h('baro.g.often'), r('baro.g.flow')]),
  rollTab('roll.datum', 'a-datum', 'datum', [r('baro.g.flow')]),
  rollTab('roll.layers', 'a-heat', 'layers', [r('baro.g.dist')]),
  rollTab('roll.pooled', 'a-pool', 'pooled', [r('baro.g.dist')]),
  rollTab('roll.chain', 'a-chain', 'chain', [r('baro.g.quality')]),
  { id: 'roll.diag', term: 'baro.c.roll.diag', one: 'baro.c1.roll.diag', icon: 'info', places: [r('baro.g.rview', false)], old: 'roll' },
  { id: 'roll.side', term: 'baro.c.roll.side', one: 'baro.c1.roll.side', icon: 'llr', places: [r('baro.g.rview', false)], old: 'roll' },
  { id: 'roll.anim', term: 'baro.c.roll.anim', one: 'baro.c1.roll.anim', icon: 'a-anim', places: [r('baro.g.play'), o('baro.g.play')], old: 'roll' },
  { id: 'go.bar', term: 'baro.c.go.bar', one: 'baro.c1.go.bar', icon: 'o-ba', places: [r('baro.g.next'), c('baro.g.next')], old: 'bar' },
  { id: 'go.cause', term: 'baro.c.go.cause', one: 'baro.c1.go.cause', icon: 'a-verdict', places: [r('baro.g.next'), b('baro.g.next')], old: 'cause' },
  // Bar 분석
  { id: 'bar.3d', term: 'baro.c.bar.3d', one: 'baro.c1.bar.3d', icon: 'a-3d', places: [h('baro.g.often'), b('baro.g.shape')], old: 'bar' },
  { id: 'bar.layers', term: 'baro.c.bar.layers', one: 'baro.c1.bar.layers', icon: 'a-layers', places: [b('baro.g.shape')], old: 'bar' },
  { id: 'bar.index', term: 'baro.c.bar.index', one: 'baro.c1.bar.index', icon: 'a-index', places: [b('baro.g.index')], old: 'bar' },
  { id: 'bar.water', term: 'baro.c.bar.water', one: 'baro.c1.bar.water', icon: 'a-water', places: [b('baro.g.index')], old: 'bar' },
  { id: 'bar.fp', term: 'baro.c.bar.fp', one: 'baro.c1.bar.fp', icon: 'a-fp', places: [b('baro.g.cam')], old: 'bar' },
  // 원인 분석
  { id: 'cause.verdict', term: 'baro.c.cause.verdict', one: 'baro.c1.cause.verdict', icon: 'a-verdict', places: [h('baro.g.often'), c('baro.g.verdict')], old: 'cause' },
  { id: 'cause.cand', term: 'baro.c.cause.cand', one: 'baro.c1.cause.cand', icon: 'a-cand', places: [c('baro.g.verdict')], old: 'cause' },
  { id: 'cause.table', term: 'baro.c.cause.table', one: 'baro.c1.cause.table', icon: 'a-eqroll', places: [c('baro.g.evidence')], old: 'cause' },
  { id: 'cause.data', term: 'baro.c.cause.data', one: 'baro.c1.cause.data', icon: 'a-data', places: [c('baro.g.evidence')], old: 'cause' },
  { id: 'cause.copy', term: 'baro.c.cause.copy', one: 'baro.c1.cause.copy', icon: 'copy', places: [c('baro.g.report', false)], old: 'cause' },
  // 도구 · 보기 · 도움말
  { id: 'tool.tune', term: 'baro.c.tool.tune', one: 'baro.c1.tool.tune', icon: 'a-tune', places: [o('baro.g.tune')], old: 'data' },
  { id: 'tool.layout', term: 'baro.c.tool.layout', one: 'baro.c1.tool.layout', icon: 'newwin', places: [o('baro.g.layout')], later: 'baro.off.lastLayout' },
  { id: 'help.docs', term: 'baro.c.help.docs', one: 'baro.c1.help.docs', icon: 'help', places: [hp('baro.g.help')], later: 'baro.off.u46' },
  { id: 'help.keys', term: 'baro.c.help.keys', one: 'baro.c1.help.keys', icon: 'kbd', places: [hp('baro.g.help')], later: 'baro.off.u46' },
  { id: 'help.changes', term: 'baro.c.help.changes', one: 'baro.c1.help.changes', icon: 'book', places: [hp('baro.g.build')], panel: 'changes' },
  { id: 'help.about', term: 'baro.c.help.about', one: 'baro.c1.help.about', icon: 'info', places: [f('baro.g.info'), hp('baro.g.build')], panel: 'about' },
  { id: 'mon', term: 'baro.tab.mon', one: 'baro.tab.monSoon', icon: 'a-monitor', places: [], later: 'baro.off.monitor' },
  { id: 'view.newtab', term: 'baro.c.view.newtab', one: 'baro.c1.view.newtab', icon: 'newwin', places: [v('baro.g.win')], later: 'baro.off.nextBuild' },
];

/** The tabs between 홈 and 보기 (R-1 · R-2 · R-3). */
export const TABS = [
  { id: 'tab.eq', term: 'baro.tab.eq', unit: 'baro-unit-equipment' },
  // (the 1판's group order — the model window's FP 연속 차트 opens the 층 흐름 group, S4-22)
  { id: 'tab.roll', term: 'baro.tab.roll', unit: 'baro-unit-roll', groups: ['baro.g.overview', 'baro.g.flow', 'baro.g.dist', 'baro.g.quality', 'baro.g.rview', 'baro.g.play', 'baro.g.next'] },
  { id: 'tab.bar', term: 'baro.tab.bar', unit: 'baro-unit-bar' },
  { id: 'tab.cause', term: 'baro.tab.cause', unit: 'baro-unit-cause' },
  { id: 'tab.mon', term: 'baro.tab.mon', soon: 'baro.tab.monSoon' },
  { id: 'tab.tool', term: 'baro.tab.tool' },
];

/** The rows as commands: to the old screen through the bridge (with the side mark), or kept off (U-46). */
export function ribbonCommands(tree: BaroTree): Command[] {
  return ROWS.map((x): Command => ({
    id: `baro.${x.id}`, term: x.term, one: x.one, icon: x.icon, scope: 'app', place: { ribbon: x.places, search: true },
    ...('later' in x ? { later: x.later, run: () => {} } : 'view' in x ? {
      when: (cx) => (cx.can?.(x.view) ? null : x.off), run: (cx) => { cx.view?.(x.view); },
    } : 'panel' in x ? {
      run: (cx) => cx.show?.(t(x.term), x.panel === 'changes' ? createElement(Changes) : createElement(About, { root: cx.root ?? null })),
    } : {
      badge: 'baro.badge.old',
      run: (cx) => { toLegacy({ tree, screen: x.old, root: cx.root ?? null, members: cx.members, params: x.params, say: (s) => cx.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
    }),
  }));
}

/** What is not moved to the 2판 frame yet (ARCH_07 6.2 · C-18 — made from the registries, never counted by hand): the
 *  ribbon's analyses that go to the old frame, and the window kinds not done (step 15 takes one off). Term keys. */
export function notMoved(kinds: { term: string; done?: boolean }[]): string[] {
  return [...ROWS.filter((x) => 'old' in x).map((x) => x.term), ...kinds.filter((k) => !k.done).map((k) => k.term)];
}

/** Whether the kinds not done open their windows (step 15 · S4-65): the development server always; a work build (the gate's —
 *  VITE_R2R_WORK=1) only with `?unfinished` in the address; a build given out never, whatever the address says. */
export const unfinishedOf = (env: { dev: boolean; work: boolean }, search: string): boolean => env.dev || (env.work && new URLSearchParams(search).has('unfinished'));
