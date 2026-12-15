import { useRef } from 'react';
// 6단계 요인 폭포 — first light: rc8's CausePanel (the margin's factor waterfall · the decisive camera · what-if · Datum) in a
// 2판 window — one bar of the group at a time. The values it reads and sets go through the window's host (barStore.MOVED):
// the layer → the group's selection (its NUMBER; rc8 speaks the bar's place — converted here) · the focused column · camera and
// the what-if margin → the group's, live (review S6-5 §3 — the 3D · the layer profiles see them, as on rc8's Bar screen) · it
// asks the server of the window's data set (rc8 asked the old frame's).
import { shownLayer } from '../lib/layerName';
import { CellSay } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';

/** (a 2판 window — rc8's part draws as hosted) */
const HOSTED: WinOptHost = { get: () => undefined, set: () => {} };
import { CausePanel } from '../views/bar/CausePanel';
import { p2Carry } from './optCarry';
import { plateOn } from '../lib/cardPlate';
import { t } from '../core/terms';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useBarDetail, useBarHost, useBarMenu } from './barShared';
import './oldParts.css';


export function BarCauseBody({ resolved, win, view, menu, open }: BodyProps) {
  const causeFocus = useRef<(key: string) => void>(() => {}); // (set once the host is there — below)
  const barMenu = useBarMenu(menu, resolved.units[0]?.ref, { win, view, uid: resolved.units[0]?.ref.kind === 'bar' ? resolved.units[0].ref.id : null, name: (n) => `${shownLayer(n, detail?.dummy ?? 0)}층`,
    placeOf: (el) => { const f = el.closest('[data-testid=cause-factor], [data-testid=cause-group]'); const key = f?.getAttribute('data-col') ?? f?.getAttribute('data-key'); return f && key ? { place: 'factor', key, head: f.getAttribute('data-name') ?? key } : null; },
    focus: (key) => causeFocus.current(key) }); // (② the layer pressed — as a person reads it) // (걸음 2-5: the frame's menu of this bar — a right press that was not a drag)
  const settings = useOldSettings();
  const { uid, dataset, detail, r } = useBarDetail(resolved, win);
  const { layer, host } = useBarHost(view, uid, detail, win, dataset); // (the focus · the what-if: the group's — review S6-5 §3)
  causeFocus.current = (key) => { host.set?.({ focusCol: key } as never); }; // (② 이 요인을 강조 — the group's focus, as a click on the bar does)
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-cause-body baro-old" data-testid="barcause-body" {...barMenu} data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {detail && (
        <WinOptContext.Provider value={HOSTED}><BarHostContext.Provider value={host}>
          <CausePanel key={uid ?? ''} detail={detail} onePage={plateOn('barcause')} onWhole={open ? (fs) => { p2Carry(fs, t('baro.kind.barcause')); open('whatif'); } : undefined} /* (S8-9a Q-3: the two 만약 joined) */ />
        </BarHostContext.Provider></WinOptContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
