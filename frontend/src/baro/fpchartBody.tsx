// ④'s FP 차트 window's body (차례 5 걸음 4 — the second exemplar · ARCH_05 6.9 ① ②): rc8's FP window (`views/bar/FpWindow`,
// docked) drawn in the 2판 window — its bar (the window's unit — one at a time, the frame pages), its options (the
// window's · the kind's · the group's · the app's) and the store's fields it reads (lib/winBar — the coordinate display ·
// layer k · the layer range · parity · the moving average · the scale · overlays) given from outside. The old frame keeps
// its own (no host). The data is still asked by the chart (the asks come with step 7 — as the first exemplar).
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type BarDetail } from '../api';
import type { BodyProps } from '../core/windows/kind';
import { useAsync } from '../hooks';
import type { Pointer, Selection } from '../lib/link';
import { WinBarContext, type WinBarHost, type WinPointer } from '../lib/winBar';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import { FpWindow } from '../views/bar/FpWindow';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';

const FP_MA = 21;
const NO_SEL: Selection = { roll: null, uid: null, layer: null, span: null, from: '', at: 0, n: 0 };

export function FpchartBody({ resolved, opt, setOpt, view, win }: BodyProps) {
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
  // 차례 5 걸음 6 (ARCH_05 6.9 ④ — the channels through the window): the selected layer is the sync group's choice (`sel` —
  // the FP 연속 차트's too: a layer of this bar chosen there is marked here, one chosen here is chosen there); the pointer is
  // the group's signal (`ptr` — never kept); the layer range is the group's view. Nothing goes to the old app's store.
  const sel = (view.get('sel') as Selection | undefined) ?? null;
  const li = detail?.layers.layer_idx;
  const selIdx = sel && sel.uid === uid && sel.layer != null && li ? li.indexOf(sel.layer) : -1;
  const range = view.get('layerRange') as [number, number] | null | undefined;
  const viewR = useRef(view); viewR.current = view;
  const uidR = useRef(uid); uidR.current = uid;
  const liR = useRef(li); liR.current = li;
  const n = useRef(0);
  const pointer = useMemo<WinPointer>(() => ({
    set: (layer) => viewR.current.live('ptr', { uid: layer == null ? null : uidR.current, layer, from: win, play: null } satisfies Pointer, 'ptr'),
    sub: (f) => viewR.current.sub('ptr', () => {
      const p = viewR.current.get('ptr') as Pointer | undefined;
      if (p && p.from !== win) f(p.uid === uidR.current ? p.layer : null);
    }),
  }), [win]);
  const bar = useMemo<WinBarHost>(() => ({
    coord: 'rel', parity, ghost: false, ma: FP_MA, fpMark: opt.fpMark, fpJoinAll: opt.fpJoinAll, fpArrange: 0,
    fpXScale: opt.xScale ?? 'auto', fpSpans: {}, fpOverlays: { others: !!opt.overlays, comp: !!opt.comps, segs: !!opt.segs },
    sectionMode: range ? 'range' : 'full', layerRange: range ?? [0, 100000], selectedLayer: selIdx >= 0 ? selIdx : null, dataset, pointer,
    set: (p) => {
      if ('parity' in p) setOpt('parity', p.parity);
      if ('fpMark' in p) setOpt('fpMark', p.fpMark);
      if ('fpJoinAll' in p) setOpt('fpJoinAll', p.fpJoinAll);
      if ('fpXScale' in p) setOpt('xScale', p.fpXScale);
      if ('fpOverlays' in p) { const o = p.fpOverlays as { others: boolean; comp: boolean; segs: boolean }; setOpt('overlays', o.others); setOpt('comps', o.comp); setOpt('segs', o.segs); }
      if ('selectedLayer' in p) {
        const i = p.selectedLayer as number | null, was = (viewR.current.get('sel') as Selection | undefined) ?? NO_SEL;
        viewR.current.set('sel', { ...was, uid: uidR.current, layer: i == null || !liR.current ? null : liR.current[i] ?? null, from: win, at: Date.now(), n: ++n.current } satisfies Selection);
      }
      if ('sectionMode' in p && p.sectionMode !== 'range') view.set('layerRange', null);
      else if ('layerRange' in p) view.set('layerRange', p.layerRange);
    },
  }), [parity, opt, range, selIdx, dataset, setOpt, view, pointer, win]);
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
