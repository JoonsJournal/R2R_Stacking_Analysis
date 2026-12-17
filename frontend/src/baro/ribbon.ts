// The process's ribbon (UI_08 2장 R-1 ~ R-27 — slice ③-나): the 1판's tabs and buttons, made into commands. An analysis
// not moved yet goes to its old screen through the bridge, with what is chosen and the data set, and carries the side
// mark (ARCH_07 6.2 — on, never kept off). What comes after keeps its place, off, with the reason (U-46). The frame's
// own (windows · boards · explorer · detail pane · theme · 발표 보기) are core's; the FP run chart is the first model
// window's (`open.fprun`). A chart's tool row (value kinds · layers · zoom — R-23) comes with that window.
import { DbConnect } from './dbConnect';
import { DatasetsPanel } from './datasetsPanel';
import { FileModal } from './fileModal';
import { TunePanel } from './tunePanel';
import { SettingsPanel } from './settingsPanel';
import { KeysPanel, type KeyRow } from './keysPanel';
import type { Command } from '../core/commands';
import { pickedLevel } from './pickedLevel';
import { sameRef } from '../core/targets/types';
import { t } from '../core/terms';
import { createElement } from 'react';
import { toLegacy, type OldScreen } from './legacy/bridge';
import { About, Changes } from './panels';
import type { BaroTree } from './tree';
import { oldRowOff, type OldLevel } from './levels';
import { goBars, goRoll, goWindow } from './pass';
import { runXlsx } from './exportJob';
import { qualityReportUrl } from './qualityReport';
import { LoadProgressPanel } from './dbSteps';
import { AlignPanel } from './alignPanel';
import { G9 } from './sepWin';

type P = { tab: string; group: string; big?: boolean };
type Row = { id: string; term: string; one: string; icon: string; places: P[] }
  // (7단계 차례 0 걸음 1: `level` — the analysis an old-frame line is, read against what is picked: baro/levels; none = any level)
  // (차례 8 걸음 1: `win` — a window with that handler takes the line first; else the old frame's)
  & ({ old: OldScreen; params?: Record<string, string>; level?: OldLevel; win?: string } | { later: string } | { href: string } | { panel: 'changes' | 'about' | 'db' | 'datasets' | 'file' | 'tune' | 'settings' | 'keys' }
    // (걸음 2-3: a 넘기기 line of the 2판 — it changes the pick: baro/pass)
    | { go: 'bars' | 'roll' | 'cause' | 'eq'; level: OldLevel }
    // 12-나: the window in use does it (its body's handler) — off, with why, while it cannot
    | { view: string; off: string }
    // 차례 8 걸음 2: a 2판 file made by a job from the target (baro/qualityReport) — its level as the old line's
    | { make: 'quality'; level: OldLevel });

const f = (group: string, big = true): P => ({ tab: 'tab.file', group, big });
const h = (group: string, big = true): P => ({ tab: 'tab.home', group, big });
const e = (group: string, big = true): P => ({ tab: 'tab.eq', group, big });
const r = (group: string, big = true): P => ({ tab: 'tab.roll', group, big });
const b = (group: string, big = true): P => ({ tab: 'tab.bar', group, big });
const c = (group: string, big = true): P => ({ tab: 'tab.cause', group, big });
const o = (group: string, big = true): P => ({ tab: 'tab.tool', group, big });
const v = (group: string, big = true): P => ({ tab: 'tab.view', group, big });
const hp = (group: string, big = true): P => ({ tab: 'tab.help', group, big });

