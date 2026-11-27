// 6단계 FP 모두 — first light: rc8's FpAll (every camera side by side — X · MD and Y · CD, odd solid · even dashed) in a 2판
// window — one bar of the group at a time · the chosen layer through the window's host (the group's NUMBER) · asked of the
// window's data set · a column's title opens the group's FP chart window (rc8 opened its floating one) · its options (the value
// kind · the tool · overlay / split · centred) the window's own for now (not kept — its options at step 7).
import { useMemo, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { CellSay } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import { FpAll } from '../views/bar/FpAll';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useBarDetail, useBarHost } from './barShared';
import './oldParts.css';

export function BarFpAllBody({ resolved, win, view, open }: BodyProps) {
  const settings = useOldSettings(); // (rc8's words — its tool row's labels — come with the old settings, as the 3D's)
  const { uid, dataset, detail, r } = useBarDetail(resolved, win);
  const { layer, k, host } = useBarHost(view, uid, detail, win, dataset);
  const [own, setOwn] = useState<Record<string, unknown>>({});
  const opts = useMemo<WinOptHost>(() => ({ get: (key) => own[key], set: (key, v) => setOwn((o) => ({ ...o, [key]: v })) }), [own]);
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-fpall-body baro-old" data-testid="barfpall-body" data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {detail && (
        <WinOptContext.Provider value={opts}>
          <BarHostContext.Provider value={host}>
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{/* (rc8's LoadState navigates — the old app's router flags, as the cards) */}
              <FpAll key={uid ?? ''} detail={detail} onCam={() => open?.('fpchart')} />
            </MemoryRouter>
          </BarHostContext.Provider>
        </WinOptContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
