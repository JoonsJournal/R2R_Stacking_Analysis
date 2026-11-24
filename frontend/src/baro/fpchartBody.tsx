// ④'s FP 차트 window's body (차례 5 걸음 4 — the second exemplar · ARCH_05 6.9 ① ②): rc8's FP window (`views/bar/FpWindow`,
// docked) drawn in the 2판 window — its bar (the window's unit — one at a time, the frame pages), its options (the
// window's · the kind's · the group's · the app's) and the store's fields it reads (lib/winStore — the coordinate display ·
// layer k · the layer range · parity · the moving average · the scale · overlays) given from outside. The old frame keeps
// its own (no host). The data is still asked by the chart (the asks come with step 7 — as the first exemplar).
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type BarDetail } from '../api';
import type { BodyProps } from '../core/windows/kind';
import { useAsync } from '../hooks';
import type { Pointer, Selection } from '../lib/link';
import { useWinStoreOf, WinHostContext, WinStoreContext, type WinHost, type WinPointer } from '../lib/winStore';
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
  // (5단계 차례 0-나 — lib/winStore: the store's fields this window owns, one table; the rest are the app store's)
  const rangeR = useRef(range); rangeR.current = range;
  const selIdxR = useRef(selIdx); selIdxR.current = selIdx;
  const spansR = useRef<Record<string, number>>({});
  const store = useWinStoreOf(() => ({
    coord: { get: () => 'rel' }, ghost: { get: () => false }, ma: { get: () => FP_MA }, fpArrange: { get: () => 0 },
    parity: { get: () => (optR.current.parity as string) ?? 'all', set: (v) => setOpt('parity', v) },
    fpMark: { get: () => optR.current.fpMark, set: (v) => setOpt('fpMark', v) },
    fpJoinAll: { get: () => optR.current.fpJoinAll, set: (v) => setOpt('fpJoinAll', v) },
    fpXScale: { get: () => optR.current.xScale ?? 'auto', set: (v) => setOpt('xScale', v) },
    fpSpans: { get: () => spansR.current, set: (v) => { spansR.current = v as Record<string, number>; } },
    fpOverlays: { get: () => ({ others: !!optR.current.overlays, comp: !!optR.current.comps, segs: !!optR.current.segs }),
      set: (v) => { const o = v as { others: boolean; comp: boolean; segs: boolean }; setOpt('overlays', o.others); setOpt('comps', o.comp); setOpt('segs', o.segs); } },
    sectionMode: { get: () => (rangeR.current ? 'range' : 'full'), set: (v) => { if (v !== 'range') viewR.current.set('layerRange', null); } },
    layerRange: { get: () => rangeR.current ?? [0, 100000], set: (v) => viewR.current.set('layerRange', v) },
    selectedLayer: { get: () => (selIdxR.current >= 0 ? selIdxR.current : null), set: (v) => {
      const i = v as number | null, was = (viewR.current.get('sel') as Selection | undefined) ?? NO_SEL;
      viewR.current.set('sel', { ...was, uid: uidR.current, layer: i == null || !liR.current ? null : liR.current[i] ?? null, from: win, at: Date.now(), n: ++n.current } satisfies Selection);
    } },
  }), [opt, range?.[0], range?.[1], selIdx]);
  const host = useMemo<WinHost>(() => ({ dataset, pointer }), [dataset, pointer]);
  const renders = useRef(0); renders.current += 1; // (the body's draws — a check: the marks never draw it again)
  const cam = (opt.cam as string) ?? 'FP1';
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-fpchart-body" data-testid="fpchart-body" data-renders={renders.current} ref={box} style={{ position: 'absolute', inset: 0 }}>
      {err && <div className="t-body">{err}</div>}
      {detail && (
        <WinOptContext.Provider value={optHost}>
          <WinStoreContext.Provider value={store}>
            <WinHostContext.Provider value={host}>
              <FpWindow win={{ cam, pin: null, z: 0 }} detail={detail} n={0} docked={size} here="dock" />
            </WinHostContext.Provider>
          </WinStoreContext.Provider>
        </WinOptContext.Provider>
      )}
    </div>
  );
}
