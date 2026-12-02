// 7단계 차례 3 걸음 1 (S7_차례3_걸음0_타임라인 §3 · 검토 S7-32 §3): 설비 타임라인 in a 2판 window — rc8's ② timeline drawn
// in the window (the 5 · 6단계 way: the old part given its place — a MemoryRouter holds its address, the window is its
// frame: components/Shell draws nothing of its own inside a window host). It opens on the data set whole, by name (the
// user's way — §3a-2: '설비가 이름순 · 등급의 띠'); rc8's own tool row works inside (its address is the MemoryRouter's).
// Step 2: the options to the window's tool row · the fence (U-152) · the clicks as the window's own picks · the menu.
import { useWindowHandlers } from '../core/app/handlers';
import { QUALITY_DEFAULT, TL_GROUPS } from '../lib/qualityMetrics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { useResult } from '../core/results';
import { PH_B } from './eqgridOptions';
import { changesQuestion } from './eqview/control';
import { type EquipRecords, markIndex, marksQuestion, type RollMarks, recordsQuestion } from './eqview/timelineMarks';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { currentDataset, setApiDataset } from '../api';
import { TimelineScopeContext, TimelineScreen } from '../views/timeline/TimelineView';
import type { TimelineScope } from '../views/timeline/rows';
import { periodOf } from './period';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import './oldParts.css';

/** The timeline's first address: the data set in use, by name (rc8's first sort is 'C 이하 비율' — the user asked for names). */
/** The screen's address (its settings) kept in the window's view as it changes (rc5 #1 · R2). */
function KeepScreen({ root, keep }: { root: string; keep: (v: { root: string; search: string }) => void }) {
  const { search } = useLocation();
  const k = useRef(keep); k.current = keep;
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } k.current({ root, search }); }, [root, search]);
  return null;
}
export const timelineEntry = (root: string) => `/timeline?${new URLSearchParams({ dataset: root, sort: 'name' })}`;

/** 걸음 3 (검토 S7-37 §2): what is laid on rc8's timeline — a phenomenon's marks (끔 at first — a phenomenon picked turns
 *  them on) · the equipment records (on — when there are any). In the window menu, and the mark's pick in rc8's tool row too
 *  (one row — S7-35 §3). The colours and stripes stay rc8's. */
export const EQTIMELINE_OPTIONS: OptionDef[] = [
  { key: 'mark', term: 'baro.opt.eqtimeline.mark', scope: 'window', type: 'pick', initial: 'nomark', calc: false, onTarget: 'keep', place: { menu: true },
    values: [{ id: 'nomark', term: 'baro.opt.eqtimeline.mark.off' }, ...PH_B.map((id) => ({ id, term: `baro.eqmap.ph.${id}` }))] },
  { key: 'records', term: 'baro.opt.eqtimeline.records', scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { menu: true } },
  // (걸음 5 · S7-37 §2: the change point of each equipment's C-or-worse share — the 관리도's own answer, a dashed line)
  { key: 'changes', term: 'baro.opt.eqtimeline.changes', scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { menu: true } },
  // (검토 S7-57e §2-1 · NOTE_1201c: rc8's 색 — which index colours the roll bars; its values and words as rc8's select)
  { key: 'metric', term: 'baro.opt.eqtimeline.metric', scope: 'window', type: 'pick', toolsOne: true, initial: QUALITY_DEFAULT, calc: false, onTarget: 'keep', place: { tools: 10, menu: true, detail: true },
    values: TL_GROUPS.filter((g) => !g.disabled).flatMap((g) => g.items.map(([id]) => ({ id, term: `baro.tlmetric.${id}` }))) },
];

