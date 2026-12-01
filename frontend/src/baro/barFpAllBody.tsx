// 6단계 FP 모두 — first light: rc8's FpAll (every camera side by side — X · MD and Y · CD, odd solid · even dashed) in a 2판
// window — one bar of the group at a time · the chosen layer through the window's host (the group's NUMBER) · asked of the
// window's data set · a column's title opens the group's FP chart window (rc8 opened its floating one) · its options (the value
// kind · the tool · overlay / split · centred) the window's own for now (not kept — its options at step 7).
import { shownLayer } from '../lib/layerName';
import { useMemo, useRef, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { CellSay } from '../core/frame';
import type { BodyProps } from '../core/windows/kind';
import { BarHostContext } from '../lib/barHost';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import { WinViewContext, type WinView } from '../lib/winView';
import { FPALL_KEYS } from './fpallOptions';
import { FpAll } from '../views/bar/FpAll';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { useBarDetail, useBarHost, useBarMenu } from './barShared';
import './oldParts.css';

export function BarFpAllBody({ resolved, win, view, open, opt, setOpt, menu }: BodyProps) {
  const barMenu = useBarMenu(menu, resolved.units[0]?.ref, { win, view, uid: resolved.units[0]?.ref.kind === 'bar' ? resolved.units[0].ref.id : null, name: (n) => `${shownLayer(n, detail?.dummy ?? 0)}층`,
    // (S7-58 · NOTE_1201b §1: rc8's [전체 보기] · [값 맞춤] — the tool row's)
    more: { 'barfpall.full': () => { if (!view.get('layerRange')) return false; view.set('layerRange', null); }, 'barfpall.fit': () => { setFit((n) => n + 1); } }, canMore: (id) => id !== 'barfpall.full' || !!view.get('layerRange') }); // (② the layer pressed — as a person reads it) // (걸음 2-5: the frame's menu of this bar — a right press that was not a drag)
  const [fit, setFit] = useState(0);
  const settings = useOldSettings(); // (rc8's words — its tool row's labels — come with the old settings, as the 3D's)
  const { uid, dataset, detail, r } = useBarDetail(resolved, win);
  const { layer, k, host } = useBarHost(view, uid, detail, win, dataset);
  // (걸음 7: rc8's session keys → this kind's options — kept by the frame · in its tool row · ribbon tab · quick menu · detail)
  const setO = useRef(setOpt); setO.current = setOpt;
  const optKey = JSON.stringify(opt);
  const opts = useMemo<WinOptHost>(() => ({
    get: (k) => (FPALL_KEYS[k] ? opt[FPALL_KEYS[k]] : undefined), set: (k, v) => { if (FPALL_KEYS[k]) setO.current(FPALL_KEYS[k], v); },
  }), [optKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const winView = useMemo<WinView>(() => ({
    parity: ((opt.parity as string) ?? 'all') as 'all' | 'odd' | 'even', paritySplit: false, axisMode: 'layers',
    fpMark: ((opt.fpMark as string) ?? 'dot') as WinView['fpMark'], fpJoinAll: !!opt.fpJoinAll, zoom: null, playing: 'stopped',
    setParity: (p) => setO.current('parity', p), setParitySplit: () => {}, setZoom: () => {}, setFpMark: (m) => setO.current('fpMark', m), setFpJoinAll: (j) => setO.current('fpJoinAll', j),
    now: () => ({ zoom: null, playing: 'stopped' }), dataset, hosted: true,
  }), [optKey, dataset]); // eslint-disable-line react-hooks/exhaustive-deps
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-fpall-body baro-old" data-testid="barfpall-body" {...barMenu} data-uid={uid ?? undefined} data-range={(view.get('layerRange') as number[] | null | undefined)?.join('-') ?? undefined} data-ds={dataset ?? undefined} data-layer={layer ?? undefined} data-k={k >= 0 ? k : undefined}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {detail && (
        <WinOptContext.Provider value={opts}><WinViewContext.Provider value={winView}>
          <BarHostContext.Provider value={host}>
            <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{/* (rc8's LoadState navigates — the old app's router flags, as the cards) */}
              <FpAll key={uid ?? ''} detail={detail} onCam={() => open?.('fpchart')} fitNonce={fit} />
            </MemoryRouter>
          </BarHostContext.Provider>
        </WinViewContext.Provider></WinOptContext.Provider>
      )}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
