// W FP 차트 창 (PLAN bar 3.2 · 3.3 · 3.4 · 3.6 · 3.7 · 3.9): a floating window per camera with its X · MD and Y · CD charts
// (FpChart) — moved by its title, sized from its lower right corner (≥ 280 × 220), closed by ✕ or Esc, brought to the
// front when clicked, kept inside the browser; its place remembered per camera; placed by the camera's corner when
// opened ([정렬] places them again); 📌 keeps it on the bar it shows; the layer range linked with the 3D (🔗); PNG and
// xlsx export. RC5 2.4: the tool row is every chart's (ChartTools — value kind [측정값 | 보정값 | Datum 상대값],
// parity, tools, range, [표시 ▾], window place, export, [?]); the place is chosen there and in ④'s camera line menu
// (no longer under the right panel). [표시 ▾] (W6 · W7): the value
// axis [자동 | X·Y 공통 | 열린 창 공통] and overlays — the other cameras faint, the part the layer components explain
// (이동 + 간격 + 회전 + 전단, corners) and this camera's trend segment lines. The numbers:
// GET /bars/u/{uid}/fp-series (that bar's rows only), /segments?cams=true for the segment lines.
import { ink } from '../../lib/theme';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, type BarDetail, type FpSeries } from '../../api';
import { ChartTools, MarkChoice, type ValueKind } from '../../components/ChartTools';
import { ChartWindow } from '../../components/ChartWindow';
import { interaction, type Tool } from '../../lib/interaction';
import { Lko, Ltip } from '../../lib/labels';
import { store as keep } from '../../lib/browserStore';
import { cornerXi, part } from '../../lib/components';
import { cornerArms } from '../../lib/geometry';
import { useAsync } from '../../hooks';
import { fmt } from '../../lib/format';
import { fitOpts, minMax } from '../../lib/valueFit';
import { autoRect, backFromDetached, clampRect, closeFp, front, pinFp, type Rect, setFpPlace } from '../../lib/fpWindows';
import { DOCK_H_MAX, DOCK_H_MIN, type FpWin, useUI } from '../../store';
import { usePaint } from '../../lib/chartPaint';
import { useWinData } from '../../lib/winData';
import { useWinDataset, useWinHandle, useWinPointer, useWinStore, useWinWords } from '../../lib/winStore';
import { useWinHosted, useWinOptOr } from '../../lib/winOpt';
import { FpChart, type FpTrack } from './FpChart';
import { useShownLayer } from '../../lib/layerName';

const FLAG = ['', ' · 측정 의심(정리됨)', ' · 값 없음(OFF 추정)'];

export function FpWindows({ detail }: { detail: BarDetail }) {
  const wins = useUI((s) => s.fpOpen);
  const place = useUI((s) => s.fpPlace);
  if (place !== 'float') return null; // (the band: FpDock under the profiles; the separate window: its own page)
  return <>{wins.map((w) => <FpWindow key={`${w.cam}~${w.pin?.uid ?? ''}`} win={w} detail={detail} n={wins.length} />)}</>;
}

