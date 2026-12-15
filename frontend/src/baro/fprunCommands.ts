// The FP 연속 차트 window's own commands (stage 4 차례 4 걸음 9 — ARCH_05 6.4 · 6.9 ⑥ · UI_05 3장): its buttons and its
// quick menu's rows as commands. Its options are commands by themselves (core — the ribbon's tab of the kind · the
// quick menu). These: what needs the drawing (전체 보기 · 값 맞춤 — the window's body does it) and what is done on the
// bar pressed (Bar 보기에서 열기 — the old frame, by the bridge · 분석에서 빼기 / 다시 넣기 — the group's analysis
// condition). Off unless a window of the kind is in use (core adds it).
import type { CmdCtx, CommandDef } from '../core/commands/types';
import { kindTab } from '../core/windows/optionCommands';
import { toLegacy } from './legacy/bridge';
import { t } from '../core/terms';
import { baroTree } from './treeRef';

const TAB = kindTab('fprun');
const pick = (c: CmdCtx) => (c.opt?.('rtPick') as { only?: string[] | null; drop?: string[] } | null) ?? null;
const dropped = (c: CmdCtx) => !!(c.hit && (pick(c)?.drop ?? []).includes(c.hit.id));

// (S4-60 (ㄴ): a command that needs the drawing and has no `run` asks the chart's handler of its own id — the name once)
export const FPRUN_COMMANDS: CommandDef[] = [
  { id: 'fprun.full', term: 'baro.cmd.fprun.full', one: 'baro.cmd.fprun.fullOne', icon: 'fit', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.look' }, tools: 60, search: true } },
  // (U-176 ⑤: rc8's '범위 입력' — the value axis of a row typed in · the row under the pointer, else the first)
  { id: 'fprun.range', term: 'baro.cmd.fprun.range', one: 'baro.cmd.fprun.rangeOne', scope: 'window', needs: 'view', place: { menu: 'other', search: true } },
  { id: 'fprun.valueFit', term: 'baro.cmd.fprun.valueFit', one: 'baro.cmd.fprun.valueFitOne', icon: 'fity', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.look' }, menu: 'other', tools: 70, search: true } },
  { id: 'fprun.options', term: 'baro.cmd.fprun.options', one: 'baro.cmd.fprun.optionsOne', icon: 'sbr', scope: 'window', needs: 'model',
    place: { tools: 80, toolsFixed: true, search: true }, run: (c) => { c.detail?.('option'); } }, // (UI_05 3장 #8 · Q7 · 걸음 2-6: kept in the row — never inside ⋯)
  // 검토 S8-8 R-3 (field 12/15): '고른 구간으로 확대' — the window's ribbon tab (by 전체 보기) · the quick menu (first group) · the
  // search (the tool row stays at ten — R2: the frame's '고른 구간으로 확대' (보기 · Z) and the [⤢ 확대] at the span's end do it too)
  { id: 'fprun.spanZoom', term: 'baro.cmd.fprun.spanZoom', one: 'baro.cmd.fprun.spanZoomOne', icon: 'fit', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.look' }, menu: 'open', search: true }, when: (c) => (c.can?.('fprun.spanZoom') ? null : 'baro.off.spanZoom') },
  // S4-50: the analysis on the chosen span's bars only (rc8's [이 bar 들만] of the span) — off until a span is chosen
  { id: 'fprun.onlySel', term: 'baro.cmd.fprun.onlySel', scope: 'window', needs: 'view', place: { menu: 'edit', search: true },
    when: (c) => (c.can?.('fprun.onlySel') ? null : 'baro.cmd.fprun.noSel') },
  // rc5 #6 · S9f 7 (rc8 RollFpRun's span chip): 이 구간 이어 보기 · 구간 값 맞춤 · 재생 · 이 구간 원인 · 구간 xlsx — on while a span is chosen
  // (the window's menu · search; the tool row is at ten — R2). 재생: rc8's animation is not in 2판 yet (fprun.anim's reason).
  ...([['spanStitch', 'baro.cmd.fprun.noSelOne'], ['spanFit', 'baro.cmd.fprun.noSel'], ['spanPlay', 'baro.fprun.animLater'], ['spanCause', 'baro.cmd.fprun.noSel'], ['spanXlsx', 'baro.cmd.fprun.noSel']] as const)
    .map(([k, off]): CommandDef => ({ id: `fprun.${k}`, term: `baro.cmd.fprun.${k}`, scope: 'window', needs: 'view', place: { menu: 'edit', search: true },
      when: (c) => (c.can?.(`fprun.${k}`) ? null : off) })),
  // U-109: the picture as seen (the same command as the ribbon's [그림으로] — two places)
  { id: 'fprun.png', term: 'baro.cmd.fprun.png', one: 'baro.cmd.fprun.pngOne', icon: 'img', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.export' }, menu: 'other', search: true },
    when: (c) => (c.can?.('export.img') ? null : 'baro.off.imgByWindow'), run: (c) => { c.view?.('export.img'); } },
  // 12-나: the chart's values as xlsx (the server job — the frame's job list; the same file as rc8's [xlsx])
  { id: 'fprun.xlsx', term: 'baro.cmd.fprun.xlsx', one: 'baro.cmd.fprun.xlsxOne', icon: 'xls', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.export' }, menu: 'other', search: true },
    when: (c) => (c.can?.('export.xlsx') ? null : 'baro.off.byWindow'), run: (c) => { c.view?.('export.xlsx'); } },
  // the open commands the chart's tool row had (UI_05 3장 — 애니메이션 · 겹쳐 보기 → 여는 명령): kept off with the reason (U-46)
  { id: 'fprun.anim', term: 'baro.cmd.fprun.anim', icon: 'a-anim', scope: 'window', later: 'baro.fprun.animLater',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.open' }, search: true }, run: () => {} },
  // (rc5 #4 ③: the overlay is a window now — opened on the same rolls)
  { id: 'fprun.overlay', term: 'baro.cmd.fprun.overlay', icon: 'a-layers', scope: 'window',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.open' }, search: true }, run: (c) => { c.open?.('rolloverlay'); } },
  { id: 'fprun.openBar', term: 'baro.cmd.fprun.openBar', one: 'baro.cmd.fprun.openBarOne', scope: 'window', targets: ['bar'], badge: 'baro.badge.old',
    place: { menu: 'open' },
    when: (c) => (c.hit ? null : 'baro.cmd.fprun.noBar'),
    run: (c) => { const tree = baroTree(); if (tree && c.hit) toLegacy({ tree, screen: 'bar', root: c.hit.root, members: [c.hit], say: c.say ?? (() => {}), words: (x) => t('baro.say.narrowed', x) }); } },
  { id: 'fprun.dropBar', term: 'baro.cmd.fprun.dropBar', scope: 'window', targets: ['bar'], place: { menu: 'edit' }, needs: 'model',
    label: (c) => t(dropped(c) ? 'baro.cmd.fprun.keepBar' : 'baro.cmd.fprun.dropBar'),
    run: (c) => {
      if (!c.hit) return;
      const p = pick(c), drop = p?.drop ?? [];
      const next = dropped(c) ? drop.filter((u) => u !== c.hit!.id) : [...drop, c.hit.id];
      c.setOpt?.('rtPick', next.length || p?.only ? { only: p?.only ?? null, drop: next } : null);
    } },
];

/** Where the FP 연속 차트 does otherwise than the frame's map (UI_02 — review S4-54): none since S4-23 (나) — a 2판 window
 *  does UI_02's keys (Shift + ← → · ↑ ↓ · Home both axes; Ctrl + A was the frame's already). A row goes here only with its
 *  reason. */
export const FPRUN_MAP: { keys: string; does: string }[] = [];
