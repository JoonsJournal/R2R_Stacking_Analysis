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
import type { Theme } from '../style/theme';
import type { Layout } from '../ws/board';
import type { AppDef } from './def';

export type Deps = {
  def: AppDef;
  /** Whether these can be drawn by the kind (the resolve — null = yes; empty is yes: a window opens and says "choose"). */
  offFor(refs: TargetRef[], kind: WindowKind): Off | null;
  /** Open a window of a kind — from the window in use (its carried options — U-27), if any. */
  open(kind: string, from?: string | null): void;
  pick(ref: TargetRef, mods: { ctrl?: boolean }): void;
  pickAll(refs: TargetRef[]): void;
  isMember(r: TargetRef): boolean;
  unpick(): void;
  pickBelow(ref: TargetRef): void;
  copyName(ref: TargetRef): void;
  isLeaf(ref: TargetRef): boolean;
  lookAt(ref: TargetRef | undefined): void;
  layout: Layout; toLayout(l: Layout): void; addBoard(): void;
  /** PageUp · PageDown (UI_02 B-21 — a paged window: the group's current one ± 1). */
  page(d: 1 | -1): void;
  explorerShown: boolean; toggleExplorer(): void;
  detailOpen: boolean; toggleDetail(): void;
  th: Theme; toTheme(n: Theme): void;
  presenting: boolean; togglePresent(): void;
  folded: boolean; toggleFold(): void;
  /** A new board, made the one in use (UI_07 E-65 — review S4-11: the nearest to the 1판's document tab). */
  addBoardNow(): void;
  startOpen(): void; findFocus(): void;
};

const H = { tab: 'tab.home', windows: 'core.group.windows', board: 'core.group.board' };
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

