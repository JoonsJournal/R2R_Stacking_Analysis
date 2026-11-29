import { shownLayer } from '../lib/layerName';
import { useMemo, useRef } from 'react';
// 6단계 층 상세 — first light (PRECHECK_6 §1): rc8's LayerDetail in a 2판 window — one bar of the group at a time, the layer
// the group chose (its number → this bar's place — barShared.useBarHost): the four corners' moves at that layer, its cameras,
// its grade · margin. The coordinates · a camera off are the old settings for now (the window's options at step 7).
import { CellSay } from '../core/frame';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import { LayerDetail } from '../views/bar/Panels';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useBarDetail, useBarHost, type WinOpts, useBarMenu } from './barShared';
import './oldParts.css';

export function BarLayerBody({ resolved, win, view, opt, setOpt, menu }: BodyProps) {
  const barMenu = useBarMenu(menu, resolved.units[0]?.ref, { win, view, uid: resolved.units[0]?.ref.kind === 'bar' ? resolved.units[0].ref.id : null, name: (n) => `${shownLayer(n, detail?.dummy ?? 0)}층` }); // (② the layer pressed — as a person reads it) // (걸음 2-5: the frame's menu of this bar — a right press that was not a drag)
  const settings = useOldSettings();
  const { uid, dataset, detail, r } = useBarDetail(resolved, win);
  // (걸음 7: box / split · the coordinates · a camera off — this window's options; rc8's session key ld.split → 'view')
  const setO = useRef(setOpt); setO.current = setOpt;
  const optKey = JSON.stringify(opt);
  const opts = useMemo<WinOpts>(() => ({ get: (k) => opt[k], set: (k, v) => setO.current(k, v) }), [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const winOpt = useMemo<WinOptHost>(() => ({ get: (k) => (k === 'ld.split' ? opt.view === 'split' : undefined), set: (k, v) => { if (k === 'ld.split') setO.current('view', v ? 'split' : 'box'); } }), [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { layer, k, host } = useBarHost(view, uid, detail, win, dataset, opts);
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-layer-body baro-old" data-testid="barlayer-body" {...barMenu} data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {detail && k < 0 && <div className="t-label" data-testid="barlayer-pick">{t('baro.bl.pick')}</div>}
      {detail && (
        <WinOptContext.Provider value={winOpt}><BarHostContext.Provider value={host}>
          <LayerDetail detail={detail} />
        </BarHostContext.Provider></WinOptContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