/** rc4 10 아래에 붙이기: a band fixed under the profiles — the open cameras as tabs or side by side. */
export function FpDock({ detail }: { detail: BarDetail }) {
  const wins = useUI((s) => s.fpOpen);
  const place = useUI((s) => s.fpPlace);
  const side = useUI((s) => s.fpDockSide);
  const tab = useUI((s) => s.fpDockTab);
  const h = useUI((s) => s.fpDockH);
  const fold = useUI((s) => s.fpDockFold);
  const box = useRef<HTMLDivElement | null>(null);
  const [w, setW] = useState(900);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(320, Math.floor(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [place, wins.length]);
  if (place !== 'dock' || !wins.length) return null;
  const cur = wins.find((x) => `${x.cam}~${x.pin?.uid ?? ''}` === tab) ?? wins[0];
  const shown = side ? wins : [cur];
  const each = Math.floor((w - 8 * (shown.length - 1)) / shown.length);
  // the band's top edge: drag up for taller charts (the 3D above gives the room), kept in this browser
  const drag = (e: React.PointerEvent) => {
    if (fold) return;
    e.preventDefault();
    const y0 = e.clientY, h0 = h;
    const at = (ev: PointerEvent) => Math.round(Math.min(DOCK_H_MAX, Math.min(window.innerHeight * 0.75, Math.max(DOCK_H_MIN, h0 - (ev.clientY - y0)))));
    const mv = (ev: PointerEvent) => useUI.getState().set({ fpDockH: at(ev) });
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      keep('ui.fpDockH', String(at(ev)));
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  const setFold = (v: boolean) => { keep('ui.fpDockFold', v ? '1' : null); useUI.getState().set({ fpDockFold: v }); };
  return (
    <div className="panel fp-dock" data-testid="fp-dock" data-side={side ? 1 : 0} data-fold={fold ? 1 : 0} data-h={h} ref={box}>
      {!fold && <div className="fp-dock-drag" data-testid="fp-dock-drag" onPointerDown={drag} role="separator" aria-orientation="horizontal"
        aria-label="FP 차트 높이" title="끌어서 FP 차트 높이 조절 (위로 = 크게)"
        onDoubleClick={() => { keep('ui.fpDockH', null); useUI.getState().set({ fpDockH: 340 }); }} />}
      <div className="row small" style={{ gap: 6 }}>
        <button type="button" className="btn sm" data-testid="fp-dock-fold" aria-expanded={!fold} onClick={() => setFold(!fold)}
          title={fold ? 'FP 차트 펼치기' : 'FP 차트 접기 — 3D 를 크게'}>{fold ? '▸' : '▾'}</button>
        <b>FP 차트</b>
        {!side && <span className="seg" role="tablist" aria-label="카메라">
          {wins.map((x) => { const k = `${x.cam}~${x.pin?.uid ?? ''}`; return (
            <button key={k} type="button" role="tab" aria-selected={x === cur} className={x === cur ? 'on' : ''} data-testid="fp-dock-tab" data-cam={x.cam}
              onClick={() => useUI.getState().set({ fpDockTab: k })}>{x.cam}{x.pin ? ` 📌${x.pin.label}` : ''}</button>); })}
        </span>}
        <label className="row" style={{ gap: 3 }}><input type="checkbox" data-testid="fp-dock-side" checked={side}
          onChange={(e) => { keep('ui.fpDockSide', e.target.checked ? '1' : null); useUI.getState().set({ fpDockSide: e.target.checked }); }} /> 나란히</label>
      </div>
      {!fold && <div className="row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
        {shown.map((x) => <FpWindow key={`${x.cam}~${x.pin?.uid ?? ''}`} win={x} detail={detail} n={wins.length} docked={{ w: each, h }} />)}
      </div>}
    </div>
  );
}

/** RC5 3 on the [보정값] button: "측정값과 같음" or "보정 n층" (layers where cleaning changed the value). */
export function CorrNote({ n }: { n: number | null }) {
  if (n == null) return null;
  return <small className="corr-note" data-testid="corr-note" data-n={n}>{n ? ` · 보정 ${n}층` : ' · 측정값과 같음'}</small>;
}

const FP_MA = 21; // the window's moving average when ④'s is off (layers)

export function FpWindow({ win, detail, n, docked, here = 'float' }: { win: FpWin; detail: BarDetail; n: number; docked?: { w: number; h: number }; here?: 'float' | 'dock' | 'detach' }) {
  // (차례 5 걸음 4: the store's fields from outside — the old frame: the store itself · a 2판 window: its host)
  // (5단계 차례 0-나: the store this window reads — the app's in the old frame, the window's own in a 2판 window — lib/winStore)
  const useS = useWinStore();
  const ui = useS();
  const hosted = useWinHosted(), ds = useWinDataset(), pointer = useWinPointer();
  const w = useWinWords(); // (차례 1 걸음 13: the words — the terms' in a 2판 window, the old ones in the old frame)
  const latest = () => useS.getState();
  const { pc } = usePaint(); // (차례 1 걸음 12: colours by name in a 2판 window — the old frame: the old ones)
  const others = pc('chart-line-weak', '#B8BEC7'), compC = pc('chart-event', '#7A4FD0'), segC = pc('chart-line-strong', '#1C1F24'), paper = pc('chart-paper', '');
  const uid = win.pin?.uid ?? detail.uid;
  const sl = useShownLayer(), dn = detail.dummy ?? 0; // (U-133: the machine's layer numbers in a 2판 window — the old frame: as they are)
  const [kind, setKind] = useWinOptOr<ValueKind>('value', useState<ValueKind>(() => (ui.coord === 'abs' ? 'actual' : 'rel')));
  const value = kind === 'rel' && ui.coord === 'both' ? 'both' : kind; // ④'s "둘 다": 보정값 + Datum 상대값
  const [tool, setTool] = useWinOptOr<Tool>('tool', useState<Tool>(() => interaction().default_tool));
  const [fit, setFit] = useState(0);
  const [span, setSpan] = useState<[number, number] | null>(null); // [구간 선택]
  const [maOn, setMaOn] = useWinOptOr('maOn', useState(true)), [datumOn, setDatumOn] = useWinOptOr('datumOn', useState(true)), [limOn, setLimOn] = useWinOptOr('lim', useState(true));
  const [autoFit, setAutoFit] = useWinOptOr('autoFit', useState(() => interaction().auto_value_fit));
  const head = useRef<HTMLDivElement>(null); // the title and the tool row: the charts take the rest of the window
  const [headH, setHeadH] = useState(96);
  useLayoutEffect(() => {
    const el = head.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeadH(Math.ceil(el.getBoundingClientRect().height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // (5단계 차례 1 걸음 7: a 2판 window gives the answers — the frame's store asked them; the old frame asks as before)
  const hostData = useWinData();
  const [sOwn, errOwn] = useAsync(() => (hostData ? Promise.resolve(null) : api.fpSeries(uid, value, ds)), [uid, value, ds, !!hostData]);
  const s = hostData ? ((hostData.series?.data ?? null) as FpSeries | null) : sOwn;
  const err = hostData ? hostData.series?.err ?? null : errOwn;
  const cam = s?.cams.find((c) => c.cam === win.cam) ?? null;
  const box = useRef<HTMLDivElement>(null);
  const arrange = ui.fpArrange;
  const initialRect = (): Rect => {  // W2 automatic place: over the 3D (fix 1), never on the right panel (MARGIN · GRADE · index cards)
    const area = (document.querySelector('[data-testid="bar-3d"]') as HTMLElement | null)?.getBoundingClientRect()
      ?? (document.querySelector('main.main') as HTMLElement | null)?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const pt = detail.cams?.points.find((p) => p.channel === win.cam);
    return clampRect(autoRect(pt?.corner ?? 'mid', n, area, pt?.design_xy?.[0] ?? 0));
  };
  // W7 the layer range: linked (🔗, default) with the 3D range mode, or this window's own
  const [linked, setLinked] = useWinOptOr('link3d', useState(true));
  const z = s?.layers ?? [];
  const full: [number, number] = z.length ? [z[0], z[z.length - 1]] : [1, 2];
  const [own, setOwn] = useState<[number, number] | null>(null);
  const prevMode = useRef(ui.sectionMode);
  const li = detail.layers.layer_idx;
  const range: [number, number] = linked && ui.sectionMode === 'range' && li.length
    ? [li[Math.max(0, Math.min(li.length - 1, ui.layerRange[0]))], li[Math.max(0, Math.min(li.length - 1, ui.layerRange[1]))]]
    : own ?? full;
  const onRange = (r: [number, number] | null) => {
    if (!linked) { setOwn(r); return; }
    if (r == null) { ui.set({ sectionMode: prevMode.current === 'range' ? 'full' : prevMode.current }); setOwn(null); return; }
    if (ui.sectionMode !== 'range') prevMode.current = ui.sectionMode;
    const i0 = li.findIndex((x) => x >= r[0]), i1 = li.length - 1 - [...li].reverse().findIndex((x) => x <= r[1]);
    ui.set({ sectionMode: 'range', layerRange: [Math.max(0, i0), Math.max(0, i1)] });
  };
  const pick = (layer: number) => { const i = li.indexOf(layer); if (i >= 0) ui.set({ selectedLayer: i }); };
  const selIdx = ui.selectedLayer != null && ui.selectedLayer < li.length ? z.indexOf(li[ui.selectedLayer]) : -1;
  const odd = useMemo(() => (s?.parity ?? []).map((p) => p === 1), [s]); // (차례 5 걸음 5: the same arrays while only a mark moves)
  const xscale = ui.fpXScale;
  const spans = ui.fpSpans;
  const ov = ui.fpOverlays;
  const [segsOwn] = useAsync(() => (ov.segs && !hostData ? api.camSegments(uid, ds).catch(() => null) : Promise.resolve(null)), [uid, ov.segs, ds, !!hostData]);
  const segs = hostData ? ((ov.segs ? hostData.segs?.data ?? null : null) as typeof segsOwn) : segsOwn;
  const relLike = value === 'rel' || value === 'both' || value === 'actual';
  const overlays = (axis: 'x' | 'y'): FpTrack[] => {  // W6
    if (!s || !cam || value === 'raw') return [];
    const out: FpTrack[] = [];
    const a = axis === 'x' ? 0 : 1;
    const base = (i: number) => (value === 'actual' ? (s.parity[i] === 1 ? cam.datum.odd[a] : cam.datum.even[a]) ?? 0 : 0);
    if (ov.others) s.cams.filter((c) => c.cam !== win.cam).forEach((c) => out.push({
      v: (value === 'actual' ? (axis === 'x' ? c.ax : c.ay) : (axis === 'x' ? c.dx : c.dy)) ?? [], overlay: true, faint: true, color: others, label: w('baro.fpchart.ov.others', { cam: c.cam }, `${c.cam} (다른 카메라)`) }));
    const ci = (detail.nominal.corners ?? []).findIndex((c) => c.channel === win.cam);
    if (ov.comp && ci >= 0 && relLike) {
      const L = detail.layers, xi = cornerXi(cornerArms(detail.nominal)), at = new Map(L.layer_idx.map((l, k) => [l, k]));
      out.push({ v: z.map((l, i) => { const k = at.get(l); if (k == null) return null;
        const v = (['translation', 'scale', 'rotation', 'shear'] as const).reduce((acc, c) => acc + part(L, xi, c, ci, k)[a], 0);
        return Number.isFinite(v) ? v + base(i) : null; }), overlay: true, both: true, dash: '5 3', color: compC, label: w('baro.fpchart.ov.comp', {}, '층 성분으로 설명되는 부분 (이동+간격+회전+전단) — 나머지 = 국부') });
    }
    if (ov.segs && segs && relLike) {
      const v: (number | null)[] = z.map(() => null);
      segs.cam_segments.filter((g) => g.cam === win.cam && g.axis === (axis === 'x' ? 'dx' : 'dy') && g.k_start != null && g.fit_start != null).forEach((g) => {
        z.forEach((l, i) => { if (l >= g.k_start! && l <= g.k_end!) v[i] = g.fit_start! + (g.fit_end! - g.fit_start!) * ((l - g.k_start!) / Math.max(1, g.k_end! - g.k_start!)) + base(i); });
      });
      out.push({ v, overlay: true, both: true, dash: '2 2', color: segC, label: w('baro.fpchart.ov.segs', {}, '이 카메라의 추세 구간 적합선') });
    }
    return out;
  };
  const tracks = (axis: 'x' | 'y'): FpTrack[] => [...baseTracks(axis), ...overlays(axis)];
  const baseTracks = (axis: 'x' | 'y'): FpTrack[] => {
    if (!cam) return [];
    const d = axis === 'x' ? cam.dx : cam.dy, a = axis === 'x' ? cam.ax : cam.ay, r = axis === 'x' ? cam.raw_dx : cam.raw_dy;
    if (value === 'rel') return [{ v: d ?? [], label: Lko('value_rel') }];
    if (value === 'actual') return [{ v: a ?? [], label: Lko('value_corrected') }];
    if (value === 'both') return [{ v: a ?? [], alt: true, faint: true, label: Lko('value_corrected') }, { v: d ?? [], label: Lko('value_rel') }];
    return [{ v: r ?? [], label: Lko('value_measured') }];
  };
  const datumOf = (axis: 0 | 1) => (!cam ? null : value === 'rel' || value === 'both' ? { odd: 0, even: 0 }
    : { odd: cam.datum.odd[axis], even: cam.datum.even[axis] });
  const info = (axis: 'x' | 'y') => (i: number) => {
    if (!s || !cam) return '';
    const t = baseTracks(axis).filter((x) => !x.alt);
    const v = t[0]?.v[i];
    const g = s.grade?.[i];
    const gl = g ? 'ABCDE'[Number(g) - 1] ?? g : '';
    return `${w('baro.fpchart.tip.at', { layer: sl(z[i], dn), v: fmt(v ?? NaN, 2) }, `${sl(z[i], dn)}층 · ${fmt(v ?? NaN, 2)} µm`)}${s.time?.[i] ? ` · ${s.time[i]!.slice(5, 19)}` : ''}${g ? ` · ${w('baro.fpchart.tip.grade', { g: gl }, `등급 ${gl}`)}` : ''}${cam.flag[i] ? w(`baro.fpchart.flag.${cam.flag[i]}`, {}, FLAG[cam.flag[i]] ?? '') : FLAG[cam.flag[i]] ?? ''}`;
  };
  const exportPng = () => {
    const el = box.current;
    if (!el) return;
    const svgs = [...el.querySelectorAll('.fp-chart svg')] as SVGSVGElement[];
    const w = svgs.reduce((a, x) => a + x.width.baseVal.value, 0), h = Math.max(...svgs.map((x) => x.height.baseVal.value));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = paper || ink('#fff'); ctx.fillRect(0, 0, w, h); // (U-109: the picture on the paper seen)
    let x = 0;
    Promise.all(svgs.map((sv) => new Promise<void>((res) => {
      const img = new Image(), x0 = x;
      x += sv.width.baseVal.value;
      img.onload = () => { ctx.drawImage(img, x0, 0); res(); };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(sv))}`;
    }))).then(() => {
      const a = document.createElement('a'); a.download = `${win.cam}_${uid.replace(/\|/g, '_')}.png`; a.href = c.toDataURL('image/png'); a.click();
    });
  };
  // W7 the value axis: each chart its own (자동), X and Y with the wider span, or the widest of every open window
  // (RC6 4.5: the same shown values as each chart's value fit — the layer range, the parity — at 80 %)
  const spanOf = (axis: 'x' | 'y') => {
    const fo = fitOpts(), vals: (number | null)[] = [];
    baseTracks(axis).filter((t) => !t.alt && !t.overlay).forEach((t) => t.v.forEach((v, i) => { if (z[i] >= range[0] && z[i] <= range[1] && (ui.parity === 'all' || (ui.parity === 'odd') === !!odd[i])) vals.push(v); }));
    const m = minMax(vals);
    return m.n ? Math.max(m.max - m.min, fo.minSpan) / fo.fill : 0;
  };
  const sx = spanOf('x'), sy = spanOf('y');
  const key = `${win.cam}~${win.pin?.uid ?? ''}`;
  useEffect(() => {
    const m = Math.max(sx, sy);
    const cur = latest().fpSpans;
    if (m > 0 && Math.abs((cur[key] ?? 0) - m) > 1e-9) ui.set({ fpSpans: { ...cur, [key]: m } });
  }, [sx, sy, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { const cur = { ...latest().fpSpans }; delete cur[key]; latest().set({ fpSpans: cur }); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const xSpan = useMemo(() => (xscale === 'xy' ? Math.max(sx, sy) || undefined : xscale === 'all' ? Math.max(0, ...Object.values(spans)) || undefined : undefined),
    [xscale, sx, sy, spans]);
  // 차례 5 걸음 5 (ARCH_05 6.8 — the mark layer): the values the charts draw are the same objects while only a mark (the
  // selected layer · the span) moves — the charts' value layer is not built again
  const trackSet = useMemo(() => ({ x: tracks('x'), y: tracks('y') }), [s, cam, value, ov.others, ov.comp, ov.segs, segs, detail, win.cam, others, compC, segC]); // eslint-disable-line react-hooks/exhaustive-deps
  const corrected = useMemo(() => cam?.flag.map((f) => f === 1), [cam]);
  const setOv = (k: 'others' | 'comp' | 'segs', v: boolean) => { const n = { ...ov, [k]: v }; if (!hosted) keep('ui.fpOverlays', JSON.stringify(n)); ui.set({ fpOverlays: n }); };
  const place = docked ? (here === 'detach' ? 'detach' : 'dock') : 'float';
  const titleBits = <><b>{win.cam}</b>{cam && <span className="muted small">({cam.pos})</span>}
    <span className="small">{win.pin ? `📌 ${win.pin.label}` : detail.label}</span></>;
  // 차례 1 걸음 9 · 11: in a 2판 window the buttons are the frame's — its tool row (the options and the commands) asks
  // these; the inner tool row is not drawn (the selection row stays — it says what is chosen)
  const handle = useWinHandle();
  useEffect(() => {
    handle?.({ 'fpchart.full': () => onRange(null), 'fpchart.valueFit': () => { setFit((n) => n + 1); },
      ...(s && cam ? { 'export.img': () => { exportPng(); }, 'export.xlsx': () => { const a = document.createElement('a'); a.href = api.fpXlsxUrl(uid, ds); a.download = ''; a.click(); } } : {}) });
  });
  const tools = (
    <div ref={head}>
      {!hosted && <ChartTools name="fp" compact value={{ cur: kind, set: setKind, note: { actual: <CorrNote n={cam ? cam.flag.filter((f) => f === 1).length : null} /> } }} tool={tool} setTool={setTool}
        onFullRange={() => onRange(null)} onValueFit={() => setFit((n) => n + 1)}
        place={hosted ? undefined : { cur: place, set: (p) => (here === 'detach' ? backFromDetached(p) : setFpPlace(p)) }} png={exportPng} /* (a 2판 window: its place is the frame's) */ xlsx={api.fpXlsxUrl(uid, ds)}
        show={<>
          <label className="row small" style={{ gap: 4 }} title={Ltip('moving_avg')}><input type="checkbox" data-testid="fp-ma-on" checked={maOn} onChange={(e) => setMaOn(e.target.checked)} /> {Lko('moving_avg')} {ui.ma || FP_MA}층</label>
          <label className="row small" style={{ gap: 4 }} title={Ltip('datum_line')}><input type="checkbox" data-testid="fp-datum-on" checked={datumOn} onChange={(e) => setDatumOn(e.target.checked)} /> {Lko('datum_line')}</label>
          <label className="row small" style={{ gap: 4 }} title={Ltip('limit_lines')}><input type="checkbox" data-testid="fp-lim-on" checked={limOn} onChange={(e) => setLimOn(e.target.checked)} /> {Lko('limit_lines')}</label>
          <label className="row small" style={{ gap: 4 }} title={Ltip('auto_value_fit')}><input type="checkbox" data-testid="fp-autofit" checked={autoFit} onChange={(e) => setAutoFit(e.target.checked)} /> {Lko('auto_value_fit')}</label>
          <hr />
          <label className="row small" style={{ gap: 4 }}>가로 눈금
            <select className="select sm" value={xscale} data-testid="fp-xscale" onChange={(e) => { const v = e.target.value as 'auto' | 'xy' | 'all'; if (!hosted) keep('ui.fpXScale', v); ui.set({ fpXScale: v }); }}>
              <option value="auto">자동</option><option value="xy">X·Y 공통</option><option value="all">열린 창 공통</option>
            </select></label>
          <label className="row small" style={{ gap: 4 }}><input type="checkbox" data-testid="fp-ov-others" checked={ov.others} onChange={(e) => setOv('others', e.target.checked)} /> 다른 카메라 (옅게)</label>
          <label className="row small" style={{ gap: 4 }} title="모서리 카메라만 — 층 분해의 적합값, 실제와의 차이 = 국부"><input type="checkbox" data-testid="fp-ov-comp" checked={ov.comp} onChange={(e) => setOv('comp', e.target.checked)} /> 층 성분으로 설명되는 부분</label>
          <label className="row small" style={{ gap: 4 }}><input type="checkbox" data-testid="fp-ov-segs" checked={ov.segs} onChange={(e) => setOv('segs', e.target.checked)} /> 추세 구간 적합선</label>
          <MarkChoice />
        </>}>
        <button type="button" className={`btn sm${linked ? ' primary' : ''}`} title="층 범위를 3D 와 함께" data-testid="fp-link" onClick={() => setLinked(!linked)}>🔗</button>
        {!hosted && <button type="button" className={`btn sm${win.pin ? ' primary' : ''}`} title="이 bar 로 고정 (다른 bar 로 넘어가도 남음)" data-testid="fp-pin"
          onClick={() => pinFp(win.cam, win.pin ? null : { uid: detail.uid, label: detail.label })}>📌</button>}{/* (a 2판 window: the frame's binding) */}
      </ChartTools>}
      {span && <div className="row small chart-sel" data-testid="fp-sel">{w('baro.fpchart.sel', { a: sl(span[0], dn), b: sl(span[1], dn) }, `선택: ${sl(span[0], dn)}~${sl(span[1], dn)}층`)}
        <button type="button" className="btn sm" data-testid="fp-sel-range" onClick={() => { onRange(span); setSpan(null); }}>{w('baro.fpchart.selRange', {}, '3D 범위로')}</button>
        <button type="button" className="btn sm" data-testid="fp-sel-clear" onClick={() => setSpan(null)}>{w('baro.fpchart.selClear', {}, '해제')}</button></div>}
    </div>
  );
  const body = (fw: number, fh: number) => {
    const cw = Math.floor((fw - 24) / 2), ch = Math.max(120, fh - headH - 48); // (the title row ≈ 32 px)
    return (<>
      {err && <div className="small warn-txt">{err}</div>}
      {s && cam && (
        <div className="row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
          {(['x', 'y'] as const).map((axis, k) => (
            <FpChart key={axis} dummy={dn} testid={`fp-chart-${axis}`} title={axis === 'x' ? `X · MD (${win.cam}_DX)` : `Y · CD (${win.cam}_DY)`}
              z={z} odd={odd} tracks={trackSet[axis]} datum={datumOn ? datumOf(k as 0 | 1) : null} limits={limOn ? cam.limits?.[axis] ?? null : null}
              parity={ui.parity} ghost={ui.ghost} selected={selIdx >= 0 ? selIdx : null} range={range} maWin={maOn ? ui.ma || FP_MA : null}
              onPick={pick} onRange={onRange} width={cw} height={ch} info={info(axis)} xSpan={xSpan} mark={ui.fpMark} joinAll={ui.fpJoinAll} zero={value === 'rel' || value === 'both'}
              tool={tool} setTool={setTool} fit={fit} autoFit={autoFit} span={span} onSpan={(a, b) => setSpan([a, b])}
              onOpenSpan={(a, b) => onRange([a, b])} onClear={() => setSpan(null)} corrected={corrected} pointer={pointer} />
          ))}
        </div>
      )}
    </>);
  };
  if (!docked) return (  // RC5 2.6: the floating window is the shared window frame
    <ChartWindow id={win.cam} title={titleBits} initial={initialRect} relayout={arrange * 1000 + n} z={win.z}
      onFront={() => front(win.cam, win.pin?.uid ?? null)} onClose={() => closeFp(win.cam, win.pin?.uid ?? null)}
      testid="fp-window" titleTestid="fp-title" resizeTestid="fp-resize" data={{ cam: win.cam, pinned: win.pin ? 1 : 0 }}>
      {({ w, h }) => <div ref={box}>{tools}{body(w, h)}</div>}
    </ChartWindow>
  );
  return (
    <div ref={box} className="fp-win panel docked" data-testid="fp-window" data-cam={win.cam} data-pinned={win.pin ? 1 : 0} data-place={place} tabIndex={0}
      style={{ position: 'relative', left: 0, top: 0, width: docked.w, height: docked.h, flex: 'none', ...(paper ? { background: paper, border: 'none' } : {}) }}
      onKeyDown={hosted ? undefined : (e) => { if (e.key === 'Escape') closeFp(win.cam, win.pin?.uid ?? null); }}>
      {!hosted && <div className="fp-title row" data-testid="fp-title" style={{ cursor: 'default' }}>
        {titleBits}
        <span style={{ marginLeft: 'auto' }} />
        <button type="button" className="btn sm" aria-label="창 닫기" data-testid="fp-close" onClick={() => closeFp(win.cam, win.pin?.uid ?? null)}>✕</button>
      </div>}{/* (a 2판 window: the frame's head · its ✕ · Esc in one place) */}
      {tools}
      {body(docked.w, docked.h)}
    </div>
  );
}

