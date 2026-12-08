// The FP run chart's options (docs/v070/ui/UI_05 1장 — stage 4 steps 0 ~ 3): the 27 that stay options, by whose they
// are — the window 9 (what it draws) · the kind 11 (how it draws — #24 is three options) · the sync group 4 (where it
// looks — #22 · 23 are two: the out-bars rule keeps, the bars kept or dropped reset on another target) · the app 3 (FP
// charts everywhere — U-10's one row height of the line charts is the app's, review S4-11 §4). First values are rc8's
// (`views/roll/RollFpRun.tsx`); those rc8 took from the server's settings (tool · auto fit · equal scale) keep rc8's
// built-in value here — [확인필요] reading them from the server's interaction settings comes with step 7. The 7 that are no
// longer options (UI_05 1.5) are the frame's: view state · commands · the frame · another window · the target set.
import type { OptionDef } from '../core/windows/kind';
import { interaction } from '../lib/interaction';

const v = (key: string, ids: string[]) => ids.map((id) => ({ id, term: `baro.opt.fprun.${key}.${id}` }));
const T = (key: string) => `baro.opt.fprun.${key}`;

/** UI_05 1.1 — the window (what it draws) · 9 */
const WINDOW: OptionDef[] = [
  { key: 'value', term: T('value'), scope: 'window', type: 'pick', values: v('value', ['raw', 'actual', 'rel']), initial: 'actual', calc: true, onTarget: 'keep', place: { tools: 10 }, toolsOne: true }, // (UI_05 3장 #1)
  { key: 'ng', term: T('ng'), scope: 'window', type: 'flag', initial: true, calc: true, onTarget: 'keep', place: { ribbon: true, menu: true, detail: true } }, // (S5-21a ④: not the ribbon's tab only)
  { key: 'xmode', term: T('xmode'), scope: 'window', type: 'pick', values: v('xmode', ['join', 'time']), initial: 'join', calc: false, onTarget: 'keep', place: { ribbon: true, tools: 25, menu: true }, toolsOne: true }, // (one button showing the axis now — the tool row keeps its room · review S5-21a: rc8's 실제 시각 — the tool row and the quick menu too, not the ribbon's tab only)
  { key: 'stitch', term: T('stitch'), scope: 'window', type: 'range', initial: null, calc: true, onTarget: 'keep', place: { ribbon: true, menu: true, detail: true }, // (S4-50: the detail pane's field — the old StitchInput's rules)
    parse: parseStitch, text: (x) => String(x), presets: [{ term: T('stitch.datum'), value: '1-20' }] },
  { key: 'rows', term: T('rows'), scope: 'window', type: 'pick', values: v('rows', ['cams', 'modes']), initial: 'cams', calc: true, onTarget: 'keep', place: { ribbon: true, detail: true } },
  // (검토 S7-57b §1-1 · FEEDBACK_1201_롤 L5: rc8 의 '전체 · 반복 · 흐름' — 숨어 있었음(리본 · 상세 창만) → 도구 줄 한 단추 + 목록)
  { key: 'part', term: T('part'), scope: 'window', type: 'pick', toolsOne: true, values: v('part', ['all', 'repeat', 'flow']), initial: 'all', calc: true, onTarget: 'keep', place: { ribbon: true, detail: true, tools: 12, menu: true } },
  { key: 'shown', term: T('shown'), scope: 'window', type: 'list', initial: null, calc: false, onTarget: 'keep', place: { menu: true, detail: true }, // (S4-50: a check box per camera row — the four corners' X · Y)
    choices: ['FP1', 'FP2', 'FP3', 'FP4'].flatMap((c) => (['x', 'y'] as const).map((a) => ({ id: `${c}${a}`, term: T(`shown.${c}${a}`) }))) },
  { key: 'comps', term: T('comps'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'two', term: T('two'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true } },
  // (U-183 B · 검토 S7-94a: one camera shown → the other three's median (dashed) · its flipped line on one axis — shown only; off at first)
  { key: 'others', term: T('others'), scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { ribbon: true, menu: true, detail: true } },
  { key: 'flip', term: T('flip'), scope: 'window', type: 'pick', values: v('flip', ['off', 'r90', 'r180', 'r270', 'x', 'y']), initial: 'off', calc: false, onTarget: 'keep', place: { ribbon: true, menu: true, detail: true } },
];

/** UI_05 1.2 — the kind (how it draws) · 11 rows, 13 options */
const KIND: OptionDef[] = [
  { key: 'tool', term: T('tool'), scope: 'kind', type: 'pick', values: v('tool', ['select', 'pan', 'zoom']).map((x, i) => ({ ...x, icon: ['span', 'pan', 'zin'][i] })), initial: 'select', firstFrom: () => interaction().default_tool, calc: false, onTarget: 'keep', place: { tools: 30 } },
  { key: 'autoFit', term: T('autoFit'), scope: 'kind', type: 'flag', initial: true, firstFrom: () => interaction().auto_value_fit, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'common', term: T('common'), scope: 'kind', type: 'flag', initial: false, firstFrom: () => interaction().equal_scale, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  // U-141 ② (review S6-12a): the value axis' grid — a 2판 window: on · 자동 (the old frame: off — its picture as it was)
  { key: 'grid', term: T('grid'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'gridStep', term: T('gridStep'), scope: 'kind', type: 'number', min: 0, max: 10000, step: 0.5, initial: 0, calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'maOn', term: T('maOn'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'ma', term: T('ma'), scope: 'kind', type: 'number', min: 5, max: 101, step: 2, initial: 31, calc: true, onTarget: 'keep', place: { detail: true } },
  { key: 'datumOn', term: T('datumOn'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'lim', term: T('lim'), scope: 'kind', type: 'flag', initial: false, calc: true, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'band', term: T('band'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'camsegs', term: T('camsegs'), scope: 'kind', type: 'flag', initial: false, calc: true, onTarget: 'keep', place: { detail: true } },
  { key: 'summary', term: T('summary'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'rt.band', term: T('rt.band'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'rt.reset', term: T('rt.reset'), scope: 'kind', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'rt.out', term: T('rt.out'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true } },
  // U-130 (5단계 차례 7 걸음 2 · S5-26 Q4): the layer axis' pause marks — the kind's, first on
  { key: 'pauses', term: T('pauses'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'phSpan', term: T('phSpan'), scope: 'kind', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { detail: true, menu: true } }, // (7-나 걸음 4 · R4: the phenomena's places — the orange band; off: none)
  // U-136 (S5_U136_걸음0 §2): the dummy layers in front of each bar's — the site's own · estimated (U-135); drawn only
  { key: 'dummyRec', term: T('dummyRec'), scope: 'kind', type: 'flag', initial: false, calc: true, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'dummyEst', term: T('dummyEst'), scope: 'kind', type: 'flag', initial: false, calc: true, onTarget: 'keep', place: { detail: true, menu: true } },
];

/** UI_05 1.3 — the sync group (where it looks) · 4 rows, 5 options */
const GROUP: OptionDef[] = [
  { key: 'parity', term: T('parity'), scope: 'group', type: 'pick', toolsOne: true, values: v('parity', ['all', 'odd', 'even']).map((x) => ({ ...x, short: `${x.term}.short` })), initial: 'all', calc: true, onTarget: 'keep', place: { tools: 20 } }, // (UI_05 3장 #2 — 글 단추 셋)
  { key: 'paritySplit', term: T('paritySplit'), scope: 'group', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { ribbon: true, detail: true } },
  { key: 'axisMode', term: T('axisMode'), scope: 'group', type: 'pick', values: v('axisMode', ['layers', 'equal']), initial: 'layers', calc: false, onTarget: 'keep', place: { ribbon: true, detail: true } },
  { key: 'rtOut', term: T('rtOut'), scope: 'group', type: 'pick', values: v('rtOut', ['incl', 'excl', 'only']), initial: 'incl', calc: true, onTarget: 'keep', place: { ribbon: true, menu: true } },
  { key: 'rtPick', term: T('rtPick'), scope: 'group', type: 'list', initial: null, calc: true, onTarget: 'reset', place: { menu: true } },
];

/** UI_05 1.4 + U-10 — the app (FP charts everywhere · the line charts' row height) · 3 */
const APP: OptionDef[] = [
  { key: 'fpMark', term: T('fpMark'), scope: 'app', type: 'pick', values: v('fpMark', ['dot', 'line', 'both', 'hide']), initial: 'dot', calc: false, onTarget: 'keep', place: { detail: true, menu: true } },
  { key: 'fpJoinAll', term: T('fpJoinAll'), scope: 'app', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { detail: true } },
  { key: 'lineRowH', term: T('lineRowH'), scope: 'app', type: 'number', min: 60, max: 400, step: 10, initial: 140, calc: false, onTarget: 'keep', place: { detail: true } },
];

/** 이어 보기 as written (the old StitchInput's rules — S4-50): "a-b" layers · "a-b%" · "eN" the last N layers. */
export function parseStitch(s: string): { v: unknown } | { why: string } {
  if (/^e\d+$/.test(s) && Number(s.slice(1)) > 0) return { v: s };
  const m = /^([\d.]+)\s*[-~]\s*([\d.]+)\s*(%?)$/.exec(s);
  if (!m) return { why: T('stitch.why.form') };
  const a = Number(m[1]), b = Number(m[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return { why: T('stitch.why.form') };
  if (a > b) return { why: T('stitch.why.order') };
  if (m[3] && b > 100) return { why: T('stitch.why.pct') };
  return { v: `${a}-${b}${m[3] ? '%' : ''}` };
}

export const FPRUN_OPTIONS: OptionDef[] = [...WINDOW, ...KIND, ...GROUP, ...APP];
/** 5단계 차례 5: the analysis condition (#22 · 23 — the group's) — 롤 경향 · 진단 carry the same two, so the group's one
 *  condition is theirs too (an option of the group is kept by its key in the group's view) */
export const RT_COND: OptionDef[] = GROUP.filter((o) => o.key === 'rtOut' || o.key === 'rtPick');
/** UI_05's rows (one row may be more than one option — #24 is three, #22 · 23 are two). */
export const FPRUN_ROWS = { window: 9, kind: 16, group: 4, app: 3 }; // (kind +1: 7-나 R4's phenomena band · +1: U-136's row — two options · +1: U-130's pause marks · +2: U-141 ②'s grid — on · step)
