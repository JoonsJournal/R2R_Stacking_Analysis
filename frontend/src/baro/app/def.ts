// The process's registration (review S4-4): the only thing this app gives the frame (core/app).
import { setRootGo } from '../datasetsPanel';
import { WhereChips } from '../whereChips';
import { createElement } from 'react';
import { FilterSlice, PinLine } from '../FilterSlice';
import { filterCommands } from '../filterCommands';
import { pickedLevel } from '../pickedLevel';

const RANK: Record<string, number> = { dataset: 0, eq: 1, product: 2, roll: 3, bar: 4 }; // (걸음 3-3: above the window's unit)
import { xlsxActions, xlsxReady } from '../exportJob';
import type { AppDef } from '../../core/app/def';
import { windowId } from '../../core/app/world';
import { boardsToTabs } from '../../core/ws/up';
import { baroSource, FILTERS, SORTS } from '../explorer';
import { langCommands } from '../langCommands';
import { resetOptsCommand } from '../resetOpts';
import type { TargetRef } from '../../core/targets/types';
import type { Off } from '../../core/commands/types';
import { hasTerm, t } from '../../core/terms';
import { toLegacy } from '../legacy/bridge';
import { ribbonCommands, TABS as RIBBON_TABS, unfinishedOf } from '../ribbon';
import { search } from '../search';
import { KINDS } from '../kinds';
import { kindGate, kindRows, raisedLine } from '../levels';
import { splitParts } from '../splitParts';
import { pickedOf } from '../pass';
import { sameRef } from '../../core/targets/types';
import { within } from '../../core/app/lead';
import { readDatasets, realServer } from '../server';
import '../terms';
import { BaroTree, fenced } from '../tree';
import { setBaroTree } from '../treeRef';
import { askRep, onRepCame, REP, repAnswer, repFill, repOf } from '../rep';
import { pickerFill } from '../modelfit';
import { RepLine } from '../RepLine';
import { CtxBand } from '../CtxBand';

const CTX_LEVEL: Record<string, 'roll' | 'bar'> = { 'baro-unit-roll': 'roll', 'baro-unit-bar': 'bar' }; // (7-나 걸음 2: the windows that show the context strip)
import { G9, SEP_WIN } from '../sepWin';
import { spanZoomNow, spanZoomReady } from '../../lib/useChartNav';

/** Where the chosen things are: "EQ001 · CM03" (one equipment and model) · "EQ001" · else "설비 n". */
function where(m: TargetRef[]): string {
  const eqs = new Set(m.map((r) => r.id.split('|')[0]));
  const models = new Set(m.map((r) => r.id.split('|').slice(0, 2).join(' · ')));
  if (eqs.size === 1 && models.size === 1 && m[0].kind !== 'eq') return [...models][0];
  if (eqs.size === 1) return [...eqs][0];
  return t('baro.sum.eqs', { n: eqs.size });
}

/** A node's whole name (UI_07 E-61): a roll "R… · EQ · model", a bar "Bar n · R…", else its name. */
function who(tree: BaroTree, r: TargetRef): string {
  const i = tree.describe(r);
  if (r.kind === 'roll') { const [eq, product] = r.id.split('|'); return `${i.label} · ${eq} · ${product}`; }
  if (r.kind === 'bar') { const roll = (tree.path(r) ?? []).find((x) => x.kind === 'roll'); return roll ? `${i.label} · ${tree.describe(roll).label}` : i.label; }
  return i.label;
}

/** The detail pane's target tab (UI_08 D-22 · D-23 · Q3): a roll's summary · a bar's layers and grade · for several,
 *  the sum and each. Results (conclusions · numbers) come from a window — not here. */
