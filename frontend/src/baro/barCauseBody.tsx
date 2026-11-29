// 6단계 요인 폭포 — first light: rc8's CausePanel (the margin's factor waterfall · the decisive camera · what-if · Datum) in a
// 2판 window — one bar of the group at a time. The values it reads and sets go through the window's host (barStore.MOVED):
// the layer → the group's selection (its NUMBER; rc8 speaks the bar's place — converted here) · the focused column · camera and
// the what-if margin → the group's, live (review S6-5 §3 — the 3D · the layer profiles see them, as on rc8's Bar screen) · it
// asks the server of the window's data set (rc8 asked the old frame's).
import { CellSay } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';

/** (a 2판 window — rc8's part draws as hosted) */
const HOSTED: WinOptHost = { get: () => undefined, set: () => {} };
import { CausePanel } from '../views/bar/CausePanel';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useBarDetail, useBarHost, useBarMenu } from './barShared';
import './oldParts.css';


export function BarCauseBody({ resolved, win, view, menu }: BodyProps) {
  const barMenu = useBarMenu(menu, resolved.units[0]?.ref); // (걸음 2-5: the frame's menu of this bar — a right press that was not a drag)
  const settings = useOldSettings();
  const { uid, dataset, detail, r } = useBarDetail(resolved, win);
  const { layer, host } = useBarHost(view, uid, detail, win, dataset); // (the focus · the what-if: the group's — review S6-5 §3)
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-cause-body baro-old" data-testid="barcause-body" {...barMenu} data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {detail && (
        <WinOptContext.Provider value={HOSTED}><BarHostContext.Provider value={host}>
          <CausePanel key={uid ?? ''} detail={detail} />
        </BarHostContext.Provider></WinOptContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