export const ROWS: Row[] = [
  // 파일 · 홈
  { id: 'go.data', term: 'baro.c.go.data', one: 'baro.c1.go.data', icon: 'o-db', places: [f('baro.g.data')], panel: 'datasets' }, // (8단계 §2-3: the 2판 data set window)
  { id: 'data.db', term: 'baro.c.data.db', one: 'baro.c1.data.db', icon: 'a-dbin', places: [f('baro.g.data'), h('baro.g.import')], panel: 'db' }, // (8단계 §2-1: the 2판 modal — not the old ① screen)
  { id: 'data.file', term: 'baro.c.data.file', one: 'baro.c1.data.file', icon: 'a-filein', places: [f('baro.g.data'), h('baro.g.import')], panel: 'file' }, // (8단계 §2-2: the 2판 modal)
  // (G9 §3: the frame's 작업 공간 저장 · 열기 do it — these off buttons leave the ribbon while the switch is on)
  { id: 'ws.save', term: 'baro.c.ws.save', one: 'baro.c1.ws.save', icon: 'save', places: G9.wsFile ? [] : [f('baro.g.ws'), h('baro.g.save')], later: 'baro.off.u46' },
  { id: 'ws.open', term: 'baro.c.ws.open', one: 'baro.c1.ws.open', icon: 'folder', places: G9.wsFile ? [] : [f('baro.g.ws')], later: 'baro.off.u46' },
  { id: 'export.img', term: 'baro.c.export.img', one: 'baro.c1.export.img', icon: 'img', places: [f('baro.g.export', false), h('baro.g.export', false), o('baro.g.export', false), c('baro.g.report', false)], view: 'export.img', /* (U-191 카드 PNG: on the 원인 분석 tab too — the card on the tab shown) */ off: 'baro.off.imgByWindow' }, // (U-109: on while the window in use gives a picture),
  { id: 'export.xlsx', term: 'baro.c.export.xlsx', one: 'baro.c1.export.xlsx', icon: 'xls', places: [f('baro.g.export', false), h('baro.g.export', false), o('baro.g.export', false)], view: 'export.xlsx', off: 'baro.off.byWindow' },
  { id: 'export.md', term: 'baro.c.export.md', one: 'baro.c1.export.md', icon: 'md', places: [f('baro.g.export', false), h('baro.g.export', false), o('baro.g.export', false), c('baro.g.report', false)], view: 'export.md', off: 'baro.off.byWindow' }, // (차례 8 걸음 1: the window that has a report — 원인 분석 · 진단)
  { id: 'home.add', term: 'baro.c.home.add', one: 'baro.c1.home.add', icon: 'plus', places: [], later: 'baro.off.u46' }, // (S7-58 §4: off 홈 — 홈의 편집은 9단계 · U-159)
  { id: 'home.edit', term: 'baro.c.home.edit', one: 'baro.c1.home.edit', icon: 'tool', places: [], later: 'baro.off.u46' },
  { id: 'find.goto', term: 'baro.c.find.goto', one: 'baro.c1.find.goto', icon: 'goto', places: [], later: 'baro.off.u46' }, // (S7-58 §4: a line that is 'later' does not take 홈's room)
  { id: 'find.bookmark', term: 'baro.c.find.bookmark', one: 'baro.c1.find.bookmark', icon: 'star', places: [], later: 'baro.off.u46' },
  // 설비 분석
  { id: 'eq.timeline', term: 'baro.c.eq.timeline', one: 'baro.c1.eq.timeline', icon: 'a-timeline', places: [e('baro.g.eqview')], old: 'equipment', level: { of: 'eq' } },
  { id: 'eq.compare', term: 'baro.c.eq.compare', one: 'baro.c1.eq.compare', icon: 'a-compare', places: [e('baro.g.eqview')], old: 'equipment', params: { view: 'compare' }, level: { of: 'eq' } },
  { id: 'eq.report', term: 'baro.c.eq.report', one: 'baro.c1.eq.report', icon: 'a-report', places: [e('baro.g.quality')], make: 'quality', level: { of: 'eq' } }, // (차례 8 걸음 2: the 2판's — rc8's ② [xlsx] as it was)
  { id: 'go.roll', term: 'baro.c.go.roll', one: 'baro.c1.go.roll', icon: 'o-ro', places: [e('baro.g.next'), b('baro.g.next'), c('baro.g.next')], go: 'roll', level: { of: 'roll', pass: true } },
  // 롤 분석
  // (5단계 차례 7: 층 히트맵 is a kind now — rollheat; its old row is gone)
  { id: 'roll.side', term: 'baro.c.roll.side', one: 'baro.c1.roll.side', icon: 'llr', places: [r('baro.g.rview', false)], old: 'roll', level: { of: 'roll' } },
  // (5단계 차례 7 · 애니메이션 걸음 2: 애니메이션 is a kind now — rollanim; its old row is gone)
  { id: 'go.bar', term: 'baro.c.go.bar', one: 'baro.pass.bars.one', icon: 'o-ba', places: [r('baro.g.next'), c('baro.g.next')], go: 'bars', level: { of: 'bar', pass: true } },
  { id: 'go.cause', term: 'baro.c.go.cause', one: 'baro.c1.go.cause', icon: 'a-verdict', places: [r('baro.g.next'), b('baro.g.next')], go: 'cause', level: { of: 'cause', pass: true } }, // (차례 7 걸음 1: the 2판 window)
  // (걸음 2 — review S7-2 §2 ②: 설비 분석 is ↑ at a model · a roll — its 넘기기 line: the old frame's 설비 분석 with what is picked,
  //  until those windows come — 차례 1 ~ 3)
  { id: 'go.eq', term: 'baro.c.go.eq', one: 'baro.c1.go.eq', icon: 'o-eq', places: [r('baro.g.next'), c('baro.g.next')], go: 'eq', level: { of: 'eq', pass: true } }, // (차례 7 걸음 1: the 2판 window)
  // Bar 분석
  // (6단계 걸음 3: 3D 보기 is a kind now — bar3d; its old row is gone)
  // (bar.layers → the kind barprof — 6단계 층 성분)
  // (6단계: 형상 지수 is a kind now — barindex; its old row is gone)
  // (bar.water → the kind barcause — 6단계 요인 폭포)
  // (bar.fp — rc8's floating FP windows → the kind barfpall · the 2판 FP chart window: 6단계 FP 모두)
  // 원인 분석
  { id: 'cause.verdict', term: 'baro.c.cause.verdict', one: 'baro.c1.cause.verdict', icon: 'a-verdict', places: [c('baro.g.verdict')], old: 'cause', level: { of: 'cause' } },
  { id: 'cause.cand', term: 'baro.c.cause.cand', one: 'baro.c1.cause.cand', icon: 'a-cand', places: [c('baro.g.verdict')], old: 'cause', level: { of: 'cause' } },
  { id: 'cause.table', term: 'baro.c.cause.table', one: 'baro.c1.cause.table', icon: 'a-eqroll', places: [c('baro.g.evidence')], old: 'cause', level: { of: 'cause' } },
  { id: 'cause.data', term: 'baro.c.cause.data', one: 'baro.c1.cause.data', icon: 'a-data', places: [c('baro.g.evidence')], old: 'cause', level: { of: 'cause' } },
  { id: 'cause.copy', term: 'baro.c.cause.copy', one: 'baro.c1.cause.copy', icon: 'copy', places: [c('baro.g.report', false)], old: 'cause', level: { of: 'cause' }, win: 'cause.copy' }, // (차례 8 걸음 1: a 원인 분석 window with its report takes it — else the old frame's as before)
  // 도구 · 보기 · 도움말
  { id: 'tool.tune', term: 'baro.c.tool.tune', one: 'baro.c1.tool.tune', icon: 'a-tune', places: [o('baro.g.tune')], panel: 'tune' }, // (8단계 §2-5: the 2판 modal)
  { id: 'tool.settings', term: 'baro.c.tool.settings', one: 'baro.c1.tool.settings', icon: 'gear', places: [o('baro.g.tune')], panel: 'settings' }, // (8단계 §2-4)
  // (G9 §2: the frame's 보기 › 창 배치 ▾ does it — this off button leaves the ribbon while the switch is on)
  { id: 'tool.layout', term: 'baro.c.tool.layout', one: 'baro.c1.tool.layout', icon: 'newwin', places: G9.layouts ? [] : [o('baro.g.layout')], later: 'baro.off.lastLayout' },
  { id: 'help.docs', term: 'baro.c.help.docs', one: 'baro.c1.help.docs', icon: 'help', places: [hp('baro.g.help')], href: 'manual/index.html' }, // (S7-174a · U-203: rc8 — the manual made from docs (scripts/make_manual.py), a browser tab)
  { id: 'help.keys', term: 'baro.c.help.keys', one: 'baro.c1.help.keys', icon: 'kbd', places: [hp('baro.g.help')], panel: 'keys' }, // (S7-174a)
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
/** The places of a window's quick menu a 넘기기 line shows at (every one a body names — the frame's and the Bar windows'). */
const PASS_AT = ['empty', 'cell', 'row', 'col', 'region', 'band', 'point', 'span', 'layer', 'factor'];
// (8단계 S8_5: a modal opens another — [DB 연결…] · [파일 불러오기…] · [조정 요약] from the data set window — through the show the
//  ribbon was given last, with the data set shown then)
let lastShow: { show?: (title: string, body: ReturnType<typeof createElement>) => void; root: string | null; keys?: () => KeyRow[] } = { root: null };
const PANEL_TERM: Record<string, string> = { align: 'baro.al.title', progress: 'baro.dsp.rebuild', keys: 'baro.keys.title', db: 'baro.c.data.db', file: 'baro.c.data.file', datasets: 'baro.c.go.data', tune: 'baro.c.tool.tune', settings: 'baro.c.tool.settings' };
const PANEL_CMD: Record<string, string> = { keys: 'baro.help.keys', db: 'baro.data.db', file: 'baro.data.file', datasets: 'baro.go.data', tune: 'baro.tool.tune', settings: 'baro.tool.settings' };
function showPanel(panel: string, term: string, at?: string | null) {
  const { show } = lastShow, root = at === undefined ? lastShow.root : at;
  if (!show) { document.querySelector<HTMLButtonElement>(`.core-ribbon [data-cmd="${PANEL_CMD[panel]}"], .core-ribbon-tabs ~ * [data-cmd="${PANEL_CMD[panel]}"]`)?.click(); return; } // (no modal opened yet this session — the ribbon's own button)
  show?.(t(term), panel === 'changes' ? createElement(Changes) : panel === 'db' ? createElement(DbConnect, { root }) : panel === 'datasets' ? createElement(DatasetsPanel, { root })
    : panel === 'file' ? createElement(FileModal, { root }) : panel === 'tune' ? createElement(TunePanel, { root }) : panel === 'settings' ? createElement(SettingsPanel, { root }) : panel === 'align' ? createElement(AlignPanel, { close: () => document.querySelector<HTMLButtonElement>('.core-dialog [data-cmd="dialog.close"]')?.click() }): panel === 'progress' ? createElement(LoadProgressPanel, { again: () => openPanel('datasets') }): panel === 'keys' ? createElement(KeysPanel, { keys: lastShow.keys?.() ?? [] }) : createElement(About, { root }));
}
/** Open one of the app's modals in place of the one shown. */
export const openPanel = (panel: 'db' | 'file' | 'datasets' | 'tune' | 'settings' | 'keys' | 'progress' | 'align', root?: string | null) => showPanel(panel, PANEL_TERM[panel], root);

export function ribbonCommands(tree: BaroTree, unitOf: (kind: string) => string | undefined = () => undefined): Command[] {
  return ROWS.map((x): Command => ({
    id: `baro.${x.id}`, term: x.term, one: x.one, icon: x.icon, scope: 'app',
    // (걸음 2-3: a 넘기기 line is in the quick menus' 넘기기 ▸ too — the frame leaves the off ones out)
    place: { ribbon: x.places, search: !(G9.wsFile && (x.id === 'ws.save' || x.id === 'ws.open')) /* (G9 §3: the frame's own are found) */, ...(x.id === 'help.keys' ? { key: '?' } : {}), // (S7-174a: '?' opens the key help — the frame's one key map)
      ...('level' in x && x.level?.pass ? { menu: 'pass' as const, at: PASS_AT } : {}) },
    ...('later' in x ? { later: x.later, run: () => {} } : 'href' in x ? { run: () => { window.open(new URL(x.href as string, document.baseURI).href, '_blank', 'noopener'); } } : 'view' in x ? {
      when: (cx) => (cx.can?.(x.view) ? null : x.off), run: (cx) => { cx.view?.(x.view); },
    } : 'go' in x ? {
      ...(x.go === 'bars' ? goBars(tree, unitOf) : x.go === 'roll' ? goRoll(tree, unitOf) : goWindow(tree, unitOf, x.go)),
    } : 'make' in x ? {
      when: (cx) => oldRowOff(x.level, pickedLevel(cx.hit && !cx.members.some((m) => sameRef(m, cx.hit)) ? [cx.hit] : cx.members, tree, cx)),
      run: (cx) => { const u = qualityReportUrl(cx.root, cx.members, cx.fence); if (!u) { cx.say?.(t('baro.report.outside')); return; }
        void runXlsx(u, 'quality_report.xlsx', (s) => cx.say?.(s)).catch((e) => cx.say?.(String(e instanceof Error ? e.message : e))); },
    } : 'panel' in x ? {
      run: (cx) => { lastShow = { show: cx.show, root: cx.root ?? null, keys: cx.keys }; showPanel(x.panel, PANEL_TERM[x.panel] ?? x.term); },
    } : {
      badge: 'baro.badge.old',
      // (the level table: what is picked — a row pressed outside the set is that row alone, as the frame's open lines)
      when: (cx) => (x.win && cx.can?.(x.win) ? null : oldRowOff(x.level, pickedLevel(cx.hit && !cx.members.some((m) => sameRef(m, cx.hit)) ? [cx.hit] : cx.members, tree, cx))),
      run: (cx) => { if (x.win && cx.can?.(x.win)) { cx.view?.(x.win); return; } toLegacy({ tree, screen: x.old, root: cx.root ?? null, members: cx.members, params: x.params, say: (s) => cx.say?.(s), words: (n) => t('baro.say.narrowed', n) }); },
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