function detailRows(tree: BaroTree, refs: TargetRef[]): [string, string][] {
  const d = (r: TargetRef) => tree.describe(r);
  if (refs.length === 1) {
    const r = refs[0], i = d(r), [eq, product] = r.id.split('|');
    // a roll's whole name is its code and its time — two lines read better than one cut (review S4-15)
    const [code, when] = (i.full ?? i.label).split('@');
    if (r.kind === 'roll') return [[t('baro.d.eq'), eq], [t('baro.d.product'), product], [t('baro.d.roll'), code], ...(when ? [[t('baro.d.rollTime'), when.replace('T', ' ')] as [string, string]] : []),
      [t('baro.d.bars'), String(i.count ?? '–')], [t('baro.d.grade'), i.mark ?? '–'], [t('baro.d.start'), i.start?.replace('T', ' ') ?? '–']];
    if (r.kind === 'bar') return [[t('baro.d.roll'), who(tree, r).split(' · ')[1] ?? '–'], [t('baro.d.layers'), String(i.count ?? '–')],
      [t('baro.d.barGrade'), i.mark ?? '–'], [t('baro.d.uid'), i.full ?? r.id]];
    return [[t(r.kind === 'eq' ? 'baro.d.eq' : 'baro.d.product'), i.label], [t('baro.d.rolls'), String(i.count ?? '–')]];
  }
  const rows: [string, string][] = [];
  if (refs.every((r) => r.kind === 'roll')) rows.push([t('baro.d.sum'), t('baro.sum.rolls', { n: refs.length, bars: refs.reduce((n, r) => n + (d(r).count ?? 0), 0) })]);
  else rows.push([t('baro.d.sum'), t('core.explorer.picked', { n: refs.length })]);
  for (const r of refs.slice(0, 20)) rows.push([d(r).label, `${d(r).count ?? '–'} · ${d(r).mark ?? '–'}`]);
  if (refs.length > 20) rows.push(['', t('core.detail.more', { n: refs.length - 20 })]);
  return rows;
}

/** The result tab until a window gives results (UI_08 Q4): rolls → the diagnosis in the frame that has it · bars →
 *  the Bar analysis there (ARCH_요약 #8 — the address mark switches this browser's frame, as [DB 연결] does). */
/** rc9 §5: the detail pane's band — the result rows' states (ids as the rows' `data-band` — 'band-' first: never a word core
 *  holds, L-2) · words · colours (영향 보기's marks). */
const RESULT_BAND = [{ id: 'band-big', term: 'baro.band.big', color: '#E07B00' }, { id: 'band-small', term: 'baro.band.small', color: '#F2B266' },
  { id: 'band-none', term: 'baro.band.none', color: '#9AA3AF' }, { id: 'band-cannot', term: 'baro.band.cannot', color: '#D5DAE1' }];

function resultSay(tree: BaroTree, refs: TargetRef[]) {
  const go = (screen: 'roll' | 'bar', params?: Record<string, string>) => () => {
    toLegacy({ tree, screen, root: refs[0]?.root ?? null, members: refs, params, say: () => {}, words: (n) => t('baro.say.narrowed', n) });
  };
  if (refs.some((r) => r.kind === 'roll')) return { term: 'baro.result.diag', more: 'baro.result.diagMore', action: { term: 'baro.result.diagGo', run: go('roll') } };
  // (bars: the 결론 window is the 2판's now (6단계) and a Bar window's 결과 tab gives its own — 'opens in the old frame' was wrong · 검토 S7-58)
  return null;
}

/** The start panel's cards (H-5 · H-6): the four analyses — the moved one opens its window, the others the old screen — and
 *  모니터링 (off). Each names a command that exists (startCards.test). */
export const START_CARDS = [
  { cmd: 'open.fprun', icon: 'a-fprun', unit: 'baro-unit-roll' },
  { cmd: 'baro.eq.timeline', icon: 'a-timeline', unit: 'baro-unit-equipment' },
  { cmd: 'open.bar3d', icon: 'a-3d', unit: 'baro-unit-bar' }, // (6단계: 9aae508 made the old line 'bar.3d' the kind bar3d — the card named the gone line and the frame dropped it; a build where the kind is not done sends it to the old frame, marked)
  { cmd: 'baro.cause.verdict', icon: 'a-verdict', unit: 'baro-unit-cause' },
  { cmd: 'baro.mon', icon: 'a-monitor' },
];

