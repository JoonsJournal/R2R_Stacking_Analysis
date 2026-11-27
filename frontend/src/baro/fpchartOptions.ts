// ④'s FP 차트 window's options (차례 5 — the second exemplar, steps 0 ~ 3 · V070_13c I-1): of its 26 rows (the FP 창; rows
// 27 ~ 30 are the FP 전체 tab — another kind) 14 stay options, by whose they are, as UI_05's rule for the first exemplar:
// what it draws = the window (value kind · camera · 🔗 the 3D range) · how it draws = the kind (tool · moving average ·
// Datum line · limits · auto fit · the horizontal scale · other cameras · layer components · segment fits) · where it
// looks = the sync group (parity — the same option as the FP 연속 차트's) · FP charts everywhere = the app (the dots'
// form · joining all layers — the same options as the FP 연속 차트's: one app value). First values are rc8's
// (`views/bar/FpWindow.tsx`); the tool and auto fit from the server's interaction settings (as the first exemplar). The rest
// are not options: the window's place · size · [정렬] · the dock's side · tab · height · fold · the open list (the frame's
// board) · 📌 (the window's binding — one fixed member) · its own range · the span chip (the group's view · the target
// set) · [전체 범위] · [값 맞춤] · PNG · xlsx (commands).
import type { OptionDef } from '../core/windows/kind';
import { interaction } from '../lib/interaction';
import { FPRUN_OPTIONS } from './fprunOptions';

const T = (key: string) => `baro.opt.fpchart.${key}`;
const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.fpchart.${key}.${id}` }));
const fromFprun = (key: string): OptionDef => {
  const o = FPRUN_OPTIONS.find((x) => x.key === key);
  if (!o) throw new Error(`fprun option ${key}`);
  return o;
};

/** what it draws — the window · 3 */
const WINDOW: OptionDef[] = [
  { key: 'value', term: T('value'), scope: 'window', type: 'pick', values: v('value', ['raw', 'actual', 'rel']), initial: 'rel', calc: true, onTarget: 'keep', place: { tools: 10 }, toolsOne: true },
  { key: 'cam', term: T('cam'), scope: 'window', type: 'pick', values: v('cam', ['FP1', 'FP2', 'FP3', 'FP4', 'FP5', 'FP6']), initial: 'FP1', calc: false, onTarget: 'keep', place: { ribbon: true, tools: 5 }, toolsOne: true },
  { key: 'link3d', term: T('link3d'), scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { ribbon: true, detail: true } },
];

/** how it draws — the kind · 9 */
const KIND: OptionDef[] = [
  { key: 'tool', term: T('tool'), scope: 'kind', type: 'pick', values: v('tool', ['select', 'pan', 'zoom']).map((x, i) => ({ ...x, icon: ['span', 'pan', 'zin'][i] })), initial: 'select', firstFrom: () => interaction().default_tool, calc: false, onTarget: 'keep', place: { tools: 30 } },
  { key: 'maOn', term: T('maOn'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'datumOn', term: T('datumOn'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'lim', term: T('lim'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'autoFit', term: T('autoFit'), scope: 'kind', type: 'flag', initial: true, firstFrom: () => interaction().auto_value_fit, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'xScale', term: T('xScale'), scope: 'kind', type: 'pick', values: v('xScale', ['auto', 'xy', 'all']), initial: 'auto', calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'overlays', term: T('overlays'), scope: 'kind', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'comps', term: T('comps'), scope: 'kind', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'segs', term: T('segs'), scope: 'kind', type: 'flag', initial: false, calc: true, onTarget: 'keep', place: { detail: true } },
];

/** where it looks — the sync group · 1 (the same option as the FP 연속 차트's) · FP charts everywhere — the app · 2 */
const SHARED: OptionDef[] = [fromFprun('parity'), fromFprun('fpMark'), fromFprun('fpJoinAll')];

export const FPCHART_OPTIONS: OptionDef[] = [...WINDOW, ...KIND, ...SHARED];
/** The rows by whose they are (the table's count — the test reads it). */
export const FPCHART_ROWS = { window: 3, kind: 9, group: 1, app: 2 };
