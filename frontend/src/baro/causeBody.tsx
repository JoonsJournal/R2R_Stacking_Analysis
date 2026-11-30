// 7단계 차례 4 걸음 1 (S7_차례4_걸음0_원인분석): 원인 분석 — rc8's ⑤ (views/CauseView: 찾은 것 · 판정 · 후보 · 근거 풀이 · the
// evidence tabs) in a window, one equipment × model at a time (paged), its rolls the target's roll marks (none: rc8's own
// '롤이 없습니다' with its 'recent 10'). Nothing computed here: rc8's /cause answer. In a window the view never writes the
// app's pick (the explorer's), its own roll picker and its ③ buttons are not drawn; the window's head says the target.
import { useMemo, useRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { currentDataset, setApiDataset } from '../api';
import CauseView from '../views/CauseView';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { unfinishedOf } from './ribbon';
import './oldParts.css';

/** The window's target → rc8's address (equipment · the rolls marked, in the target's order). */
export function causeEntry(ref: { kind: string; id: string } | null, marks: { kind: string; id: string }[]): { eq: string; rolls: string[]; url: string } | null {
  if (!ref || ref.kind !== 'product') return null;
  const [eq] = ref.id.split('|');
  const rolls = marks.filter((m) => m.kind === 'roll' && m.id.startsWith(`${ref.id}|`)).map((m) => m.id.split('|').slice(2).join('|'));
  const q = new URLSearchParams({ eq, ...(rolls.length ? { rolls: rolls.join(',') } : {}) });
  return { eq, rolls, url: `/cause?${q}` };
}

export function CauseBody({ resolved, tip, opt, setOpt, pick, open, say }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const u = resolved.units[0];
  const root = u?.ref.root ?? '';
  const e = causeEntry(u?.ref ?? null, u?.marks ?? []);
  const tipR = useRef(tip); tipR.current = tip;
  const optR = useRef(opt); optR.current = opt;
  const setR = useRef(setOpt); setR.current = setOpt;
  const goR = useRef({ pick, open, say, ref: u?.ref ?? null }); goR.current = { pick, open, say, ref: u?.ref ?? null };
  // (1b: the family · tab · candidate chosen kept as the window's values — hidden options, reset on another target)
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true,
    keep: { get: (k) => optR.current[k], set: (k, v) => { if (optR.current[k] !== v) setR.current(k, v); } },
    toRolls: (rolls, words) => { const g = goR.current; if (!g.ref || !rolls.length) return; // (차례 7 걸음 3: the evidence rolls → the pick → the FP run chart)
      rolls.forEach((r, i) => g.pick({ root: g.ref!.root, kind: 'roll', id: `${g.ref!.id}|${r}` }, i ? { ctrl: true } : {}));
      g.open?.('fprun'); g.say?.(words); },
    unfinished: unfinishedOf({ dev: !!import.meta.env.DEV, work: import.meta.env.VITE_R2R_WORK === '1' }, typeof location !== 'undefined' ? location.search : '') }), []);
  const settings = useOldSettings();
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  if (!e) return null; // (the frame says what to pick)
  if (root && currentDataset() !== root) setApiDataset(root);
  return (
    <div className="baro-cause-body baro-old" data-testid="cause-body" data-ds={root} data-eq={e.eq} data-rolls={e.rolls.join(',')} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      <MemoryRouter key={`${root}|${e.url}`} initialEntries={[e.url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PaintProvider value={paint}><WinHostContext.Provider value={host}><CauseView /></WinHostContext.Provider></PaintProvider>
      </MemoryRouter>
    </div>
  );
}
