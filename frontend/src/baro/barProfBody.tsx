import { shownLayer } from '../lib/layerName';
import { useMemo, useRef } from 'react';
// 6단계 층 성분 — first light: rc8's LayerProfiles (y = layer · t_x · t_y · spacing · rotation · margin — narrow columns) in a 2판
// window — one bar of the group at a time · the chosen layer through the window's host (the group's NUMBER ↔ this bar's place —
// barShared.useBarHost, read and set). Its other values (the pointer's layer · a segment · the coordinates · the moving
// average · the section) are the old settings for now — moved one at a time (barStore).
import { CellSay } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';

/** (a 2판 window — rc8's part draws as hosted; its options are the host's, not rc8's session keys) */
const HOSTED: WinOptHost = { get: () => undefined, set: () => {} };
import LayerProfiles from '../views/bar/LayerProfiles';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useBarDetail, useBarHost, useGroupHover, type WinOpts, useBarMenu } from './barShared';
import './oldParts.css';

export function BarProfBody({ resolved, win, view, opt, setOpt, menu }: BodyProps) {
  const barMenu = useBarMenu(menu, resolved.units[0]?.ref, { win, view, uid: resolved.units[0]?.ref.kind === 'bar' ? resolved.units[0].ref.id : null, name: (n) => `${shownLayer(n, detail?.dummy ?? 0)}층`,
    // (2-5 · S7-13 §2: rc8's 전체 보기 · 고름 풀기 — the group's layer range let go)
    more: { 'barprof.full': () => { if (!view.get('layerRange')) return false; view.set('layerRange', null); } }, canMore: (id) => id !== 'barprof.full' || !!view.get('layerRange') }); // (② the layer pressed — as a person reads it) // (걸음 2-5: the frame's menu of this bar — a right press that was not a drag)
  const settings = useOldSettings();
  const { uid, dataset, detail, r } = useBarDetail(resolved, win);
  // (걸음 7: the coordinates · the moving average — this window's options)
  const setO = useRef(setOpt); setO.current = setOpt;
  const optKey = JSON.stringify(opt);
  const opts = useMemo<WinOpts>(() => ({ get: (k) => opt[k], set: (k, v) => setO.current(k, v) }), [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { layer, k, host } = useBarHost(view, uid, detail, win, dataset, opts);
  const hov = useGroupHover(view, uid); // (the group's pointer — for the checks)
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-prof-body baro-old" data-testid="barprof-body" {...barMenu} data-hover={hov ?? undefined} data-uid={uid ?? undefined} data-range={(view.get('layerRange') as number[] | null | undefined)?.join('-') ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {detail && (
        <WinOptContext.Provider value={HOSTED}><BarHostContext.Provider value={host}>
          <LayerProfiles key={uid ?? ''} detail={detail} yMap={null} />
        </BarHostContext.Provider></WinOptContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
