// 6단계 층 성분 — first light: rc8's LayerProfiles (y = layer · t_x · t_y · spacing · rotation · margin — narrow columns) in a 2판
// window — one bar of the group at a time · the chosen layer through the window's host (the group's NUMBER ↔ this bar's place —
// barShared.useBarHost, read and set). Its other values (the pointer's layer · a segment · the coordinates · the moving
// average · the section) are the old settings for now — moved one at a time (barStore).
import { CellSay } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import LayerProfiles from '../views/bar/LayerProfiles';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useBarDetail, useBarHost, useGroupHover } from './barShared';
import './oldParts.css';

export function BarProfBody({ resolved, win, view }: BodyProps) {
  const settings = useOldSettings();
  const { uid, dataset, detail, r } = useBarDetail(resolved, win);
  const { layer, k, host } = useBarHost(view, uid, detail, win, dataset);
  const hov = useGroupHover(view, uid); // (the group's pointer — for the checks)
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-prof-body baro-old" data-testid="barprof-body" data-hover={hov ?? undefined} data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {detail && (
        <BarHostContext.Provider value={host}>
          <LayerProfiles key={uid ?? ''} detail={detail} yMap={null} />
        </BarHostContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
