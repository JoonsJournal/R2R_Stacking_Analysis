// ④'s FP 차트 window's body (차례 5 걸음 4 — the second exemplar · ARCH_05 6.9 ① ②): rc8's FP window (`views/bar/FpWindow`,
// docked) drawn in the 2판 window — its bar (the window's unit — one at a time, the frame pages), its options (the
// window's · the kind's · the group's · the app's) and the store's fields it reads (lib/winBar — the coordinate display ·
// layer k · the layer range · parity · the moving average · the scale · overlays) given from outside. The old frame keeps
// its own (no host). The data is still asked by the chart (the asks come with step 7 — as the first exemplar).
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type BarDetail } from '../api';
import type { BodyProps } from '../core/windows/kind';
import { useAsync } from '../hooks';
import { WinBarContext, type WinBarHost } from '../lib/winBar';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import { FpWindow } from '../views/bar/FpWindow';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';

const FP_MA = 21;

export function FpchartBody({ resolved, opt, setOpt, view }: BodyProps) {
  const settings = useOldSettings(); // (the old part's names · interaction — as the FP 연속 차트's body)
  const ref = resolved.units[0]?.ref;
  const uid = ref?.kind === 'bar' ? ref.id : null, dataset = ref?.root ?? null;
  const parity = (opt.parity as 'all' | 'odd' | 'even') ?? 'all';
  const [detail, err] = useAsync<BarDetail | null>(() => (uid ? api.barByUid(uid, 'datum', null, parity, dataset) : Promise.resolve(null)), [uid, parity, dataset]);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 400 });
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setSize({ w: Math.max(280, Math.floor(r.width)), h: Math.max(220, Math.floor(r.height)) }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [settings.k]); // (the box comes after the settings are read)
  const optR = useRef(opt); optR.current = opt;
  const optHost = useMemo<WinOptHost>(() => ({ get: (k) => optR.current[k], set: (k, v) => setOpt(k, v) }), [setOpt]);
  // the store's fields the FP window reads — from the window's options and the sync group's view
  const layerIdx = view.get('layerIdx') as number | null | undefined;
  const range = view.get('layerRange') as [number, number] | null | undefined;
  const bar = useMemo<WinBarHost>(() => ({
    coord: 'rel', parity, ghost: false, ma: FP_MA, fpMark: opt.fpMark, fpJoinAll: opt.fpJoinAll, fpArrange: 0,
    fpXScale: opt.xScale ?? 'auto', fpSpans: {}, fpOverlays: { others: !!opt.overlays, comp: !!opt.comps, segs: !!opt.segs },
    sectionMode: range ? 'range' : 'full', layerRange: range ?? [0, 100000], selectedLayer: layerIdx ?? null, dataset,
    set: (p) => {
      if ('parity' in p) setOpt('parity', p.parity);
      if ('fpMark' in p) setOpt('fpMark', p.fpMark);
      if ('fpJoinAll' in p) setOpt('fpJoinAll', p.fpJoinAll);
      if ('fpXScale' in p) setOpt('xScale', p.fpXScale);
      if ('fpOverlays' in p) { const o = p.fpOverlays as { others: boolean; comp: boolean; segs: boolean }; setOpt('overlays', o.others); setOpt('comps', o.comp); setOpt('segs', o.segs); }
      if ('selectedLayer' in p) view.set('layerIdx', p.selectedLayer);
      if ('sectionMode' in p && p.sectionMode !== 'range') view.set('layerRange', null);
      else if ('layerRange' in p) view.set('layerRange', p.layerRange);
    },
  }), [parity, opt, range, layerIdx, dataset, setOpt, view]);
  const cam = (opt.cam as string) ?? 'FP1';
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-fpchart-body" data-testid="fpchart-body" ref={box} style={{ position: 'absolute', inset: 0 }}>
      {err && <div className="t-body">{err}</div>}
      {detail && (
        <WinOptContext.Provider value={optHost}>
          <WinBarContext.Provider value={bar}>
            <FpWindow win={{ cam, pin: null, z: 0 }} detail={detail} n={0} docked={size} here="dock" />
          </WinBarContext.Provider>
        </WinOptContext.Provider>
      )}
    </div>
  );
}
