// 검토 S7-59a §2 · NOTE_1201e §5 (U-171): 성분 비교's options — what it draws (반복 | 흐름) · one line = a group (equipment ×
// model — its rolls' middle) or a roll · the x axis (repeat: layer number | length % · flow: cumulative layers | roll
// position % | bar number | start time) · the signals (the cameras' 4 × X · Y | the eight modes) on the tool row; the band ·
// the Datum stretch · one scale · the windows (repeat's moving average · flow's moving median) · names hidden in the file in
// the menu and the detail pane.
import type { OptionDef } from '../core/windows/kind';
import type { Analysis } from './server';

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
  { key: 'sameY', term: T('sameY'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { menu: true, detail: true } },
  { key: 'ma', term: T('ma'), scope: 'window', type: 'pick', values: v('ma', ['1', '11', '31', '61']), initial: '31', calc: true, onTarget: 'keep', place: { menu: true, detail: true } },
  { key: 'fline', term: T('fline'), scope: 'window', type: 'pick', values: v('fline', ['1', '5', '9']), initial: '5', calc: true, onTarget: 'keep', place: { menu: true, detail: true } },
  { key: 'anon', term: T('anon'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { menu: true, detail: true } },
];

const enc = (o: Record<string, string>) => new URLSearchParams(Object.entries(o).filter(([, x]) => x !== '')).toString();
/** The question's address — the groups exactly (equipment × model) · the rolls picked · the signals · the two windows. */
export const partsQuery = (c: Record<string, unknown> | undefined): string => enc({
  eps: Array.isArray(c?.eps) ? (c!.eps as string[]).join(',') : '', rolls: Array.isArray(c?.rolls) ? (c!.rolls as string[]).join(',') : '',
  kind: String(c?.kind ?? 'cam'), ma: String(c?.ma ?? '31'), line: String(c?.line ?? '5'),
});
export const EQVIEW_PARTS: Analysis = { url: (q) => `/eqview/parts?${partsQuery(q.cond)}` };