/** The level table's rows of the window kinds there are (baro/levels — by their unit). */
const LEVEL_ROWS = new Map(kindRows(KINDS.list).map((r) => [r.id, r]));
const MENU_QUIET = new Set(['eqmapb', 'eqcompare', 'eqtimeline', 'eqsummary', 'eqcontrol', 'eqrank', 'eqlevels', 'eqpareto', 'eqfactors', 'eqcand', 'relation', 'causeflow', 'causean']); // (their open lines: the ribbon's only — the equipment row's menu stays ≤ 12 lines; 설비 요약: S7_차례3_걸음4_걸음0 '넘으면 리본만')

/** rc6 걸음 3b: a pick above a bar whose every member has no representative → why (term) · one has one, or the answer not read
 *  yet → null (the frame decides, as before). */
function repWhy(refs: TargetRef[]): Off | null {
  const a = repAnswer(refs[0].root);
  if (!a) return null;
  const whys = refs.map((r) => repOf(a, r)).map((x) => ('ref' in x ? null : x.why));
  if (whys.some((w) => w === null)) return null;
  const w = whys[0] as string;
  return w === 'split' ? 'baro.rep.why.split' : w === 'few' ? 'baro.rep.why.few' : w === 'many' ? 'baro.rep.why.many' : w === 'missing' ? 'baro.rep.why.missing' : 'baro.rep.why.none';
}

