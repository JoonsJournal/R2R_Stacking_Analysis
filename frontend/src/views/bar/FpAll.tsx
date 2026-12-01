// W8 FP 전체 탭 (PLAN bar 3.8): every camera in the profile area — one column each with X · MD (orange) and Y · CD (blue)
// on the same axis (odd layers solid, even dashed), or two columns each ([나누기]); a value span shared by the columns
// (cameras compare by size), the centre per column; the selected layer and the range shared; a column title opens
// that camera's window. RC5 2.5: the tool row and the controls are every chart's (ChartTools · useChartNav) — the
// layer range is the 3D's range mode, as in the FP windows. The numbers: GET /bars/u/{uid}/fp-series.
import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, type BarDetail } from '../../api';
import { ChartTools, MarkChoice, type ValueKind } from '../../components/ChartTools';
import { LoadState } from '../../components/LoadState';
import { interaction, type Tool } from '../../lib/interaction';
import { Lko, Ltip } from '../../lib/labels';
import { useAsync } from '../../hooks';
import { AXIS } from '../../lib/palette';
import { openFp } from '../../lib/fpWindows';
import { fmt } from '../../lib/format';
import { fitOpts, minMax } from '../../lib/valueFit';
import { BarHostContext, useBarDataset, useBarSet, useBarUI } from '../../lib/barHost';
import type { WinPointer } from '../../lib/winStore';
import { datumBandName, shownLayer } from '../../lib/layerName';
import { useWinHosted, useWinOpt } from '../../lib/winOpt';
import { useWinView } from '../../lib/winView';
import { FpChart, type FpTrack } from './FpChart';

