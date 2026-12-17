// The frame's command list (review S4-14 — FrameApp split; ARCH_05 6.4 · S4-5): the open command per kind and the
// default one (on by the resolve — off with its words), the menu's lines, the board's and the view's commands, and the
// process's own. Made from what the frame gives (`Deps`) — a list, not drawing. `menuGroups` is pure.
import { keyLabel, offOf, withRuns, type CmdCtx, type Command, type Commands, type Off } from '../commands';
import type { MenuLine } from '../frame';
import type { TargetRef } from '../targets';
import { sameRef } from '../targets/types';
import type { WindowKind } from '../windows/kind';
import { kindTab, ofKind, optionCommands } from '../windows/optionCommands';
import { t } from '../terms';
import { SIDE_MAX, type Arr } from '../ws/place';
import type { Theme } from '../style/theme';
import type { AppDef } from './def';

export type Deps = {
  def: AppDef;
  /** Whether these can be drawn by the kind (the resolve — null = yes; empty is yes: a window opens and says "choose"). */
  offFor(refs: TargetRef[], kind: WindowKind): Off | null;
  /** Open a window of a kind — from the window in use (its carried options — U-27), if any; `fresh`: a new window even when
   *  one of the kind is open (U-172 ②: otherwise that one comes forward). */
  open(kind: string, from?: string | null, fresh?: boolean): void;
  /** F2 ⑤: the members split by the kind's `same` (null: not known yet) · open one bound window per part on a new board. */
  split?(kind: WindowKind, refs: TargetRef[]): TargetRef[][] | null;
  /** true: it said its own line (S7-71 §1 ① — the rows before went to tabs) */
  openSide?(kind: WindowKind, parts: TargetRef[][]): boolean | void;
  pick(ref: TargetRef, mods: { ctrl?: boolean }): void;
  pickAll(refs: TargetRef[]): void;
  isMember(r: TargetRef): boolean;
  unpick(): void;
  pickBelow(ref: TargetRef): void;
  copyName(ref: TargetRef): void;
  isLeaf(ref: TargetRef): boolean;
  lookAt(ref: TargetRef | undefined): void;
  /** rc5 #1: the frame's arrangement (null: tabs) · 보기 › 창 배열. */
  arr: Arr['how'] | null; arrange(how: Arr['how'] | 'none'): void;
  /** S9a §3-2: the next · previous window (Alt + PageDown · PageUp). */
  stepWin?(d: 1 | -1): void;
  /** PageUp · PageDown (UI_02 B-21 — a paged window: the group's current one ± 1). */
  page(d: 1 | -1): void;
  /** The quick menu of the window in use, by the keyboard (Shift + F10 — 7단계 차례 0 걸음 2-5: a window whose body takes no
   *  key of its own): at its body, of what it draws now. */
  winMenu?(): void;
  explorerShown: boolean; toggleExplorer(): void;
  detailOpen: boolean; toggleDetail(): void;
  th: Theme; toTheme(n: Theme): void;
  presenting: boolean; togglePresent(): void;
  folded: boolean; toggleFold(): void;
  startOpen(): void; findFocus(): void;
  /** G9 §2 (`layouts` on): 보기 › 창 배치 ▾ — the menu (save · the saved ones · manage) · the two dialogs (search). */
  layouts?: { menu(): void; save(): void; manage(): void; none: boolean; noWin: boolean };
  /** G9 §3 (`wsFile` on): 파일 › 작업 공간 저장 · 열기 (홈 › 저장 too) — off: the app's off buttons, as before. */
  wsFile?: { save(): void; open(): void };
};

const H = { tab: 'tab.home', windows: 'core.group.windows', arrange: 'core.group.arrange' };
const V = { tab: 'tab.view', group: 'core.group.view' };

/** The ribbon's tabs, in order: the frame's, with the process's between 홈 and 보기 (UI_08 R-1); their groups come
 *  from the command list. */
