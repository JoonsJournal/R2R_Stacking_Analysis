// 검토 S7-59a §2 · NOTE_1201e §5 (U-171): 성분 비교's options — what it draws (반복 | 흐름) · one line = a group (equipment ×
// model — its rolls' middle) or a roll · the x axis (repeat: layer number | length % · flow: cumulative layers | roll
// position % | bar number | start time) · the signals (the cameras' 4 × X · Y | the eight modes) on the tool row; the band ·
// the Datum stretch · one scale · the windows (repeat's moving average · flow's moving median) · names hidden in the file in
// the menu and the detail pane.
import { STACK_OPTION } from './stackOption';
import type { OptionDef } from '../core/windows/kind';
import type { CommandDef } from '../core/commands/types';
import { kindTab } from '../core/windows/optionCommands';
import type { Analysis } from './server';
import { FPRUN_OPTIONS } from './fprunOptions';

/** U-185 (검토 S7-95a): the FP continuous chart's controls — its option exactly (the same key · words · first value). */
const fromFprun = (key: string): OptionDef => { const o = FPRUN_OPTIONS.find((x) => x.key === key); if (!o) throw new Error(`fprun option ${key}`); return o; };

const T = (key: string) => `baro.opt.partcmp.${key}`;
const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.partcmp.${key}.${id}` }));

export const PARTCMP_OPTIONS: OptionDef[] = [
  { key: 'part', term: T('part'), scope: 'window', type: 'pick', toolsOne: true, values: v('part', ['repeat', 'flow']), initial: 'repeat', calc: false, onTarget: 'keep', place: { tools: 5, menu: true, detail: true } },
  { key: 'line', term: T('line'), scope: 'window', type: 'pick', toolsOne: true, values: v('line', ['group', 'roll']), initial: 'group', calc: false, onTarget: 'keep', place: { tools: 10, menu: true, detail: true } },
  { key: 'xr', term: T('xr'), scope: 'window', type: 'pick', toolsOne: true, values: v('xr', ['layer', 'pct']), initial: 'layer', calc: false, onTarget: 'keep', place: { tools: 20, menu: true, detail: true } },
  { key: 'xf', term: T('xf'), scope: 'window', type: 'pick', toolsOne: true, values: v('xf', ['cum', 'pos', 'bar', 'time']), initial: 'cum', calc: false, onTarget: 'keep', place: { tools: 21, menu: true, detail: true } },
  { key: 'sig', term: T('sig'), scope: 'window', type: 'pick', toolsOne: true, values: v('sig', ['cam', 'mode']), initial: 'cam', calc: true, onTarget: 'keep', place: { tools: 30, menu: true, detail: true } },
  { key: 'band', term: T('band'), scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { menu: true, detail: true } },
  { key: 'datum', term: T('datum'), scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { menu: true, detail: true } },
  { key: 'parity', term: T('parity'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { menu: true, detail: true } },
  fromFprun('tool'), fromFprun('autoFit'), fromFprun('common'), fromFprun('grid'), fromFprun('gridStep'), // (U-185 · [같은 눈금] = sameY before)
  { key: 'ma', term: T('ma'), scope: 'window', type: 'pick', values: v('ma', ['1', '11', '31', '61']), initial: '31', calc: true, onTarget: 'keep', place: { menu: true, detail: true } },
  { key: 'fline', term: T('fline'), scope: 'window', type: 'pick', values: v('fline', ['1', '5', '9']), initial: '5', calc: true, onTarget: 'keep', place: { menu: true, detail: true } },
  { key: 'anon', term: T('anon'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { menu: true, detail: true } },
  { ...STACK_OPTION, place: { menu: true, detail: true } }, // (능선 걸음 4 · 자리 6 — [반복] 의 판마다 · the tool row is full here: ten — R2)
];

const enc = (o: Record<string, string>) => new URLSearchParams(Object.entries(o).filter(([, x]) => x !== '')).toString();
/** The question's address — the groups exactly (equipment × model) · the rolls picked · the signals · the two windows. */
export const partsQuery = (c: Record<string, unknown> | undefined): string => enc({
  eps: Array.isArray(c?.eps) ? (c!.eps as string[]).join(',') : '', rolls: Array.isArray(c?.rolls) ? (c!.rolls as string[]).join(',') : '',
  kind: String(c?.kind ?? 'cam'), ma: String(c?.ma ?? '31'), line: String(c?.line ?? '5'),
});
export const EQVIEW_PARTS: Analysis = { url: (q) => `/eqview/parts?${partsQuery(q.cond)}` };

/** U-185: what needs the drawing — 전체 보기 · 값 맞춤 (the FP continuous chart's words · the window's handlers). */
const TAB = kindTab('partcmp');
export const PARTCMP_COMMANDS: CommandDef[] = [
  { id: 'partcmp.full', term: 'baro.cmd.fprun.full', one: 'baro.cmd.fprun.fullOne', icon: 'fit', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.look' }, tools: 60, search: true } },
  { id: 'partcmp.valueFit', term: 'baro.cmd.fprun.valueFit', one: 'baro.cmd.fprun.valueFitOne', icon: 'fity', scope: 'window', needs: 'view',
    place: { ribbon: { tab: TAB, group: 'baro.cmd.fprun.g.look' }, menu: 'other', tools: 70, search: true } },
];
