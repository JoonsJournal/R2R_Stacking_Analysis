// 6단계 층 상세 — first light (PRECHECK_6 §1): rc8's LayerDetail in a 2판 window — one bar of the group at a time, the layer
// the group chose (its number → this bar's place — barShared.useBarHost): the four corners' moves at that layer, its cameras,
// its grade · margin. The coordinates · a camera off are the old settings for now (the window's options at step 7).
import { CellSay } from '../core/frame';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import { LayerDetail } from '../views/bar/Panels';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useBarDetail, useBarHost } from './barShared';
import './oldParts.css';

export function BarLayerBody({ resolved, win, view }: BodyProps) {
  const settings = useOldSettings();
  const { uid, dataset, detail, r } = useBarDetail(resolved, win);
  const { layer, k, host } = useBarHost(view, uid, detail, win, dataset);
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-layer-body baro-old" data-testid="barlayer-body" data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {detail && k < 0 && <div className="t-label" data-testid="barlayer-pick">{t('baro.bl.pick')}</div>}
      {detail && (
        <BarHostContext.Provider value={host}>
          <LayerDetail detail={detail} />
        </BarHostContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
