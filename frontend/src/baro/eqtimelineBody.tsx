// 7단계 차례 3 걸음 1 (S7_차례3_걸음0_타임라인 §3 · 검토 S7-32 §3): 설비 타임라인 in a 2판 window — rc8's ② timeline drawn
// in the window (the 5 · 6단계 way: the old part given its place — a MemoryRouter holds its address, the window is its
// frame: components/Shell draws nothing of its own inside a window host). It opens on the data set whole, by name (the
// user's way — §3a-2: '설비가 이름순 · 등급의 띠'); rc8's own tool row works inside (its address is the MemoryRouter's).
// Step 2: the options to the window's tool row · the fence (U-152) · the clicks as the window's own picks · the menu.
import { useMemo, useRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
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
export const timelineEntry = (root: string) => `/timeline?${new URLSearchParams({ dataset: root, sort: 'name' })}`;

/** 걸음 2 (S7-34 §2): the roll's colour — 품질(rc8's meaning: one roll = one colour, its C-or-worse share on the grade colours —
 *  0 % = A's green) · 등급의 몫(its grades side by side). The first value waits for the user's answer (both pictures shown). */
export const EQTIMELINE_OPTIONS: OptionDef[] = [
  { key: 'band', term: 'baro.opt.eqtimeline.band', scope: 'window', type: 'pick', toolsOne: true, initial: 'quality', calc: false, onTarget: 'keep', place: { tools: 5, menu: true },
    values: [{ id: 'quality', term: 'baro.opt.eqtimeline.band.quality' }, { id: 'dist', term: 'baro.opt.eqtimeline.band.dist' }] },
];

export function EqtimelineBody({ resolved, fence, tip, opt }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const root = resolved.units[0]?.ref.root ?? '';
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true }), []);
  // (걸음 2 · U-152: the target's equipment — none when it is the data set whole — and the fence's models · period)
  const whole = resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : resolved.units.map((u) => u.ref.id).join(',');
  const p = periodOf(fence);
  const scope = useMemo<TimelineScope>(() => ({ eqs: eqKey ? new Set(eqKey.split(',')) : null, models: fence.only?.model?.length ? new Set(fence.only.model) : null,
    from: p?.from ?? null, to: p?.to ?? null, band: opt.band === 'dist' ? 'dist' : 'quality' }), [eqKey, fence.only?.model?.join(','), p?.from, p?.to, opt.band]); // eslint-disable-line react-hooks/exhaustive-deps
  const settings = useOldSettings(); // (rc8's parts read the server's analysis settings first — as the other old-part windows)
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  // (rc8's screen asks the server with the viewer's data set (api — set by the old app's gate before its children render); in the
  //  2판 frame the window's root is that data set — set the same way, before the screen renders)
  if (root && currentDataset() !== root) setApiDataset(root);
  return (
    <div className="baro-eqtimeline-body baro-old" data-testid="eqtimeline-body" data-ds={root} data-scope={whole ? 'all' : resolved.units.length} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {root && (
        <MemoryRouter key={root} initialEntries={[timelineEntry(root)]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <PaintProvider value={paint}><WinHostContext.Provider value={host}><TimelineScopeContext.Provider value={scope}><TimelineScreen /></TimelineScopeContext.Provider></WinHostContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
    </div>
  );
}