export function frameCommands(d: Deps): Command[] {
  const { def } = d;
  const first = def.kinds.list.find((k) => !k.off) ?? def.kinds.list[0];
  // (S-1 · UI_07 E-60: a pressed row that is one of the set — the menu is the set's; another row — that row alone)
  const inSet = (c: CmdCtx) => !!c.hit && c.members.some((m) => sameRef(m, c.hit!));
  const subject = (c: CmdCtx) => (c.hit && !inSet(c) ? [c.hit] : c.members);
  /** Open a kind on what was pressed (a menu row — the set becomes it, said when 2+ were replaced), else on the set. */
  const openOn = (kind: string, c: CmdCtx) => {
    if (c.hit && !inSet(c)) d.pickAll([c.hit]); // (G4 S-1: a member pressed — the set stays; before, it became that one)
    d.open(kind, c.win);
  };
  return [
    // 홈 › 시작 (UI_08 H-2) · 찾기 = the search box (Q7 — Ctrl + K) · the ribbon folded (R-9 — Ctrl + F1)
    { id: 'cmd.start', term: 'core.start.name', one: 'core.start.one', icon: 'home', scope: 'app', run: () => d.startOpen(), place: { ribbon: { tab: H.tab, group: 'core.group.start', big: true }, search: true } },
    { id: 'cmd.find', term: 'core.search.find', one: 'core.search.findOne', icon: 'search', scope: 'app', run: () => d.findFocus(), place: { ribbon: { tab: H.tab, group: 'core.group.find', big: true }, key: 'Ctrl+K' } },
    { id: 'cmd.fold', term: 'core.ribbon.fold', one: 'core.ribbon.foldOne', icon: 'cu', scope: 'app', on: () => d.folded, run: () => d.toggleFold(), place: { key: 'Ctrl+F1', search: true } },
    // (step 15 — ARCH_07 6.2: a kind not done goes to the old frame's screen, marked; in a build for the work it opens, marked)
    ...def.kinds.list.map((k): Command => { const old = !k.done && !!k.toOld && !def.unfinished?.(); return { id: `open.${k.id}`, term: k.term, one: k.one, icon: k.icon, scope: 'kind',
      label: () => t('core.menu.openIn', { name: t(k.term) }), hint: k.id === first.id ? 'core.key.enter' : undefined,
      ...(k.done || !k.toOld ? {} : { badge: old ? def.oldBadge : 'core.badge.making' }),
      when: (c) => k.off ?? (old ? null : d.offFor(subject(c), k)), run: (c) => (old ? k.toOld!(c) : openOn(k.id, c)),
      place: { ribbon: [{ tab: H.tab, group: H.windows, big: true }, ...(k.ribbon ?? [])], menu: 'open', search: true } }; }),
    // Enter in the tree · the explorer's run button (UI_07 E-48 · E-75 · Q10): the first kind on the set — off with
    // the resolve's reason, or "choose first"
    { id: 'open.default', term: first.term, scope: 'app', label: () => t('core.menu.openIn', { name: t(first.term) }),
      when: (c) => first.off ?? (c.members.length ? d.offFor(c.members, first) : 'core.open.pickFirst'), run: () => d.open(first.id) },
    // E-65 (review S4-11 §1): "새 작업판에서 열기" — a new board, the pressed row's default window there
    { id: 'open.newBoard', term: 'core.menu.newBoard', scope: 'app', label: () => t('core.menu.newBoard'),
      when: (c) => first.off ?? d.offFor(subject(c), first), run: (c) => { d.addBoardNow(); openOn(first.id, c); }, place: { menu: 'open' } },
    { id: 'detail.show', term: 'core.menu.detail', scope: 'app', hint: 'core.menu.dbl', run: (c) => d.lookAt(c.hit), place: { menu: 'open' } },
    { id: 'pick.this', term: 'core.menu.pickThis', scope: 'app', run: (c) => { if (c.hit) d.pickAll([c.hit]); }, place: { menu: 'pick' } },
    { id: 'pick.toggle', term: 'core.menu.add', scope: 'app', label: (c) => t(c.hit && d.isMember(c.hit) ? 'core.menu.remove' : 'core.menu.add'),
      run: (c) => { if (c.hit) d.pick(c.hit, { ctrl: true }); }, place: { menu: 'pick' } },
    { id: 'pick.below', term: 'core.menu.below', scope: 'app', when: (c) => (c.hit && d.isLeaf(c.hit) ? 'core.menu.noBelow' : null),
      run: (c) => { if (c.hit) d.pickBelow(c.hit); }, place: { menu: 'pick' } },
    { id: 'pick.clear', term: 'core.cmd.unpick', scope: 'app', when: (c) => (c.members.length ? null : 'core.explorer.nothing'), run: () => d.unpick(), place: { menu: 'pick' } },
    { id: 'win.pageNext', term: 'core.cmd.pageNext', scope: 'window', run: () => d.page(1), place: { key: 'PageDown' } },
    { id: 'win.pagePrev', term: 'core.cmd.pagePrev', scope: 'window', run: () => d.page(-1), place: { key: 'PageUp' } },
    { id: 'copy.name', term: 'core.menu.copy', scope: 'app', run: (c) => { if (c.hit) d.copyName(c.hit); }, place: { menu: 'edit' } },
    ...withRuns(def.commands ?? []),
    // step 9: each window kind's commands — its options (by themselves) and its own (off unless a window of it is in use)
    ...def.kinds.list.flatMap((k) => [...optionCommands(k), ...withRuns(k.commands ?? []).map((x) => ({ ...x, when: (c: CmdCtx) => ofKind(k.id)(c) ?? x.when?.(c) ?? null }))]
      .map((x) => ({ ...x, of: k.id }))),
    { id: 'detail.props', term: 'core.menu.props', scope: 'app', when: (c) => (c.hit && def.detailKinds && !def.detailKinds.includes(c.hit.kind) ? 'core.off.nextBuild' : null),
      run: (c) => d.lookAt(c.hit), place: { menu: 'other' } },
    ...(['one', 'two', 'four'] as const).map((l): Command => ({ id: `layout.${l}`, term: `core.cmd.layout.${l}`, icon: { one: 'l1', two: 'llr', four: 'l22' }[l], scope: 'app',
      on: () => d.layout === l, run: () => d.toLayout(l), place: { ribbon: { tab: H.tab, group: H.board }, search: true } })),
    { id: 'board.add', term: 'core.board.add', icon: 'plus', scope: 'app', run: () => d.addBoard(), place: { ribbon: { tab: H.tab, group: H.board }, search: true } },
    { id: 'cmd.explorer', term: 'core.explorer.show', icon: 'sbl', scope: 'app', on: () => d.explorerShown, run: () => d.toggleExplorer(), place: { ribbon: { tab: V.tab, group: V.group }, search: true } },
    { id: 'cmd.detail', term: 'core.cmd.detailToggle', icon: 'sbr', scope: 'app', on: () => d.detailOpen, run: () => d.toggleDetail(),
      place: { ribbon: { tab: V.tab, group: V.group }, key: 'Ctrl+.', search: true } }, // (the candidate key — UI_06 B-28)
    { id: 'cmd.theme', term: d.th === 'dark' ? 'core.theme.dark' : 'core.theme.light', icon: d.th === 'dark' ? 'moon' : 'sun', scope: 'app',
      run: () => d.toTheme(d.th === 'dark' ? 'light' : 'dark'), place: { ribbon: { tab: V.tab, group: V.group }, search: true } },
    // 발표 보기 (UI_08 R-29 · D-25 · UI_07 E-25): the explorer and the detail pane folded on screen only, the ribbon its
    // tab row, the frame's rows larger; Esc brings it back — not kept (B-14: a reload in it left them folded)
    { id: 'cmd.present', term: 'core.cmd.present', one: 'core.cmd.presentOne', icon: 'eye', scope: 'app', on: () => d.presenting, run: () => d.togglePresent(),
      place: { ribbon: { tab: V.tab, group: V.group }, search: true } },
  ];
}

/** The quick menu of a pressed row (UI_07 E-60 ~ E-72): the lines in the frame's group order, for the row's kind;
 *  off lines stay with their reason. Running a line goes through `run` (the list is read when it runs). */
export function menuGroups(cmds: Commands, c: CmdCtx, ref: TargetRef, run: (id: string, hit: TargetRef) => void): MenuLine[][] {
  const at = { ...c, hit: ref };
  const line = (x: Command): MenuLine => ({ id: x.id, text: x.label?.(at) ?? t(x.term), hint: x.place?.key ? keyLabel(x.place.key) : x.hint ? t(x.hint) : undefined,
    off: offOf(x, at), on: x.on?.(at), run: () => run(x.id, ref) });
  return (['open', 'pick', 'edit', 'other'] as const).map((g) => {
    const out: MenuLine[] = [];
    for (const x of cmds.all.filter((y) => y.place?.menu === g && (!y.targets || y.targets.includes(ref.kind)) && (!y.of || y.of === c.kind))) {
      // review S4-52: the values of one thing under its name — one line with its values beside it
      if (x.parent) {
        const head = out.find((l) => l.id === x.parent!.id);
        if (head) head.sub!.push(line(x)); else out.push({ id: x.parent.id, text: t(x.parent.term), run: () => {}, sub: [line(x)] });
      } else out.push(line(x));
    }
    return out;
  });
}
