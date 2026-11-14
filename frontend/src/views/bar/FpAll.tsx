// W8 FP 전체 탭 (PLAN bar 3.8): every camera in the profile area — one column each with X · MD (orange) and Y · CD (blue)
// on the same axis (odd layers solid, even dashed), or two columns each ([나누기]); a value span shared by the columns
// (cameras compare by size), the centre per column; the selected layer and the range shared; a column title opens
// that camera's window. The numbers: GET /bars/u/{uid}/fp-series (the coordinate setting's kind).
import { useLayoutEffect, useRef, useState } from 'react';
import { api, type BarDetail } from '../../api';
import { LoadState } from '../../components/LoadState';
import { useAsync } from '../../hooks';
import { AXIS } from '../../lib/palette';
import { openFp } from '../../lib/fpWindows';
import { fmt } from '../../lib/format';
import { useSessionState } from '../../lib/viewState';
import { useUI } from '../../store';
import { FpChart, type FpTrack } from './FpChart';

export function FpAll({ detail }: { detail: BarDetail }) {
  const ui = useUI();
  const value = ui.coord === 'abs' ? 'actual' : 'rel';
  const [s, err, , retry] = useAsync(() => api.fpSeries(detail.uid, value), [detail.uid, value]);
  const [layout, setLayout] = useSessionState<'overlay' | 'split'>('bar', 'fpAll.layout', 'overlay');
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 420 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: Math.max(320, el.clientHeight) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const li = detail.layers.layer_idx;
  if (!s) return <div ref={box}><LoadState err={err} onRetry={retry} compact /></div>;
  const z = s.layers, odd = s.parity.map((p) => p === 1);
  const pick = (layer: number) => { const i = li.indexOf(layer); if (i >= 0) ui.set({ selectedLayer: i }); };
  const selIdx = ui.selectedLayer != null && ui.selectedLayer < li.length ? z.indexOf(li[ui.selectedLayer]) : -1;
  const range: [number, number] = ui.sectionMode === 'range' && li.length
    ? [li[Math.max(0, Math.min(li.length - 1, ui.layerRange[0]))], li[Math.max(0, Math.min(li.length - 1, ui.layerRange[1]))]]
    : [z[0], z[z.length - 1]];
  const val = (c: (typeof s.cams)[number], axis: 'x' | 'y') => (value === 'actual' ? (axis === 'x' ? c.ax : c.ay) : (axis === 'x' ? c.dx : c.dy)) ?? [];
  // the span shared by the columns: the widest of any camera's values (centre per column)
  let span = 0;
  s.cams.forEach((c) => (['x', 'y'] as const).forEach((a) => {
    const v = val(c, a).filter((x): x is number => x != null);
    if (v.length) span = Math.max(span, Math.max(...v) - Math.min(...v));
  }));
  const cols = s.cams.flatMap((c) => (layout === 'overlay'
    ? [{ key: c.cam, cam: c.cam, title: `${c.cam}`, tracks: [{ v: val(c, 'x'), color: AXIS.md, label: 'X · MD' }, { v: val(c, 'y'), color: AXIS.cd, label: 'Y · CD' }] as FpTrack[] }]
    : (['x', 'y'] as const).map((a) => ({ key: `${c.cam}${a}`, cam: c.cam, title: `${c.cam} ${a === 'x' ? 'X · MD' : 'Y · CD'}`,
      tracks: [{ v: val(c, a), color: a === 'x' ? AXIS.md : AXIS.cd, label: a }] as FpTrack[] }))));
  const w = Math.max(84, Math.floor((size.w - 8) / Math.max(1, cols.length))); // every camera in view when it fits
  return (
    <div className="fp-all" data-testid="fp-all" data-layout={layout} ref={box}>
      <div className="row small" style={{ gap: 6, marginBottom: 2 }}>
        <span className="seg" role="group" aria-label="FP 전체 배치">
          {([['overlay', '겹치기'], ['split', '나누기']] as const).map(([k, l]) => (
            <button key={k} type="button" className={layout === k ? 'on' : ''} data-testid={`fp-all-${k}`} onClick={() => setLayout(k)}>{l}</button>
          ))}
        </span>
        <span className="muted">{value === 'actual' ? '실제 좌표' : 'Datum 상대좌표'} · 주황 = X·MD, 파랑 = Y·CD · 실선 홀 / 점선 짝 · 가로 폭 {fmt(span, 1)} µm 공통</span>
      </div>
      <div className="row" style={{ gap: 0, alignItems: 'flex-start' }}>
        {cols.map((c) => (
          <FpChart key={c.key} testid="fp-all-col" title={c.title} z={z} odd={odd} tracks={c.tracks} datum={null} limits={null}
            parity={ui.parity} ghost={ui.ghost} selected={selIdx >= 0 ? selIdx : null} range={range} maWin={null} dashEven
            onPick={pick} onRange={() => {}} width={w} height={size.h - 30} xSpan={span * 1.08 || undefined} onTitle={() => openFp(c.cam)}
            info={(i) => `${z[i]}층 · ${c.tracks.map((t) => `${t.label} ${fmt(t.v[i] ?? NaN, 2)}`).join(' · ')}`} />
        ))}
      </div>
    </div>
  );
}