export function EqtimelineBody({ resolved, fence, tip, menu, opt, setOpt, win, report, view }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const root = resolved.units[0]?.ref.root ?? '';
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true }), []);
  // (걸음 2 · U-152: the target's equipment — none when it is the data set whole — and the fence's models · period)
  const whole = resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : resolved.units.map((u) => u.ref.id).join(',');
  const p = periodOf(fence);
  // (걸음 2 · S7-33 §2: the rolls picked are the window's own — as the matrix's region: a click picks one (Ctrl adds or takes
  //  off), the app's pick is not moved (the window keeps its equipment — a roll pick read up to its equipment would narrow it to
  //  one); a right click is the roll's quick menu (the frame's lines for a roll — 거르기 · 롤 분석 ▸ · 넘기기 ▸); a double
  //  click the detail pane. rc8's 선택한 롤 panel is not drawn in a window)
  const [mine, setMine] = useState<string[]>([]);
  // (rc5 #1 · remount_check R2: a hidden tab's body is taken down — rc8's screen settings (촘촘 · 묶기 · the folded groups) kept
  //  in the window's view, read back when the tab is pressed again)
  const kept = view.get('eqtimeline.screen') as { root?: string; search?: string; folded?: string[] } | undefined;
  const keptR = useRef(kept); keptR.current = kept;
  // (S7-57e §2-1: rc8's [처음 상태로] — the colour · order · search · zoom · scroll; on the tool row, a window command)
  const resetR = useRef<(() => void) | null>(null);
  const handlers = useRef<Record<string, () => boolean | void>>({});
  handlers.current = { 'eqtimeline.full': () => { resetR.current?.(); setOpt('metric', QUALITY_DEFAULT); } };
  useWindowHandlers(win, handlers);
  const pickedKey = mine.join('\n');
  const menuR = useRef(menu); menuR.current = menu;
  const onPickR = useRef((id: string, mods: { ctrl: boolean; shift: boolean }) => setMine((s) => (mods.ctrl ? (s.includes(id) ? s.filter((x) => x !== id) : s.concat(id)) : s.length === 1 && s[0] === id ? [] : [id])));
  // (걸음 3: the marks' answers — asked for the target's equipment (none: the data set whole) · the fence)
  const eqList = useMemo(() => (eqKey ? eqKey.split(',') : []), [eqKey]);
  const ph = typeof opt.mark === 'string' && opt.mark !== 'nomark' ? opt.mark : null;
  const mq = useMemo(() => (root && ph ? marksQuestion(root, resolved.key, fence, eqList, ph) : null), [root, ph, resolved.key, fence, eqList]);
  const rq = useMemo(() => (root && opt.records !== false ? recordsQuestion(root, resolved.key, eqList) : null), [root, opt.records, resolved.key, eqList]);
  const cq = useMemo(() => (root && opt.changes !== false ? changesQuestion(root, resolved.key, 'le_c', eqList) : null), [root, opt.changes, resolved.key, eqList]);
  const mr = useResult(`${win}:marks`, mq, 'sum'), rr = useResult(`${win}:records`, rq, 'sum'), cr = useResult(`${win}:changes`, cq, 'sum');
  const changes = opt.changes !== false ? ((cr.cell?.data ?? null) as { changes: Record<string, { t0: string; before: number; after: number }> } | null)?.changes ?? null : null;
  const marks = ph ? ((mr.cell?.data ?? null) as RollMarks | null) : null;
  const recs = opt.records !== false ? ((rr.cell?.data ?? null) as EquipRecords | null) : null;
  const ix = useMemo(() => markIndex(marks), [marks]);
  const setOptR = useRef(setOpt); setOptR.current = setOpt;
  // (S7-36 §3: the head says what is seen of the data set — '설비 n / N' when fewer; said again when the target changes)
  const [count, setCount] = useState({ shown: 0, all: 0 });
  useEffect(() => { report?.({ line: count.all && count.shown < count.all ? t('baro.eqtimeline.line.shown', { a: count.shown, b: count.all }) : null }); }, [count.shown, count.all, resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const scope = useMemo<TimelineScope>(() => ({ eqs: eqKey ? new Set(eqKey.split(',')) : null, models: fence.only?.model?.length ? new Set(fence.only.model) : null,
    from: p?.from ?? null, to: p?.to ?? null,
    picked: new Set(pickedKey ? pickedKey.split('\n') : []),
    onPick: (id, mods) => onPickR.current(id, mods),
    onMenu: (id, x, y) => menuR.current({ root, kind: 'roll', id }, x, y),
    ...(ph ? { markOf: ix.state, rowMark: ix.row } : {}),
    ...(recs ? { records: recs.records } : {}),
    ...(changes ? { changes } : {}),
    onCount: (shown, all) => setCount((c) => (c.shown === shown && c.all === all ? c : { shown, all })),
    metric: typeof opt.metric === 'string' ? opt.metric : undefined, reset: resetR,
    folded: { first: kept?.folded ?? [], set: (f: string[]) => view.set('eqtimeline.screen', { ...(keptR.current ?? {}), folded: f }) },
    markPick: { value: ph ?? 'nomark', values: [{ id: 'nomark', label: t('baro.opt.eqtimeline.mark.off') }, ...PH_B.map((id) => ({ id, label: t(`baro.eqmap.ph.${id}`) }))], set: (v: string) => setOptR.current('mark', v) } }),
  [eqKey, fence.only?.model?.join(','), p?.from, p?.to, pickedKey, root, ph, ix, recs, changes, opt.metric]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings(); // (rc8's parts read the server's analysis settings first — as the other old-part windows)
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  // (rc8's screen asks the server with the viewer's data set (api — set by the old app's gate before its children render); in the
  //  2판 frame the window's root is that data set — set the same way, before the screen renders)
  if (root && currentDataset() !== root) setApiDataset(root);
  return (
    <div className="baro-eqtimeline-body baro-old" data-testid="eqtimeline-body" data-ds={root} data-scope={whole ? 'all' : resolved.units.length} data-picked={mine.length} data-count={`${count.shown}/${count.all}`} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {root && (
        <MemoryRouter key={root} initialEntries={[kept?.root === root && kept.search ? `/timeline${kept.search}` : timelineEntry(root)]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <KeepScreen root={root} keep={(v) => view.set('eqtimeline.screen', v)} />
          <PaintProvider value={paint}><WinHostContext.Provider value={host}><TimelineScopeContext.Provider value={scope}><TimelineScreen /></TimelineScopeContext.Provider></WinHostContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
    </div>
  );
}
