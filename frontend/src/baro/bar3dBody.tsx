// 6단계 걸음 3 (PRECHECK_6 §1 · §3 — the 3D view's first light): rc8's Bar3D in a 2판 window — one bar of the group at a time
// (the frame pages them: ‹ i / k ›), the bar asked as the FP chart asks it (the frame's question 'bar' — waiting · failing are
// the frame's words), its colours as rc8 drew them (the old settings for now — they become the window's options at step 7),
// and the values that moved to the window's host (barStore.MOVED — `selectedLayer` = the group's selection of this bar's
// layer). The old frame is as it was (no host there: the old store).
import { useMemo } from 'react';
import { CellSay } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import { colorValues } from '../lib/colors';
import { useUI } from '../store';
import Bar3D from '../views/bar/Bar3D';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useBarDetail, useBarHost, useGroupHover } from './barShared';
import './oldParts.css';

export function Bar3DBody({ resolved, win, view }: BodyProps) {
  const settings = useOldSettings();
  const { uid, dataset, detail, r: rBar } = useBarDetail(resolved, win);
  // (the old settings for the first light — the window's options at step 7: the colour, its moving average, the range)
  const ui = useUI.getState();
  const colorSpec = useMemo(() => (detail ? colorValues(detail.layers, ui.layerColor, ui.ma, ui.rangeMode, null) : null), [detail]); // eslint-disable-line react-hooks/exhaustive-deps
  const { layer, k, host } = useBarHost(view, uid, detail, win, dataset);
  const hov = useGroupHover(view, uid); // (the group's pointer — for the checks)
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-bar3d-body baro-old" data-testid="bar3d-body" data-hover={hov ?? undefined} data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      data-layers={detail?.layers.layer_idx.length ?? undefined} style={{ position: 'absolute', inset: 0 }}>
      {detail && colorSpec && (
        <BarHostContext.Provider value={host}>
          <Bar3D detail={detail} colorSpec={colorSpec} exaggeration={ui.exaggeration} zScale={ui.zScale} interactive />
        </BarHostContext.Provider>
      )}
      <CellSay cell={rBar.cell} start={rBar.start} leave={rBar.leave} />
    </div>
  );
}
