// 7단계 차례 3 걸음 4 (S7_차례3_걸음4_걸음0_설비요약 · 검토 S7-38 §3): 설비 요약 — rc8's ② 설비 진단 (views/timeline/
// CompareView's Diagnosis) in a window, one equipment at a time (paged — PageDown · PageUp over the picked ones). Nothing
// computed here: the same answers as rc8's panel (/compare/equip · /cam-lead · /whatif-equip), its parts in its order. In a
// window the panel's own head (설비 진단 — EQ · ✕ · ③ 에서 이 설비 보기) is the window's (head · close · 넘기기 ▸).
import { useMemo, useRef } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { currentDataset, setApiDataset } from '../api';
import { Diagnosis } from '../views/timeline/CompareView';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import './oldParts.css';

/** [B | C] — rc8 ②'s buttons (C at first); the frame's tool row (this window has no rc8 tool row — one row). */
export const EQSUMMARY_OPTIONS: OptionDef[] = [
  { key: 'cut', term: 'baro.opt.eqsummary.cut', scope: 'window', type: 'pick', toolsOne: true, initial: 'C', calc: true, onTarget: 'keep', place: { tools: 5, menu: true },
    values: [{ id: 'B', term: 'baro.opt.eqsummary.cut.B' }, { id: 'C', term: 'baro.opt.eqsummary.cut.C' }] },
];

export function EqsummaryBody({ resolved, tip, opt }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const ref = resolved.units[0]?.ref ?? null;
  const root = ref?.root ?? '';
  const eq = ref?.kind === 'eq' ? ref.id : null;
  const cut = opt.cut === 'B' ? 'B' : 'C';
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true }), []);
  const settings = useOldSettings();
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  if (!eq) return <div className="small muted" data-testid="eqsummary-none" style={{ padding: 12 }}>{t('baro.eqsummary.none')}</div>;
  if (root && currentDataset() !== root) setApiDataset(root); // (rc8's parts ask with the viewer's data set — the window's root)
  return (
    <div className="baro-eqsummary-body baro-old" data-testid="eqsummary-body" data-ds={root} data-eq={eq} data-cut={cut} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      <MemoryRouter key={root} initialEntries={['/equipment?view=compare']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PaintProvider value={paint}><WinHostContext.Provider value={host}>
          <Diagnosis key={`${eq}|${cut}`} eq={eq} cut={cut} onClose={() => {}} />
        </WinHostContext.Provider></PaintProvider>
      </MemoryRouter>
    </div>
  );
}
