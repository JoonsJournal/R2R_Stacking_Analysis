// ④'s FP 차트 window's body (차례 5 걸음 4 — the second exemplar · ARCH_05 6.9 ① ②): rc8's FP window (`views/bar/FpWindow`,
// docked) drawn in the 2판 window — its bar (the window's unit — one at a time, the frame pages), its options (the
// window's · the kind's · the group's · the app's) and the store's fields it reads (lib/winStore — the coordinate display ·
// layer k · the layer range · parity · the moving average · the scale · overlays) given from outside. The old frame keeps
// its own (no host). Its data are the frame's questions (5단계 차례 1 걸음 7) — the chart reads the answers (lib/winData).
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BarDetail } from '../api';
import { WinDataContext, type WinData } from '../lib/winData';
import type { BodyProps } from '../core/windows/kind';
import { useWindowHandlers } from '../core/app/handlers';
import { CellSay, cellWhy } from '../core/frame';
import { t } from '../core/terms';
import { color, theme } from '../core/style/theme';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { useResult, type Question } from '../core/results';
import { keyOf } from '../core/targets/types';
import type { Pointer, Selection } from '../lib/link';
import { useWinStoreOf, WinHostContext, WinStoreContext, type WinHost, type WinPointer } from '../lib/winStore';
import { WinOptContext, type WinOptHost } from '../lib/winOpt';
import { FpWindow } from '../views/bar/FpWindow';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';

const FP_MA = 21;
const NO_SEL: Selection = { roll: null, uid: null, layer: null, span: null, from: '', at: 0, n: 0 };

export function FpchartBody({ resolved, opt, setOpt, view, win, tip, look, menu }: BodyProps) {
  const settings = useOldSettings(); // (the old part's names · interaction — as the FP 연속 차트's body)
  // 차례 1 걸음 12 (as the first exemplar's 12-가 · S4-24 §2): the chart draws with the theme's colour names and the frame's
  // text sizes in both themes; rc8's look only by the address mark `look=rc8` (the 'same' path — not offered on screen)
  const th = theme();
  const rc8Look = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('look') === 'rc8';
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: rc8Look ? 'old' : 'new' }), [th, rc8Look]); // eslint-disable-line react-hooks/exhaustive-deps
  const ref = resolved.units[0]?.ref;
  const uid = ref?.kind === 'bar' ? ref.id : null, dataset = ref?.root ?? null;
  const parity = (opt.parity as 'all' | 'odd' | 'even') ?? 'all';
  // 5단계 차례 1 걸음 7 (ARCH_04 6.1 — as the first exemplar): the window says its questions — the bar (in the parity
  // shown), its FP series (the value kind), its camera segments (only with the overlay) — the frame's store asks them, once
  // for windows that ask the same; their waiting · failing · staleness are the frame's words (CellSay)
  const target = ref?.kind === 'bar' ? `ok|whole|${keyOf(ref)}[]` : '';
  const value = (opt.value as string) ?? 'rel';
  const qBar = useMemo<Question | null>(() => (uid && dataset ? { what: 'bar', root: dataset, target, opt: { mode: parity } } : null), [uid, dataset, target, parity]);
  const qSer = useMemo<Question | null>(() => (uid && dataset ? { what: 'fpseries', root: dataset, target, opt: { value } } : null), [uid, dataset, target, value]);
  const qSeg = useMemo<Question | null>(() => (uid && dataset && opt.segs ? { what: 'camsegs', root: dataset, target } : null), [uid, dataset, target, !!opt.segs]); // eslint-disable-line react-hooks/exhaustive-deps
  const rBar = useResult(win, qBar, 'sum'), rSer = useResult(`${win}:s`, qSer, 'sum'), rSeg = useResult(`${win}:g`, qSeg, 'sum');
  // (the last answer of this bar stays while another question of it is asked — a parity changed: as rc8's useAsync, the
  //  chart is not drawn again from nothing — its own state stays)
  const lastBar = useRef<{ uid: string | null; d: BarDetail | null }>({ uid: null, d: null });
  const got = (rBar.cell?.data ?? null) as BarDetail | null;
  if (got) lastBar.current = { uid, d: got }; else if (lastBar.current.uid !== uid) lastBar.current = { uid, d: null };
  const detail = got ?? lastBar.current.d;
  const failed = (r: typeof rBar) => (r.cell?.state === 'failed' ? cellWhy(r.cell.why) : null);
  const data = useMemo<WinData>(() => ({
    series: { data: rSer.cell?.data ?? null, err: failed(rSer), retry: rSer.start },
    segs: { data: rSeg.cell?.state === 'failed' ? null : rSeg.cell?.data ?? null, err: null, retry: rSeg.start }, // (as rc8: a failed overlay draws nothing)
  }), [rSer.cell, rSeg.cell]); // eslint-disable-line react-hooks/exhaustive-deps
  const say = rBar.cell?.state !== 'ready' ? rBar : rSer; // (the bar first — the series' words once the bar is here)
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
  // 차례 1 걸음 9: the commands that need the drawing ask the chart (what it says it does — by command id)
  const handlers = useRef<Record<string, () => boolean | void>>({});
  useWindowHandlers(win, handlers);
  // 차례 1 걸음 8: the tooltip is the frame's · a double click — the detail pane on the bar (U-43) · a right click — the
  // frame's quick menu for the bar (never a menu of the window's own)
  const refR = useRef(ref); refR.current = ref;
  const fr = useRef({ tip, look, menu }); fr.current = { tip, look, menu };
  const host = useMemo<WinHost>(() => ({ dataset, pointer, handle: (m) => { handlers.current = m; },
    tip: (l, x, y) => fr.current.tip(l, x, y),
    look: () => { if (refR.current) fr.current.look(refR.current); },
    menu: (x, y) => { if (refR.current) fr.current.menu(refR.current, x, y); },
    w: (k, sl) => t(k, sl), layers: true }), [dataset, pointer]); // (차례 1 걸음 13: the words from the terms · U-133 the machine's layer numbers)
  const renders = useRef(0); renders.current += 1; // (the body's draws — a check: the marks never draw it again)
  const cam = (opt.cam as string) ?? 'FP1';
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  return (
    <div className="baro-fpchart-body" data-testid="fpchart-body" data-renders={renders.current} data-uid={uid ?? undefined} data-range={(view.get('layerRange') as number[] | null | undefined)?.join('-') ?? undefined} data-ds={dataset ?? undefined} ref={box} style={{ position: 'absolute', inset: 0 }}>
      {detail && (
        <WinOptContext.Provider value={optHost}>
          <WinStoreContext.Provider value={store}>
            <WinHostContext.Provider value={host}>
              <WinDataContext.Provider value={data}>
                <PaintProvider value={paint}><FpWindow win={{ cam, pin: null, z: 0 }} detail={detail} n={0} docked={size} here="dock" /></PaintProvider>
              </WinDataContext.Provider>
            </WinHostContext.Provider>
          </WinStoreContext.Provider>
        </WinOptContext.Provider>
      )}
      <CellSay cell={say.cell} start={say.start} leave={say.leave} />
    </div>
  );
}