export function FpAll({ detail, onCam, fitNonce = 0 }: { detail: BarDetail; /** (6단계 FP 모두: a 2판 window opens its FP chart window — rc8 its floating one) */ onCam?: (cam: string) => void;
  /** (검토 S7-58 · NOTE_1201b §1: a 2판 window's [값 맞춤] — on its tool row; a new number = 값 맞춤) */ fitNonce?: number }) {
  const V = useWinView(); const hosted = useWinHosted();
  const num = (layer: number) => (hosted ? shownLayer(layer, detail.dummy) : layer); // (review S7-3 §2: a 2판 window says the machine's layer numbers)
  // (6단계 FP 모두: the old store value by value — rc8 took all of it (useUI()), the chosen layer and the setter through the window's host)
  const ui = {
    coord: useBarUI('coord'), selectedLayer: useBarUI('selectedLayer'), sectionMode: useBarUI('sectionMode'), layerRange: useBarUI('layerRange'), // (S7-13 §2: the group's range)
   
    parity: V.parity, ghost: useBarUI('ghost'), fpMark: V.fpMark, fpJoinAll: V.fpJoinAll, set: useBarSet(), // (6단계 걸음 7: parity · mark · join the window view's — ChartTools' own path)
  };
  const ds = useBarDataset();
  const bh = useContext(BarHostContext);
  const [value, setValue] = useWinOpt<ValueKind>('bar', 'fpAll.value', ui.coord === 'abs' ? 'actual' : 'rel'); // (the window's options in a 2판 window)
  const [tool, setTool] = useWinOpt<Tool>('bar', 'fpAll.tool2', interaction().default_tool); // (rc6: a new key — rc5 kept 'pan')
  const [fit, setFit] = useState(0);
  const [chosen, setChosen] = useState<[number, number] | null>(null); // [구간 선택]
  const [s, err, , retry] = useAsync(() => api.fpSeries(detail.uid, value, ds), [detail.uid, value, ds]);
  const [layout, setLayout] = useWinOpt<'overlay' | 'split'>('bar', 'fpAll.layout', 'overlay');
  const [centre, setCentre] = useWinOpt<boolean>('bar', 'fpAll.centre', false); // RC6 4.5 계열마다 가운데를 0 으로
  const box = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null); // the tool row and the legend: the charts take the rest (RC5 5.5)
  const [headH, setHeadH] = useState(70);
  const [size, setSize] = useState({ w: 600, h: 420 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { setSize({ w: el.clientWidth, h: Math.max(320, el.clientHeight) }); if (head.current) setHeadH(Math.ceil(head.current.getBoundingClientRect().height)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const li = detail.layers.layer_idx;
  // (검토 S7-56b §1-4 · B2: in a 2판 window the pointer is the group's — moved here, the 3D · 층 성분 · FP 차트 follow, and theirs
  //  shows here — through the bar host (hoverLayer = the group's pointer); the old frame: none — its own hover as before)
  const pointer = useMemo<WinPointer | undefined>(() => (bh?.sub ? {
    set: (layer) => { const i = layer == null ? -1 : li.indexOf(layer); bh.set?.({ hoverLayer: i >= 0 ? i : null }); },
    sub: (f) => bh.sub!('hoverLayer', () => { const i = bh.get('hoverLayer') as number | null | undefined; f(i == null ? null : li[i] ?? null); }),
  } : undefined), [bh, li]);
  if (!s) return <div ref={box}><LoadState err={err} onRetry={retry} compact /></div>;
  const z = s.layers, odd = s.parity.map((p) => p === 1);
  const pick = (layer: number) => { const i = li.indexOf(layer); if (i >= 0) ui.set({ selectedLayer: i }); };
  const selIdx = ui.selectedLayer != null && ui.selectedLayer < li.length ? z.indexOf(li[ui.selectedLayer]) : -1;
  const range: [number, number] = ui.sectionMode === 'range' && li.length
    ? [li[Math.max(0, Math.min(li.length - 1, ui.layerRange[0]))], li[Math.max(0, Math.min(li.length - 1, ui.layerRange[1]))]]
    : [z[0], z[z.length - 1]];
  const onRange = (r: [number, number] | null) => {  // the layer range = the 3D's range mode (as the FP windows' 🔗)
    if (r == null) { ui.set({ sectionMode: 'full' }); return; }
    const i0 = li.findIndex((x) => x >= r[0]), i1 = li.length - 1 - [...li].reverse().findIndex((x) => x <= r[1]);
    ui.set({ sectionMode: 'range', layerRange: [Math.max(0, i0), Math.max(0, i1)] });
  };
  const val = (c: (typeof s.cams)[number], axis: 'x' | 'y') => (value === 'actual' ? (axis === 'x' ? c.ax : c.ay)
    : value === 'raw' ? (axis === 'x' ? c.raw_dx : c.raw_dy) : (axis === 'x' ? c.dx : c.dy)) ?? [];
  // RC6 4.5: a column fits its own shown values (both series of a column together, 80 %); "모든 줄을 같은 눈금으로"
  // (equal_scale) gives every column the widest column's span (centre per column). The shown values: the layer range on the
  // screen and the chosen parity.
  const inShown = (i: number) => z[i] >= range[0] && z[i] <= range[1] && (ui.parity === 'all' || (ui.parity === 'odd') === odd[i]);
  // "계열마다 가운데를 0 으로" (측정값 · 보정값: X and Y sit far apart in one cell): each series less its shown median —
  // the drawing only; the values in the info line stay as they are
  const centred = centre && value !== 'rel';
  // (a series is a drawn line: odd and even layers are separate lines here — solid · dashed — and may sit far apart, so each
  // parity of a series has its own centre)
  const shift = (v: (number | null)[]) => {
    if (!centred) return v;
    const med = (p: boolean) => { const a = v.filter((x, i): x is number => x != null && odd[i] === p && inShown(i)).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };
    const mo = med(true), me = med(false);
    return v.map((x, i) => (x == null ? null : x - (odd[i] ? mo : me)));
  };
  // (6단계 걸음 12 — S6-6 §4 ①: a 2판 window names each column's corner too — the columns run 1 · 3 · 4 · 2, not by number)
  const posOf: Record<string, string> = Object.fromEntries((detail.nominal.cameras?.points ?? []).map((q) => [q.channel, q.pos]).concat((detail.nominal.corners ?? []).map((q) => [q.channel, q.corner])));
  // (a 2판 window: a camera that was off for this bar says so in its title — its column has no values; rc8 drew it blank —
  // 6단계 the switched-off camera bar, review S6-12)
  const offCam = new Set(s.cams.filter((c) => c.off).map((c) => c.cam));
  const camTitle = (cam: string) => (hosted ? `${posOf[cam] ? `${cam} · ${posOf[cam]}` : cam}${offCam.has(cam) ? ' · OFF' : ''}` : cam);
  const cols = s.cams.flatMap((c) => (layout === 'overlay'
    ? [{ key: c.cam, cam: c.cam, title: camTitle(c.cam), raw: [val(c, 'x'), val(c, 'y')], tracks: [{ v: shift(val(c, 'x')), color: AXIS.md, label: 'X · MD' }, { v: shift(val(c, 'y')), color: AXIS.cd, label: 'Y · CD' }] as FpTrack[] }]
    : (['x', 'y'] as const).map((a) => ({ key: `${c.cam}${a}`, cam: c.cam, title: `${camTitle(c.cam)} ${a === 'x' ? 'X · MD' : 'Y · CD'}`, raw: [val(c, a)],
      tracks: [{ v: shift(val(c, a)), color: a === 'x' ? AXIS.md : AXIS.cd, label: a }] as FpTrack[] }))));
  const fo = fitOpts();
  const span = interaction().equal_scale ? Math.max(0, ...cols.map((c) => {
    const m = minMax(c.tracks.flatMap((t) => t.v.filter((_, i) => inShown(i))));
    return m.n ? Math.max(m.max - m.min, fo.minSpan) / fo.fill : 0;
  })) : 0;
  const w = Math.max(84, Math.floor((size.w - 8) / Math.max(1, cols.length))); // every camera in view when it fits
  return (
    <div className="fp-all" data-testid="fp-all" data-layout={layout} ref={box}>
      <div ref={head}>
      {!hosted && <ChartTools name="fpall" value={hosted ? undefined : { cur: value, set: setValue }} noParity={hosted} tool={tool} setTool={setTool} /* (S7-58 · NOTE_1201b §1: a 2판 window — the tool · 전체 보기 · 값 맞춤 · 표시 are its tool row's · options) */
        onFullRange={() => onRange(null)} onValueFit={() => setFit((n) => n + 1)} show={<MarkChoice />}>
        {!hosted && <span className="seg" role="group" aria-label="FP 전체 배치">
          {([['overlay', '겹치기'], ['split', '나누기']] as const).map(([k, l]) => (
            <button key={k} type="button" className={layout === k ? 'on' : ''} data-testid={`fp-all-${k}`} onClick={() => setLayout(k)}>{l}</button>
          ))}
        </span>}
      </ChartTools>}
      {chosen && <div className="row small chart-sel" data-testid="fpall-sel">선택: {num(chosen[0])}~{num(chosen[1])}층
        <button type="button" className="btn sm" onClick={() => { onRange(chosen); setChosen(null); }}>3D 범위로</button>
        <button type="button" className="btn sm" onClick={() => setChosen(null)}>해제</button></div>}
      <div className="small muted row" style={{ gap: 8 }}>{Lko(value === 'actual' ? 'value_corrected' : value === 'raw' ? 'value_measured' : 'value_rel')} · 주황 = X·MD, 파랑 = Y·CD · 실선 홀 / 점선 짝{hosted ? <span data-testid="datum-band-note"> · 회색 띠 = {datumBandName(detail.datum?.n, detail.dummy)}</span> : null}{span ? ` · 가로 폭 ${fmt(span, 1)} µm 공통` : ''}
        {value !== 'rel' && <label className="row" style={{ gap: 4 }} title={Ltip('series_centre')}><input type="checkbox" data-testid="fpall-centre" checked={centre} onChange={(e) => setCentre(e.target.checked)} /> {Lko('series_centre')}</label>}</div>
      </div>
      <div className="row" style={{ gap: 0, alignItems: 'flex-start' }}>
        {cols.map((c) => (
          <FpChart key={c.key} dummy={detail.dummy} testid="fp-all-col" title={c.title} z={z} odd={odd} tracks={c.tracks} datum={null} limits={null}
            parity={ui.parity} ghost={ui.ghost} selected={selIdx >= 0 ? selIdx : null} range={range} maWin={null} dashEven
            mark={ui.fpMark} joinAll={ui.fpJoinAll} pointer={pointer} onPick={pick} onRange={onRange} width={w} height={Math.max(200, size.h - headH - 6)} xSpan={span || undefined} onTitle={() => (onCam ? onCam(c.cam) : openFp(c.cam))}
            tool={tool} setTool={setTool} fit={fit + fitNonce} onOpenSpan={(a, b) => onRange([a, b])} span={chosen} onSpan={(a, b) => setChosen([a, b])} onClear={() => setChosen(null)}
            info={(i) => `${num(z[i])}층 · ${c.tracks.map((t, j) => `${t.label} ${fmt(c.raw[j][i] ?? NaN, 2)}`).join(' · ')}`} />
        ))}
      </div>
    </div>
  );
}