/** The ribbon's tabs; `kind`: the kind of the window in use — its tab comes too (REQ-리본-3 — step 9). */
export function tabsOf(def: AppDef, kind?: string | null) {
  const k = kind ? def.kinds.get(kind) : undefined;
  return [
    { id: 'tab.file', term: 'core.tab.file' }, { id: 'tab.home', term: 'core.tab.home' },
    ...(def.tabs ?? []),
    { id: 'tab.view', term: 'core.tab.view' }, { id: 'tab.help', term: 'core.tab.help' },
    // the window in use's tab: at the right end, after 도움말, marked (review S4-53 · U-71 — it comes and goes)
    ...(k ? [{ id: kindTab(k.id), term: k.term, unit: k.unit, context: true }] : []),
  ].map((x) => (def.groupOrder?.[x.id] ? { ...x, groups: def.groupOrder[x.id] } : x));
}

/** The first window for a target (NOTE_1125 8.4 — Enter · "…에서 열기" · a place's menu: one rule, review S5-4 ①): the
 *  pressed one's kind, else the set's first one's; a kind not listed (or off) → the list's first window. */
export function firstOfKind(def: AppDef, c: CmdCtx): WindowKind {
  const first = def.kinds.list.find((k) => !k.off) ?? def.kinds.list[0];
  const r = c.hit ?? c.members[0], id = r ? def.firstOf?.[r.kind] : undefined, k = id ? def.kinds.get(id) : undefined;
  return k && !k.off ? k : first;
}

