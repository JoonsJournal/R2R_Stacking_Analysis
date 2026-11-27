// 6단계 요인 폭포 — first light: rc8's CausePanel (the margin's factor waterfall · the decisive camera · what-if · Datum) in a
// 2판 window — one bar of the group at a time. The values it reads and sets go through the window's host (barStore.MOVED):
// the layer → the group's selection (its NUMBER; rc8 speaks the bar's place — converted here) · the focused column · camera and
// the what-if margin → this window's own (they become its options at step 7 — S6_걸음0 §2) · it asks the server of the
// window's data set (rc8 asked the old frame's).
import { useCallback, useState } from 'react';
import { CellSay } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import type { useUI } from '../store';
import { CausePanel } from '../views/bar/CausePanel';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useBarDetail, useBarHost } from './barShared';
import './oldParts.css';

type UIState = ReturnType<typeof useUI.getState>;
type Own = Pick<UIState, 'focusCol' | 'focusCam' | 'whatIf'>;

export function BarCauseBody({ resolved, win, view }: BodyProps) {
  const settings = useOldSettings();
  const { uid, dataset, detail, r } = useBarDetail(resolved, win);
  const [own, setOwn] = useState<Own>({ focusCol: null, focusCam: null, whatIf: null });
  const keep = useCallback((patch: Partial<Own>) => setOwn((o) => ({ ...o, ...patch })), []);
  const { layer, host } = useBarHost(view, uid, detail, win, dataset, { values: own, keep });
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-cause-body baro-old" data-testid="barcause-body" data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined}
      data-focus-col={own.focusCol ?? undefined} data-focus-cam={own.focusCam ?? undefined} data-whatif={own.whatIf ? '1' : undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {detail && (
        <BarHostContext.Provider value={host}>
          <CausePanel key={uid ?? ''} detail={detail} />
        </BarHostContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