export function baroApp(): AppDef {
  const tree = new BaroTree('/api', () => windowId('baro')); // (S4-24: this window waits for a rebuild)
  const server = realServer(); // (the one adapter — S4-31)
  const names = new Map<string, string>(); // root id → its name (the jobs' list)
  setBaroTree(tree); // (step 6: a window's way to the old frame)
  onRepCame(() => tree.poke()); // (rc6 걸음 2: the windows read again when the representative bars come)
  return {
    id: 'baro',
    shape: 2, // (rc5 #1: the 작업판 became tabs — shape 1 is copied up once, never touched — S9a §1-4)
    ups: { 1: boardsToTabs },
    // (U-174 · S7-71a: the representative below the '지금 묶음' — rc6 reckons it; rc5 holds the place, always none)
    // (rc6 걸음 2: the representative bar of the '지금 묶음' for the following Bar windows — baro/rep · repOn)
    leadFill: { fill: (m, unit) => pickerFill(m, unit) ?? repFill(m, unit), term: 'baro.lead.rep' }, // (REVIEW S8-24 §3 자: nothing picked → 모델 맞춤 보기's picker)
    title: 'baro.app',
    build: { name: String(import.meta.env.VITE_BUILD_NAME ?? 'dev'), made: Number(import.meta.env.VITE_BUILD_MADE ?? 0), shape: 2 },
    kinds: KINDS,
    tree,
    // (U-133 · review S5-11 조건 2: a data set received before the dummy split says so on its name — the explorer's root · the list)
    roots: async () => (await readDatasets()).map((d) => { names.set(d.id, d.name); return { id: d.id, name: d.dummyReload ? t('baro.ds.dummyReload', { name: d.name }) : d.name, n: d.n_bars, isDefault: d.default, stamp: d.updated ?? null }; }), // (G9 §3: `stamp` — the data set's 'updated')
    server, // (step 7: the frame's result store asks through the one adapter)
    // S4-32: the server's jobs (every one — the old frames' too) for the status line; a root made again cannot be stopped
    jobs: {
      list: async () => (await server.jobs()).jobs,
      actions: (j) => xlsxActions(j), extra: () => xlsxReady(), // (S4-25: [기다리지 않기] · the files let go and made since — [받기])
      stop: (id) => server.stop(id),
      name: (j) => {
        const root = j.root ? names.get(j.root) ?? j.root : '';
        return t(hasTerm(`baro.job.${j.kind}`) ? `baro.job.${j.kind}` : 'baro.job.other', { name: root });
      },
    },
    // (rc6 걸음 3: the data set in use — its representative answer asked now, so it is kept before a pick: the ribbon's
    //  on/off is read when the frame draws and does not wait for it · 물음 ④)
    titleChips: (o) => createElement(WhereChips, { root: o.root }), // (8단계 §4: where I am · where the data is from)
    // (8단계 §2-3: setRootGo — the data set window's [열기] goes the explorer's own way)
    explorer: (o) => (setRootGo(o.go), REP.on && o.root && askRep(o.root), baroSource({ tree, root: o.root, rootName: o.rootName, others: o.roots.map((r) => ({ id: r.id, name: r.name, n: r.n ?? 0 })),
      filter: o.filter, filters: o.filters, sort: o.sort, go: o.go, fence: o.fence })),
    explorerLabel: 'baro.explorer.label',
    Slice: (p) => createElement(FilterSlice, { ...p, tree }), // (걸음 3-2 — the filter slice: the fence's meaning is baro's)
    // 걸음 3-3 (§3): the slice under a window's head only when the filter narrows its target — what is picked is above its
    // unit (a data set · an equipment · a model); a roll · a bar picked as it is: none (its '밖 n' note only)
    // (rc6 걸음 2 뒤 절반: one bar that is a representative — '대표 bar …' first; the pin · the slice as before)
    headLine: (o) => [...(CTX_LEVEL[KINDS.get(o.kind)?.unit ?? ''] ? [{ id: 'baro.ctx', order: 1, node: (tight: boolean) => createElement(CtxBand, { win: o.win, level: CTX_LEVEL[KINDS.get(o.kind)!.unit!], units: o.units, root: o.root, tight }) }] : []), // (7-나 걸음 2 · R1: the context strip on the roll · Bar windows)
      ...(REP.on && o.units.length === 1 && o.units[0].kind === 'bar' ? [{ id: 'baro.rep', order: 3, node: (tight: boolean) => createElement(RepLine, { bar: o.units[0], pick: o.pick, tight }) }] : []), ...(o.pinned ? [{ id: 'baro.pin', order: 5, node: (tight: boolean) => createElement(PinLine, { fence: o.fence, unpin: o.unpin, tight }) }] : (o.root && fenced(o.fence) && (!o.units.length || o.members.some((m) => RANK[m.kind] < o.units.reduce((n, u) => Math.min(n, RANK[u.kind] ?? 4), 4)))
      ? [{ id: 'slice', order: 20, node: (tight: boolean) => createElement(FilterSlice, { tree, root: o.root as string, fence: o.fence, setFence: o.setFence, where: 'window', tight }) }] : []))],
    filters: FILTERS,
    sorts: SORTS,
    // S4-12: "EQ001 · CM03" — the same words as the foot's right; one bar drawn (a paged window — S4-27): its whole name first
    // (U-153 · review S7-6b §3: a 롤 분석 window opened from bars reads their roll — one level up; its head says so, the pick as it is)
    targetName: (units: TargetRef[], from: TargetRef[] = []) => { const name = units.length === 1 && units[0].kind === 'bar' ? `${who(tree, units[0])} · ${where(units)}` : where(units);
      const bars = from.filter((f) => f.kind === 'bar').length;
      return bars && units[0]?.kind !== 'bar' ? `${name} · ${bars === 1 ? t('baro.read.up.bar') : t('baro.read.up.bars', { n: bars })}` : name; },
    summary: (m: TargetRef[]) => { // UI_07 E-78: "선택 bar n" / "롤 n · bar N" · right: "설비 · 모델" or "설비 n"
      // (rc6 걸음 4 · 걸음 0 §4-3: one model · roll picked, its representative bar in the line — the explorer does not open to it)
      const rb = REP.on && m.length === 1 && (m[0].kind === 'product' || m[0].kind === 'roll') ? (() => { const a = repAnswer(m[0].root); const x = a ? repOf(a, m[0]) : null; return x && 'ref' in x ? x : null; })() : null;
      const right = rb ? `${where(m)} · ${t('baro.rep.foot', { roll: String(rb.info.roll ?? rb.ref.id.split('|')[2]).split('@')[0], bar: rb.info.label })}` : where(m);
      if (m.every((r) => r.kind === 'bar')) return { left: t('baro.sum.bars', { n: m.length }), right };
      if (m.every((r) => r.kind === 'roll')) { // (S4-61: NG bars apart, as the roll's line)
        const bars = m.reduce((n, r) => n + (tree.describe(r).count ?? 0), 0), ng = m.reduce((n, r) => n + (tree.describe(r).ng ?? 0), 0);
        return { left: t(ng ? 'baro.sum.rollsNg' : 'baro.sum.rolls', { n: m.length, bars, ng }), right };
      }
      return { left: t('core.explorer.picked', { n: m.length }), right };
    },
    who: (r: TargetRef) => who(tree, r),
    // (Enter · "…에서 열기" — NOTE_1125 8.4: a bar → FP 차트 · a roll → FP 연속 차트 · a model · an equipment → 롤 매트릭스)
    firstOf: { bar: 'fpchart', roll: 'fprun', product: 'rollmatrix', eq: 'rollmatrix' },
    detailKinds: ['roll', 'bar'],
    detailRows: (refs: TargetRef[]) => detailRows(tree, refs),
    resultSay: (refs: TargetRef[]) => resultSay(tree, refs),
    // (rc9 §5 · S8_rc9_step0_similar: the line above '결과' — the states a result marks its rows with (영향 보기's cells))
    resultBand: RESULT_BAND,
    // menu lines of this process (UI_07 E-69 · E-70): kept in place, off with the reason (U-46 · U-45)
    tabs: RIBBON_TABS,
    // the 1판's group order on the frame's tabs (R-17 · R-18)
    // 검토 S7-58 §4 · FEEDBACK_1201 M1: 홈 = the windows used most — the rest on their own tabs (and Ctrl K)
    homeKinds: ['fprun', 'rollmatrix', 'bar3d', 'causean'],
    groupOrder: {
      'tab.file': ['baro.g.data', 'baro.g.ws', 'core.group.ws', 'baro.g.export', 'baro.g.info'], // (G9 §3: the frame's 작업 공간 group where the off one was)
      'tab.home': ['core.group.start', 'baro.g.import', 'baro.g.save', 'core.group.save', 'core.group.windows', 'baro.g.often', 'core.group.arrange', 'core.group.find', 'baro.g.export'],
    },
    searchPlace: 'baro.search.place',
    search: (text, o) => search(tree, text, o),
    // the start panel's cards (H-5 · H-6): the four analyses — the moved one opens its window, the others the old screen
    start: START_CARDS,
    // step 15 (ARCH_07 6.2): a build for the work opens the kinds not done yet (the development server · `?unfinished`);
    // a build given out sends them to the old frame, with the same mark as the ribbon's analyses not moved
    // (S4-65: a build given out never — the address cannot open a window being made; a work build (VITE_R2R_WORK=1 — the
    //  gate's) with `?unfinished` only)
    // 7단계 차례 0 걸음 2-1: the level table (baro/levels) says over every kind's open line — what is picked is the set, or the
    // row pressed outside it (as the frame's open lines read it)
    // 걸음 2-2: a mixed pick read as its highest kind — said after the menu's head
    menuHead: (c) => raisedLine(pickedLevel(pickedOf(c), tree, c)),
    // (7단계 차례 1 · filter_pass_check: a row's menu holds twelve lines — 현상 지도 B is entered from map A's cell (one step at
    //  a time — 설계 §8) and 설비 × 모델 비교 from the ribbon: their open lines leave a target's menu; the ribbon keeps them)
    // (rc9 U-215 모델 맞춤 보기: the explorer's model (equipment × model) menu only — not the equipment · roll · bar menus)
    // (rc9 night 1217 bar_menu: '비슷한 것 찾기' on a bar's menu added a '설비 분석 ▸' line (13 > 12 — U-129) — hidden there; it stays
    //  on the ribbon · the explorer's equipment · model · roll menus, and a bar pick still opens it from the ribbon)
    gate: (kind, c) => ((MENU_QUIET.has(kind) || (kind === 'similar' && c.hit?.kind === 'bar') || (kind === 'modelfit' && c.hit?.kind !== 'product')) && c.hit ? { off: null, hide: true }
      : (() => { const refs = c.hit && !c.members.some((m) => sameRef(m, c.hit!)) ? [c.hit] : c.members; const row = LEVEL_ROWS.get(kind);
        // (rc6 걸음 3: a Bar window over rolls 2 ~ 4 — a window each roll (its representative); else the groups, as before)
        const rollsEach = row?.of === 'bar' && refs.length > 1 && refs.every((r) => r.kind === 'roll');
        const g = kindGate(row, pickedLevel(refs, tree, c), () => (rollsEach ? refs.map((r) => [r]) : splitParts(refs, tree, c.fence ?? {})));
        // (rc6 걸음 3b: open by the table, above a bar — no representative: off, the reason said (split · few · not reckoned))
        // (rc7 첫 일 · 검토 S7-156 §2: the set's current bar inside the pick (a matrix cell) — followed before the representative)
        if (REP.on && row?.of === 'bar' && !g && refs.length && refs.every((r) => r.kind !== 'bar') && !(c.cur?.kind === 'bar' && refs === c.members && within(tree, c.cur, refs))) { const why = repWhy(refs); if (why) return { off: why, hide: false }; }
        return g; })()),
    sepWin: SEP_WIN.on, // (별도 창 걸음 0 · U-188: the switch — off: '다른 브라우저 탭으로' as before)
    g9: { ...G9 }, // (G9 §1 · §2 · §3 — each switch apart)
    wsNote: 'baro.ws.note', // (G9 §3: the save window's line in this app's words)
    unfinished: () => unfinishedOf({ dev: !!import.meta.env.DEV, work: import.meta.env.VITE_R2R_WORK === '1' }, typeof location !== 'undefined' ? location.search : ''),
    oldBadge: 'baro.badge.old',
    commands: [
      ...ribbonCommands(tree, (kind) => KINDS.get(kind)?.unit),
      ...filterCommands(tree), // (걸음 3-5 — '거르기 ▸')
      ...langCommands(), // (U-184: 보기 › 언어 · 낱말 다시 읽기 · 낱말 표 내보내기)
      resetOptsCommand((k) => KINDS.get(k)?.options), // (U-176 ⑤: rc8's 처음 상태로 — the window's options)
      // 걸음 2-5 ② (review S7-10 §1): a Bar window's menu on a layer — the window does them (baro/barShared useBarMenu)
      // 검토 S8-8 R-3: '고른 구간으로 확대' — the window's own span (its handler 'span.zoom'), else a chart's drag span (lib/useChartNav)
      { id: 'baro.span.zoom', term: 'baro.c.span.zoom', one: 'baro.c1.span.zoom', icon: 'fit', scope: 'app', place: { ribbon: { tab: 'tab.view', group: 'baro.g.zoom' }, key: 'Z', search: true },
        when: (c) => (c.can?.('span.zoom') || spanZoomReady() ? null : 'baro.off.spanZoom'), run: (c) => { if (c.can?.('span.zoom')) c.view?.('span.zoom'); else spanZoomNow(); } },
      { id: 'baro.layer.pick', term: 'baro.barmenu.layer.pick', scope: 'window', needs: 'view', place: { menu: 'pick', placeOnly: true, at: ['layer'] } },
      { id: 'baro.layer.clear', term: 'baro.barmenu.layer.clear', scope: 'window', needs: 'view', when: (c) => (c.can?.('baro.layer.clear') ? null : 'baro.barmenu.noLayer'), place: { menu: 'pick', placeOnly: true, at: ['layer'] } },
      { id: 'baro.factor.focus', term: 'baro.barmenu.factor.focus', scope: 'window', needs: 'view', place: { menu: 'pick', placeOnly: true, at: ['factor'] } },
      { id: 'baro.cell.copy', term: 'baro.barmenu.cell.copy', scope: 'window', needs: 'view', place: { menu: 'edit', placeOnly: true, at: ['cell'] } },
      { id: 'baro.hide', term: 'baro.menu.hide', scope: 'app', later: 'baro.off.u46', targets: ['roll', 'bar'], run: () => {}, place: { menu: 'edit', treeOnly: true } },
      { id: 'baro.delete', term: 'baro.menu.delete', scope: 'app', when: () => 'baro.off.u45', targets: ['roll', 'bar'], run: () => {}, place: { menu: 'edit', treeOnly: true } },
    ],
    // E-18: no data received — both ways go to ① 데이터, in the frame that has it until it moves (ARCH_요약 #8)
    emptyRoots: { term: 'baro.empty', actions: [
      { term: 'baro.empty.db', run: () => window.location.assign('/data?shell=new') },
      { term: 'baro.empty.file', run: () => window.location.assign('/data?shell=new') },
    ] },
  };
}