export function frameCommands(d: Deps): Command[] {
  const { def } = d;
  const first = def.kinds.list.find((k) => !k.off) ?? def.kinds.list[0];
  // (NOTE_1125 8.4: the first window of the target's kind — the pressed one, else the set's first)
  const firstFor = (c: CmdCtx) => firstOfKind(def, c);
  // (S-1 · UI_07 E-60: a pressed row that is one of the set — the menu is the set's; another row — that row alone)
  const inSet = (c: CmdCtx) => !!c.hit && c.members.some((m) => sameRef(m, c.hit!));
  const PAGE = { id: 'page', term: 'core.cmd.page' };
    // (걸음 2-5: a paged window's menu — 넘겨 보기 ▸ 앞의 것 · 다음 것; only in a window that pages its units: its kind's `over: 'page'`)
  const paged = (c: CmdCtx) => !!c.inWindow && !!c.kind && def.kinds.get(c.kind)?.takes.over === 'page';
  const subject = (c: CmdCtx) => (c.hit && !inSet(c) ? [c.hit] : c.members);
  /** Open a kind on what was pressed (a menu row — the set becomes it, said when 2+ were replaced), else on the set. */
  const openOn = (kind: string, c: CmdCtx, fresh?: boolean) => {
    if (c.hit && !inSet(c)) d.pickAll([c.hit]); // (G4 S-1: a member pressed — the set stays; before, it became that one)
    d.open(kind, c.win, fresh);
  };
  return [
    // 홈 › 시작 (UI_08 H-2) · 찾기 = the search box (Q7 — Ctrl + K) · the ribbon folded (R-9 — Ctrl + F1)
    { id: 'cmd.start', term: 'core.start.name', one: 'core.start.one', icon: 'home', scope: 'app', run: () => d.startOpen(), place: { ribbon: { tab: H.tab, group: 'core.group.start', big: true }, search: true } },
    { id: 'cmd.find', term: 'core.search.find', one: 'core.search.findOne', icon: 'search', scope: 'app', run: () => d.findFocus(), place: { ribbon: { tab: H.tab, group: 'core.group.find', big: true }, key: 'Ctrl+K' } },
    { id: 'cmd.fold', term: 'core.ribbon.fold', one: 'core.ribbon.foldOne', icon: 'cu', scope: 'app', on: () => d.folded, run: () => d.toggleFold(), place: { key: 'Ctrl+F1', search: true } },
    // (step 15 — ARCH_07 6.2: a kind not done goes to the old frame's screen, marked; in a build for the work it opens, marked)
    // (the open lines are `open.<kind>` — a place's menu gathers them under "다른 분석에서 열기 ▸" by that name: menuGroups)
    ...def.kinds.list.map((k): Command => { const old = !k.done && !!k.toOld && !def.unfinished?.(); return { id: `open.${k.id}`, term: k.term, one: k.one, icon: k.icon, scope: 'kind',
      label: (c) => { const n = def.gate?.(k.id, c)?.side?.length; return t('core.menu.openIn', { name: t(k.term) }) + (n ? t('core.menu.splitN', { n }) : ''); }, hint: k.id === first.id ? 'core.key.enter' : undefined,
      ...(k.done || !k.toOld ? {} : { badge: old ? def.oldBadge : 'core.badge.making' }),
      when: (c) => k.off ?? def.gate?.(k.id, c)?.off ?? (old || def.gate?.(k.id, c)?.side ? null : d.offFor(subject(c), k)), hide: (c) => !!def.gate?.(k.id, c)?.hide,
      // (검토 S7-57c · 57d: the app's gate gives the parts to open side by side — a window each, said; the frame judges nothing)
      run: (c) => { if (old) { k.toOld!(c); return; } const p = def.gate?.(k.id, c)?.side; if (p?.length) { if (!d.openSide?.(k, p)) c.say?.(t('core.say.splitOpen', { n: p.length })); return; } openOn(k.id, c); },
      place: { ribbon: [...(!def.homeKinds || def.homeKinds.includes(k.id) ? [{ tab: H.tab, group: H.windows, big: true }] : []), ...(k.ribbon ?? [])], menu: 'open', search: true } }; }),
    // F2 ⑤ (rc1 field): what a kind refuses as mixed (its `same` — e.g. two groups above) — one window per part, side by
    // side on a new board, each bound to its part (up to the four slots)
    ...def.kinds.list.filter((k) => k.done && k.takes.mixed === 'refuse' && k.takes.same?.length).map((k): Command => ({
      id: `side.${k.id}`, term: 'core.menu.sideBySide', scope: 'kind', icon: k.icon,
      label: (c) => t('core.menu.sideBySide', { name: t(k.term), n: d.split?.(k, subject(c))?.length ?? 0 }),
      when: (c) => { const p = d.split?.(k, subject(c)); return !p ? 'core.off.later' : p.length < 2 ? 'core.off.notMixed' : null; },
      run: (c) => { const p = d.split?.(k, subject(c)); if (p && p.length >= 2) d.openSide?.(k, p.slice(0, SIDE_MAX)); }, // (§4a ⑥: five or more — the first four)
      place: { search: true } })), // (not in the quick menu: open.<kind> splits a mixed pick itself (gate side — S7-57d), and three of these made the menu 13 lines; the refusal's [나란히 열기] and search keep it)
    // Enter in the tree · the explorer's run button (UI_07 E-48 · E-75 · Q10): the first kind on the set — off with
    // the resolve's reason, or "choose first"
    { id: 'open.default', term: first.term, scope: 'app', label: (c) => t('core.menu.openIn', { name: t(firstFor(c).term) }), hint: 'core.key.enter',
      when: (c) => { const k = firstFor(c), on = subject(c); return k.off ?? (on.length ? d.offFor(on, k) : 'core.open.pickFirst'); }, /* (S5-33 §3: what it opens on — a pressed one outside the set is that one) */ run: (c) => (c.place && c.hit ? openOn(firstFor(c).id, c) : d.open(firstFor(c).id)), place: { menu: 'open', at: ['cell', 'row'], placeOnly: true, key: 'Enter' } /* (S5-33 §3: Enter in a window — a grid's cell picked — as in the tree; the tree's own Enter is prevented first · a focused button keeps its Enter) */ },
    // E-65 → rc5 #1: "새 창으로 열기" — the pressed row's default window, a new one even when one of the kind is open
    { id: 'open.newWin', term: 'core.menu.newWin', scope: 'app', label: () => t('core.menu.newWin'),
      when: (c) => firstFor(c).off ?? d.offFor(subject(c), firstFor(c)), run: (c) => openOn(firstFor(c).id, c, true), place: { menu: 'open' } },
    { id: 'detail.show', term: 'core.menu.detail', scope: 'app', hint: 'core.menu.dbl', run: (c) => d.lookAt(c.hit), place: { menu: 'open', at: ['cell', 'row', 'region'] } },
    { id: 'pick.this', term: 'core.menu.pickThis', scope: 'app', run: (c) => { if (c.hit) d.pickAll([c.hit]); }, place: { menu: 'pick', at: ['cell', 'row'] } },
    { id: 'pick.toggle', term: 'core.menu.add', scope: 'app', label: (c) => t(c.hit && d.isMember(c.hit) ? 'core.menu.remove' : 'core.menu.add'),
      run: (c) => { if (c.hit) d.pick(c.hit, { ctrl: true }); }, place: { menu: 'pick', at: ['cell', 'row'] } },
    { id: 'pick.below', term: 'core.menu.below', scope: 'app', when: (c) => (c.hit && d.isLeaf(c.hit) ? 'core.menu.noBelow' : null),
      run: (c) => { if (c.hit) d.pickBelow(c.hit); }, place: { menu: 'pick', at: ['row'], treeOnly: true } },
    { id: 'pick.clear', term: 'core.cmd.unpick', scope: 'app', when: (c) => (c.members.length ? null : 'core.explorer.nothing'), run: () => d.unpick(), place: { menu: 'pick' } },
    { id: 'win.pagePrev', term: 'core.cmd.pagePrev', scope: 'window', run: () => d.page(-1), place: { key: 'PageUp', menu: 'open' }, parent: PAGE, hide: (c) => !paged(c) },
    { id: 'win.pageNext', term: 'core.cmd.pageNext', scope: 'window', run: () => d.page(1), place: { key: 'PageDown', menu: 'open' }, parent: PAGE, hide: (c) => !paged(c) },
    // (a part that has its own menu key — the explorer's rows · a chart — takes the key first: the frame's is for the rest)
    { id: 'win.menu', term: 'core.cmd.winMenu', scope: 'window', when: (c) => (c.win ? null : 'core.detail.noWindow'), run: () => d.winMenu?.(), place: { key: 'Shift+F10' } },
    // (a place's targets — a region's · a column's: they become the set — NOTE_1125 8.5)
    { id: 'pick.these', term: 'core.cmd.pickThese', scope: 'app', when: (c) => (c.hits?.length ? null : 'core.explorer.nothing'), run: (c) => { if (c.hits?.length) d.pickAll(c.hits); }, place: { menu: 'pick', at: ['col', 'region', 'band'], placeOnly: true } },
    { id: 'copy.name', term: 'core.menu.copy', scope: 'app', run: (c) => { if (c.hit) d.copyName(c.hit); }, place: { menu: 'edit', at: ['row'] } },
    ...withRuns(def.commands ?? []),
    // step 9: each window kind's commands — its options (by themselves) and its own (off unless a window of it is in use)
    ...def.kinds.list.flatMap((k) => [...optionCommands(k), ...withRuns(k.commands ?? []).map((x) => ({ ...x, when: (c: CmdCtx) => ofKind(k.id)(c) ?? x.when?.(c) ?? null }))]
      .map((x) => ({ ...x, of: k.id }))),
    { id: 'detail.props', term: 'core.menu.props', scope: 'app', when: (c) => (c.hit && def.detailKinds && !def.detailKinds.includes(c.hit.kind) ? 'core.off.nextBuild' : null),
      run: (c) => d.lookAt(c.hit), place: { menu: 'other' } },
    // rc5 #1 (S9a §3-2): the next · previous window — the browser's own keys (Ctrl + Tab · Ctrl + PageDown …) are left to it
    { id: 'win.next', term: 'core.cmd.winNext', scope: 'app', run: () => d.stepWin?.(1), place: { key: 'Alt+PageDown', search: true } },
    { id: 'win.prev', term: 'core.cmd.winPrev', scope: 'app', run: () => d.stepWin?.(-1), place: { key: 'Alt+PageUp', search: true } },
    // rc5 #1 (S9a §2 · 11 · 13): 창 배열 — the tabs and the floating windows into cells · 모두 탭으로
    ...(['side', 'tile', 'stack', 'none'] as const).map((l): Command => ({ id: `arrange.${l}`, term: `core.cmd.arrange.${l}`, icon: { none: 'l1', side: 'llr', tile: 'l22', stack: 'ltb' }[l], scope: 'app',
      on: () => (l === 'none' ? !d.arr : d.arr === l), run: () => d.arrange(l), place: { ribbon: [{ tab: H.tab, group: H.arrange }, { tab: V.tab, group: H.arrange }], search: true } })), // (S7-71 §2 a: 보기 too — U-168)
    // G9 §2: 창 배치 ▾ (save · load · manage) — off (the switch): not listed, as before
    ...(d.layouts ? [
      { id: 'layout.menu', term: 'core.cmd.layouts', one: 'core.cmd.layoutsOne', icon: 'newwin', scope: 'app', run: () => d.layouts!.menu(), place: { ribbon: { tab: V.tab, group: 'core.group.layout', big: true } } },
      { id: 'layout.save', term: 'core.layout.save', scope: 'app', when: () => (d.layouts!.noWin ? 'core.layout.noWin' : null), run: () => d.layouts!.save(), place: { search: true } },
      { id: 'layout.manage', term: 'core.layout.manage', scope: 'app', when: () => (d.layouts!.none ? 'core.layout.none' : null), run: () => d.layouts!.manage(), place: { search: true } },
    ] as Command[] : []),
    // G9 §3: 작업 공간 파일 — the app's groups place them (its groupOrder names 'core.group.ws' · 'core.group.save')
    ...(d.wsFile ? [
      { id: 'wsfile.save', term: 'core.wsfile.save', one: 'core.wsfile.saveOne', icon: 'save', scope: 'app', run: () => d.wsFile!.save(),
        place: { ribbon: [{ tab: 'tab.file', group: 'core.group.ws', big: true }, { tab: H.tab, group: 'core.group.save', big: true }], search: true } },
      { id: 'wsfile.open', term: 'core.wsfile.open', one: 'core.wsfile.openOne', icon: 'folder', scope: 'app', run: () => d.wsFile!.open(),
        place: { ribbon: [{ tab: 'tab.file', group: 'core.group.ws', big: true }], search: true } },
    ] as Command[] : []),
    { id: 'cmd.explorer', term: 'core.explorer.show', icon: 'sbl', scope: 'app', on: () => d.explorerShown, run: () => d.toggleExplorer(), place: { ribbon: { tab: V.tab, group: V.group }, search: true } },
    { id: 'cmd.detail', term: 'core.cmd.detailToggle', icon: 'sbr', scope: 'app', on: () => d.detailOpen, run: () => d.toggleDetail(),
      place: { ribbon: { tab: V.tab, group: V.group }, key: 'Ctrl+.', search: true } }, // (the candidate key — UI_06 B-28)
    { id: 'cmd.theme', term: d.th === 'dark' ? 'core.theme.dark' : 'core.theme.light', icon: d.th === 'dark' ? 'moon' : 'sun', scope: 'app',
      run: () => d.toTheme(d.th === 'dark' ? 'light' : 'dark'), place: { ribbon: { tab: V.tab, group: V.group }, search: true } },
    // 발표 보기 (UI_08 R-29 · D-25 · UI_07 E-25): the explorer and the detail pane folded on screen only, the ribbon its
    // tab row, the frame's rows larger; Esc brings it back — not kept (B-14: a reload in it left them folded)
    { id: 'cmd.present', term: 'core.cmd.present', one: 'core.cmd.presentOne', icon: 'eye', scope: 'app', on: () => d.presenting, run: () => d.togglePresent(),
      when: () => 'core.off.present', // (rc1 field F8: closing it the other way left the menus gone — off in this build, its reason said)
      place: { ribbon: { tab: V.tab, group: V.group }, search: true } },
  ];
}

/** The quick menu of a pressed row (UI_07 E-60 ~ E-72): the lines in the frame's group order, for the row's kind;
 *  off lines stay with their reason. Running a line goes through `run` (the list is read when it runs). */
export function menuGroups(cmds: Commands, c: CmdCtx, ref: TargetRef | null, run: (id: string, hit?: TargetRef, more?: { place?: string; hits?: TargetRef[] }) => void, place?: string, hits?: TargetRef[],
  kinds: { get(id: string): { optionsAt?: string[]; ribbon?: { tab: string }[] } | undefined } = { get: () => undefined }, firstKind: (c: CmdCtx) => string = () => '',
  tabs: { id: string; term: string }[] = [], extra = 0): MenuLine[][] {
  // (a place's menu — NOTE_1125 8.5: the lines that name the place, and a target's lines when one is under the pointer)
  const at: CmdCtx = { ...c, hit: ref ?? undefined, place, hits };
  // (a place's menu: the lines that name it · the kind's options where the kind shows them — 12 lines at most; a target's
  //  menu as before, without the place-only lines)
  const optsAt = c.kind ? kinds.get(c.kind)?.optionsAt : undefined;
  const shows = (y: Command) => (place ? !!y.place?.at?.includes(place) || (!!y.of && !y.place?.at && (!optsAt || optsAt.includes(place)))
    : !!ref && !y.place?.placeOnly && !(y.place?.treeOnly && c.inWindow) && (!y.targets || y.targets.includes(ref.kind))); // (a window's menu — c.inWindow: the tree's lines left out)
  // (U-142 ①: the default open carries the icon of the kind it opens — that kind's ribbon icon)
  const iconOf = (x: Command) => x.icon ?? (x.id === 'open.default' ? cmds.get(`open.${firstKind(at)}`)?.icon : undefined);
  const line = (x: Command): MenuLine => ({ id: x.id, icon: iconOf(x), text: x.label?.(at) ?? t(x.term), hint: x.place?.key ? keyLabel(x.place.key) : x.hint ? t(x.hint) : undefined,
    off: offOf(x, at), on: x.on?.(at), run: () => run(x.id, ref ?? undefined, { place, hits }) });
  // (걸음 2-2: the open lines of the other kinds — one line per analysis (a kind's own ribbon tab, named as the tab), the
  //  kinds under it; a kind with no tab of the app's: under "다른 분석에서 열기 ▸" as before. An analysis with no line: no line.)
  const byTab = (ls: { x: Command; l: MenuLine }[]): MenuLine[] => {
    const out: MenuLine[] = [];
    for (const { x, l } of ls) {
      const own = kinds.get(x.id.slice(5))?.ribbon?.map((r) => r.tab).find((id) => tabs.some((tb) => tb.id === id)), tab = tabs.find((tb) => tb.id === own); // (its own first tab)
      const id = tab ? `open.in.${tab.id}` : 'open.other', head = out.find((h) => h.id === id);
      if (head) head.sub!.push(l); else out.push({ id, text: tab ? t(tab.term) : t('core.menu.openOther'), run: () => {}, sub: [l] });
    }
    return out;
  };
  const isOpen = (y: Command) => y.scope === 'kind' && y.id.startsWith('open.');
  const groups = (['open', 'pass', 'pick', 'edit', 'other'] as const).map((g) => {
    const out: MenuLine[] = [];
    for (const x of cmds.all.filter((y) => y.place?.menu === g && shows(y) && (!y.of || y.of === c.kind) && (!y.menuWhenOn || !y.when?.(c)) && !y.hide?.(at))) {
      // review S4-52: the values of one thing under its name — one line with its values beside it
      if (x.parent) {
        const head = out.find((l) => l.id === x.parent!.id);
        if (head) head.sub!.push(line(x)); else out.push({ id: x.parent.id, text: t(x.parent.term), run: () => {}, sub: [line(x)] });
      } else out.push(line(x));
    }
    // (a place's menu: one open line (Enter's — the kind's first window) and the others under "다른 분석에서 열기 ▸")
    if (place && g === 'open' && ref) {
      const other = cmds.all.filter((y) => isOpen(y) && y.id !== `open.${firstKind(at)}` && !y.hide?.(at)).map((x) => ({ x, l: line(x) }));
      byTab(other).forEach((l, i) => out.splice(1 + i, 0, l));
    }
    // (a target's menu: its open lines — the kind Enter opens stays a line; the others by analysis when there are more than four)
    if (!place && g === 'open') {
      const rest = out.filter((l) => l.id !== `open.${firstKind(at)}` && cmds.get(l.id) && isOpen(cmds.get(l.id)!));
      if (rest.length > 4) { const next = out.filter((l) => !rest.includes(l)).concat(byTab(rest.map((l) => ({ x: cmds.get(l.id)!, l })))); out.length = 0; for (const l of next) out.push(l); }
    }
    // (걸음 2-3: the lines that carry what is picked elsewhere — one line, they under it; off ones are not listed)
    if (g === 'pass' && out.length) { const sub = out.filter((l) => !l.off); out.length = 0; if (sub.length) out.push({ id: 'pass', text: t('core.menu.pass'), run: () => {}, sub }); }
    // (걸음 2-5 ② — U-129's twelve lines: the window kind's option lines one line, they under it, when there are more than
    //  two — the frame's rule, the same in every window. Its commands stay: an action at the place pressed — 영역을 놓음 ·
    //  기간 풀기 — is the place's work, not a way of showing)
    if (g === 'other') { const ofKind = (id: string) => !!c.kind && cmds.get(id)?.of === c.kind && id.startsWith(`opt.${c.kind}.`); // (an option's command — core/windows/optionCommands) // (a value list's head is no command — its values are)
      const own = out.filter((l) => ofKind(l.id) || (l.sub ?? []).some((x) => ofKind(x.id)));
      if (own.length > 2) { const rest = out.filter((l) => !own.includes(l)); out.length = 0; out.push({ id: 'own', text: t('core.menu.own'), run: () => {}, sub: own }, ...rest); } }
    return out;
  });
  // (review S7-12 §1: a place's menu — what was pressed first: the lines that act on that place (the pick · edit lines that
  //  name it — pick this one · let the area go · fold this · copy the value), right under the head; then open → 넘기기 → … They are
  //  never folded — they are the menu's reason.)
  const placeGroup: MenuLine[] = [];
  const own = (y?: Command) => !!y?.place?.placeOnly && !!y.place.at?.includes(place ?? '') && !y.place.at.includes('empty'); // (a line also on the empty place is the window's)
  if (place) for (const i of [2, 3, 4]) { const mine = groups[i].filter((l) => own(cmds.get(l.id))); if (mine.length) { for (const l of mine) placeGroup.push(l); groups[i] = groups[i].filter((l) => !mine.includes(l)); } }
  // (… then, while it is still over twelve, the pick lines one line ('선택') · then the edit lines ('편집') — what stays at the
  //  top is the target's work: open · the analyses · 넘기기)
  // (검토 S7-104 §2 · U-129: '상세 보기' and '속성' — both open the detail — one line '상세 ▸' wherever both are, at the first one's place)
  const dShow = groups.find((g) => g.some((l) => l.id === 'detail.show')), dProps = groups.find((g) => g.some((l) => l.id === 'detail.props'));
  if (dShow && dProps) { const sub = [dShow.find((l) => l.id === 'detail.show')!, dProps.find((l) => l.id === 'detail.props')!]; dProps.splice(dProps.indexOf(sub[1]), 1); dShow.splice(dShow.indexOf(sub[0]), 1, { id: 'detail', text: t('core.menu.detailGroup'), run: () => {}, sub }); }
  const total = () => groups.reduce((n, g) => n + g.length, 0) + placeGroup.length + extra;
  for (const [i, id, term] of [[2, 'pick', 'core.menu.pick'], [3, 'edit', 'core.menu.edit']] as const)
    if (total() > MENU_MAX && groups[i].length > 1) groups[i] = [{ id, text: t(term), run: () => {}, sub: groups[i] }];
  // (… and last, the window kind's own commands (값 맞춤 · 그림으로 …) one line '이 창에서' — a window with many of its own)
  //  (검토 S7-101: a window-scope command — 옵션을 처음 값으로 — is this window's work too)
  if (total() > MENU_MAX) { const mine = groups[4].filter((l) => l.id !== 'own' && !!c.kind && (cmds.get(l.id)?.of === c.kind || cmds.get(l.id)?.scope === 'window'));
    if (mine.length > 1) groups[4] = [{ id: 'ownCmd', text: t('core.menu.ownCmd'), run: () => {}, sub: mine }, ...groups[4].filter((l) => !mine.includes(l))];
    // (검토 S7-101: one alone (옵션을 처음 값으로) goes with the options it acts on — at the end of the options line, or one line with
    //  the kind's option list (a value list's head is no command))
    else if (mine.length === 1) { const optLine = groups[4].find((l) => l.id === 'own') ?? groups[4].find((l) => (l.sub ?? []).some((x) => cmds.get(x.id)?.of === c.kind));
      if (optLine && optLine.id === 'own') { optLine.sub = [...(optLine.sub ?? []), mine[0]]; groups[4] = groups[4].filter((l) => l !== mine[0]); }
      else if (optLine) groups[4] = [{ id: 'own', text: t('core.menu.own'), run: () => {}, sub: [optLine, mine[0]] }, ...groups[4].filter((l) => l !== optLine && l !== mine[0])]; } }
  return placeGroup.length ? [placeGroup, ...groups] : groups;
}
/** The most lines a quick menu shows at its top (U-129). */
export const MENU_MAX = 12;
