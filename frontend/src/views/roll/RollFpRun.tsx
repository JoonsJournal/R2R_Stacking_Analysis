// ③ 롤 FP 연속 차트 (PLAN roll 2장, R1 ~ R13): the FP of every camera × axis of the chosen rolls, their bars joined end to
// end in stacking order (one column per layer) — the way the company reads a roll. One canvas per chart, the charts
// stacked on a shared axis (bar names and ticks at the top); bar separators, ⏸ pauses, NG bars faint (or hidden),
// the raw values thin grey (min / max when thinned), the moving average per bar and parity (odd red, even blue —
// the parity view shared with ④), each bar's Datum dashed with its ± SD band, a per-bar slope row under each chart.
// Drag = select → a balloon [Bar 보기에서 열기 | 확대 | 이어 보기]; Shift-drag = zoom; wheel = zoom; double click =
// whole run; ← → a bar at a time when zoomed; a click = a card, a double click = ④ at that layer; the state chips
// (확대 · 선택 · 이어 보기) each with ✕. The numbers: GET /equipments/{eq}/fp-run (only these rolls are read).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, type FpRun, type FpRunSeries } from '../../api';
import { LoadState } from '../../components/LoadState';
import { useAsync } from '../../hooks';
import { barHref, fmt } from '../../lib/format';
import { useAppNav } from '../../lib/nav';
import { useSessionState } from '../../lib/viewState';
import { useUI } from '../../store';

type Value = 'actual' | 'raw' | 'rel';
const ODD = '#C2410C', EVEN = '#1F5FBF';
const HEIGHTS: [string, number][] = [['낮게', 80], ['보통', 140], ['높게', 220]];
const STITCH: [string, string | null][] = [['Datum 1~20층', '1-20'], ['초반 21~100층', '21-100'], ['중간 40~60 %', '40-60%'], ['전체', null]];
const HEAD = 34; // the bar names / ticks band above the first chart
const SUM_H = 24; // the per-bar slope row

interface Sel { a: number; b: number } // columns [a, b)

function storeNum(k: string, d: number): number { try { const v = Number(localStorage.getItem(k)); return Number.isFinite(v) && v > 0 ? v : d; } catch { return d; } }

export function RollFpRun({ eq, product, rolls, selUid, onBar, focus, onToDatum }: {
  eq: string; product: string | null; rolls: string[]; selUid?: string | null; onBar?: (uid: string) => void; // R11 the matrix's outline
  focus?: { uid: string; nonce: number } | null; onToDatum?: () => void; // D-2: from / to the Datum trend tab
}) {
  const ui = useUI();
  const nav = useAppNav();
  const [value, setValue] = useSessionState<Value>('roll', 'fprun.value', 'actual');
  const [ng, setNg] = useSessionState('roll', 'fprun.ng', true);
  const [stitch, setStitch] = useSessionState<string | null>('roll', 'fprun.stitch', null);
  const [ma, setMaState] = useState(() => storeNum('r2r.roll.fp.ma', 31)); // R5: apart from ④'s setting
  const setMa = (n: number) => { const v = Math.max(5, Math.min(101, n | 1)); setMaState(v); try { localStorage.setItem('r2r.roll.fp.ma', String(v)); } catch { /* not kept */ } };
  const [height, setHeight] = useState(() => storeNum('r2r.roll.fp.h', 140));
  const [common, setCommon] = useSessionState('roll', 'fprun.common', true); // R3: one µm scale for every chart
  const [summary, setSummary] = useSessionState('roll', 'fprun.summary', true); // R10
  const [shown, setShown] = useSessionState<string[] | null>('roll', 'fprun.shown', null); // chart keys "FP1x" (null = all)
  const [zoom, setZoom] = useSessionState<[number, number] | null>('roll', 'fprun.zoom', null);
  const [sel, setSel] = useState<Sel | null>(null);
  const [card, setCard] = useState<{ col: number; x: number; y: number } | null>(null);
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const [W, setW] = useState(900);
  const ro = useRef<ResizeObserver | null>(null);
  const boxRef = useCallback((el: HTMLDivElement | null) => { // the box appears once the data is there
    box.current = el;
    ro.current?.disconnect();
    if (!el) return;
    ro.current = new ResizeObserver(() => setW(Math.max(400, Math.floor(el.clientWidth) - 66)));
    ro.current.observe(el);
  }, []);
  useEffect(() => () => ro.current?.disconnect(), []);
  // the whole run first (thinned to the width), a zoomed window again at full detail
  const [full] = useAsync(() => (rolls.length ? api.fpRun(eq, { product, rolls, value, ng, layers: stitch, ma, max_points: W * 2 }) : Promise.resolve(null)),
    [eq, product, rolls.join(','), value, ng, stitch, ma, W]);
  const [part] = useAsync(() => (zoom && full && zoom[1] - zoom[0] < full.x ? api.fpRun(eq, { product, rolls, value, ng, layers: stitch, ma, max_points: W * 2, x0: zoom[0], x1: zoom[1] }) : Promise.resolve(null)),
    [eq, product, rolls.join(','), value, ng, stitch, ma, W, zoom?.[0], zoom?.[1], full?.x]);
  const d: FpRun | null = (zoom && part) ? part : full;
  const [x0, x1] = d ? d.window : [0, 1];
  const keyOf = (s: FpRunSeries) => `${s.cam}${s.axis}`;
  const charts = useMemo(() => (d ? d.series.filter((s) => !shown || shown.includes(keyOf(s))) : []), [d, shown]);
  const xs = (col: number) => ((col - x0) / Math.max(1, x1 - x0)) * W; // column (joined axis) → px
  const colAt = (px: number) => Math.round(x0 + (px / W) * (x1 - x0));
  const barOf = (col: number) => (d ? d.bars.findIndex((b) => col >= b.i0 && col < b.i1) : -1);
  const colInfo = (col: number) => {
    if (!d) return null;
    const k = Math.floor((col - x0) / d.step);
    return { k, bar: d.layer_of.bar[k], layer: d.layer_of.layer[k], odd: d.layer_of.odd[k] };
  };
  // R3 the µm per pixel shared by the charts (each centred on its own values)
  const span = useMemo(() => {
    let m = 0;
    charts.forEach((s) => { const v = (s.v ?? s.hi ?? []).filter((x): x is number => x != null), w = (s.v ?? s.lo ?? []).filter((x): x is number => x != null);
      if (v.length && w.length) m = Math.max(m, Math.max(...v) - Math.min(...w)); });
    return m * 1.05 || 1;
  }, [charts]);
  const toBar = (b: number, layer: number | null, range?: [number, number]) => {
    const bar = d?.bars[b];
    if (!bar) return;
    const q = new URLSearchParams();
    if (layer != null) q.set('layer', String(layer));
    if (range) q.set('range', `${range[0]}-${range[1]}`);
    nav(`${barHref(bar.uid)}${q.size ? `?${q}` : ''}`);
  };
  const applied = useRef<number | null>(null);
  useEffect(() => { if (focus) { setStitch('1-20'); setSel(null); } }, [focus?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {  // D-2: once the 1~20층 run is there, the focused bar in view (± 2 bars)
    if (!focus || !full || stitch !== '1-20' || full.layers !== '1-20' || applied.current === focus.nonce) return; // the 1~20층 answer, not the previous one
    const i = full.bars.findIndex((b) => b.uid === focus.uid);
    if (i < 0) return;
    applied.current = focus.nonce;
    const a = full.bars[Math.max(0, i - 2)].i0, b = full.bars[Math.min(full.bars.length - 1, i + 2)].i1;
    setZoom(b - a < full.x ? [a, b] : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce, full, stitch]);
  useEffect(() => {  // Esc: the selection and the card go
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSel(null); setCard(null); } };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  useEffect(() => {  // R11 a bar picked in the matrix: a zoomed chart moves to it
    if (!zoom || !full || !selUid) return;
    const b = full.bars.find((x) => x.uid === selUid);
    if (!b || (b.i0 >= zoom[0] && b.i1 <= zoom[1])) return;
    const w = zoom[1] - zoom[0];
    setZoom([Math.max(0, Math.min(full.x - w, b.i0)), Math.min(full.x, Math.max(0, Math.min(full.x - w, b.i0)) + w)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selUid, full]);
  useEffect(() => {  // ← → a bar at a time (zoomed)
    if (!zoom || !d) return;
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const b = barOf(Math.round((zoom[0] + zoom[1]) / 2)), nb = d.bars[b + (e.key === 'ArrowRight' ? 1 : -1)];
      if (nb) { const w = zoom[1] - zoom[0]; setZoom([nb.i0, nb.i0 + w]); e.preventDefault(); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
  const bundle = (k: 'all' | 'x' | 'y' | 'corner' | 'none') => {
    if (!d) return;
    const corner = new Set(d.series.map((s) => s.cam).filter((c, i, a) => a.indexOf(c) === i).slice(0, 4));
    setShown(k === 'all' ? null : k === 'none' ? [] : d.series.filter((s) => (k === 'x' ? s.axis === 'x' : k === 'y' ? s.axis === 'y' : corner.has(s.cam))).map(keyOf));
  };
  const selBar = sel ? [barOf(sel.a), barOf(Math.max(sel.a, sel.b - 1))] : null;
  const layerOfCol = (c: number) => colInfo(c)?.layer ?? null;
  if (!rolls.length) return <div className="empty small">③ 매트릭스에서 롤을 고르세요 (행 머리글 클릭)</div>;
  if (!d) return <LoadState err={null} label="롤 FP 연속 차트를 불러오는 중…" compact />;
  return (
    <div className="fprun" ref={boxRef} data-testid="fprun" data-step={d.step} data-x={d.x} data-window={`${x0}-${x1}`}>
      <div className="row small fprun-tools" style={{ gap: 6, flexWrap: 'wrap' }}>
        <span className="seg" role="group" aria-label="값 종류">
          {([['actual', '실제 좌표'], ['raw', 'DB 원값'], ['rel', 'Datum 상대']] as const).map(([k, l]) => (
            <button key={k} type="button" className={value === k ? 'on' : ''} data-testid={`fprun-value-${k}`} onClick={() => setValue(k)}>{l}</button>))}
        </span>
        <label className="row" style={{ gap: 3 }}><input type="checkbox" data-testid="fprun-ng" checked={ng} onChange={(e) => setNg(e.target.checked)} /> NG 포함</label>
        <label className="row" style={{ gap: 3 }} title="bar 마다·홀짝 따로, bar 경계를 넘지 않음 (5~101)">이동평균
          <input type="number" className="input sm" style={{ width: 52 }} min={5} max={101} step={2} value={ma} data-testid="fprun-ma" onChange={(e) => setMa(Number(e.target.value))} />층</label>
        <span className="seg" role="group" aria-label="높이">
          {HEIGHTS.map(([l, h]) => <button key={h} type="button" className={height === h ? 'on' : ''} onClick={() => { setHeight(h); try { localStorage.setItem('r2r.roll.fp.h', String(h)); } catch { /* not kept */ } }}>{l}</button>)}
        </span>
        <label className="row" style={{ gap: 3 }} title="모든 차트의 세로 1칸 = 같은 µm (가운데는 차트마다)"><input type="checkbox" checked={common} onChange={(e) => setCommon(e.target.checked)} /> 눈금 폭 공통</label>
        <label className="row" style={{ gap: 3 }}><input type="checkbox" checked={summary} onChange={(e) => setSummary(e.target.checked)} /> bar 별 기울기 줄</label>
        <span className="muted">이어 보기</span>
        {STITCH.map(([l, s]) => <button key={l} type="button" className={`btn sm${stitch === s ? ' primary' : ''}`} data-testid="fprun-stitch" onClick={() => { setStitch(s); setZoom(null); }}>{l}</button>)}
        <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} data-testid="fprun-png" onClick={() => exportPng(box.current, eq)}>PNG</button>
        <a className="btn sm" style={{ textDecoration: 'none' }} data-testid="fprun-xlsx" href={api.fpRunXlsxUrl(eq, { product, rolls, value, ng, layers: stitch, ma })} download>xlsx</a>
      </div>
      <div className="row small" style={{ gap: 4, flexWrap: 'wrap' }}>
        {(['all', 'x', 'y', 'corner', 'none'] as const).map((k) => (
          <button key={k} type="button" className="btn sm" data-testid={`fprun-bundle-${k}`} onClick={() => bundle(k)}>{{ all: '모두', x: 'X만', y: 'Y만', corner: '모서리만', none: '없음' }[k]}</button>))}
        {d.series.map((s) => {
          const on = !shown || shown.includes(keyOf(s));
          return <button key={keyOf(s)} type="button" className={`chip${on ? ' on' : ''}`} data-testid="fprun-chip" data-on={on ? 1 : 0}
            onClick={() => setShown(on ? (shown ?? d.series.map(keyOf)).filter((k) => k !== keyOf(s)) : [...(shown ?? []), keyOf(s)])}>{s.cam} {s.axis.toUpperCase()}</button>;
        })}
      </div>
      <div className="row small" style={{ gap: 6, minHeight: 22 }}>  {/* the state chips */}
        {zoom && <span className="chip accent" data-testid="fprun-chip-zoom">확대: {d.bars[barOf(zoom[0])]?.label ?? ''}~{d.bars[barOf(Math.max(zoom[0], zoom[1] - 1))]?.label ?? ''} <button type="button" className="btn sm" onClick={() => setZoom(null)}>✕</button></span>}
        {sel && <span className="chip accent" data-testid="fprun-chip-sel">선택: {d.bars[selBar![0]]?.label} · {layerOfCol(sel.a)}~{layerOfCol(sel.b - 1)}층 <button type="button" className="btn sm" onClick={() => setSel(null)}>✕</button></span>}
        {stitch === '1-20' && onToDatum && <button type="button" className="btn sm" data-testid="fprun-to-datum" onClick={onToDatum}>Datum 추세에서 보기</button>}
        {stitch && <span className="chip accent" data-testid="fprun-chip-stitch">이어 보기: {stitch.endsWith('%') ? stitch : `${stitch}층`} <button type="button" className="btn sm" onClick={() => setStitch(null)}>✕</button></span>}
        {d.hidden_ng > 0 && <button type="button" className="chip" data-testid="fprun-hidden-ng" onClick={() => setNg(true)}>NG {d.hidden_ng}개 숨김</button>}
        {d.missing_range > 0 && <span className="chip warn">범위 없음 {d.missing_range}개</span>}
        <span className="muted" data-testid="fprun-info">{hoverCol != null ? info(d, hoverCol, colInfo) : '끌기 = 범위 선택 · Shift+끌기 = 확대 · 휠 = 확대 · 두 번 클릭 = 전체 · ← → bar 이동'}</span>
      </div>
      <div style={{ position: 'relative' }}>
        <Head d={d} W={W} xs={xs} selUid={selUid ?? null} />
        {charts.map((s) => (
          <Chart key={keyOf(s)} s={s} d={d} W={W} H={height} xs={xs} colAt={colAt} common={common ? span : null} parity={ui.parity}
            hoverCol={hoverCol} setHoverCol={setHoverCol} sel={sel} summary={summary}
            onSelect={(a, b, shift) => { if (shift) { setZoom([a, b]); setSel(null); } else { setSel({ a, b }); } }}
            onWheel={(c, f) => { const a0 = zoom?.[0] ?? 0, a1 = zoom?.[1] ?? d.x, w = Math.max(20, (a1 - a0) * f); const a = Math.max(0, Math.round(c - (c - a0) * (w / (a1 - a0)))); setZoom(w >= d.x ? null : [a, Math.min(d.x, Math.round(a + w))]); }}
            onReset={() => setZoom(null)}
            onPoint={(col, x, y, dbl) => { const ci = colInfo(col); if (!ci) return; if (dbl) toBar(ci.bar, ci.layer); else { setCard({ col, x, y }); const u = d.bars[ci.bar]?.uid; if (u) onBar?.(u); } }} />
        ))}
        {sel && selBar && (  // R7 the balloon
          <div className="fprun-balloon panel" data-testid="fprun-balloon" style={{ left: Math.min(W - 260, Math.max(0, xs(sel.b))), top: HEAD + 8 }}>
            <div className="small"><b>{d.bars[selBar[0]]?.label}{selBar[1] !== selBar[0] ? ` ~ ${d.bars[selBar[1]]?.label}` : ''}</b> · {layerOfCol(sel.a)}~{layerOfCol(sel.b - 1)}층 선택</div>
            <div className="row" style={{ gap: 4 }}>
              <button type="button" className="btn sm" data-testid="fprun-open" onClick={() => { const l0 = layerOfCol(sel.a), l1 = layerOfCol(sel.b - 1); toBar(selBar[0], l0 != null && l1 != null ? Math.round((l0 + l1) / 2) : null, l0 != null && l1 != null && selBar[0] === selBar[1] ? [l0, l1] : undefined); }}>
                {selBar[0] === selBar[1] ? 'Bar 보기에서 열기' : '첫 bar 를 Bar 보기에서 열기'}</button>
              <button type="button" className="btn sm" data-testid="fprun-zoom" onClick={() => { setZoom([sel.a, sel.b]); setSel(null); }}>확대</button>
              {selBar[0] === selBar[1] && <button type="button" className="btn sm" data-testid="fprun-stitch-sel" onClick={() => { setStitch(`${layerOfCol(sel.a)}-${layerOfCol(sel.b - 1)}`); setZoom(null); setSel(null); }}>모든 bar 에서 이 구간 이어 보기</button>}
              <button type="button" className="btn sm" aria-label="선택 해제" onClick={() => setSel(null)}>✕</button>
            </div>
          </div>
        )}
        {card && (() => {  // R9 a click: the point's card
          const ci = colInfo(card.col);
          const bar = ci ? d.bars[ci.bar] : null;
          if (!ci || !bar) return null;
          return (
            <div className="fprun-card panel small" data-testid="fprun-card" style={{ left: Math.min(W - 220, card.x + 8), top: card.y + 8 }}>
              <div><b>{bar.label}</b> · {ci.layer}층 ({ci.odd ? '홀' : '짝'}){bar.ng ? ' · NG' : ''}</div>
              <div className="row" style={{ gap: 4 }}>
                <button type="button" className="btn sm" data-testid="fprun-card-open" onClick={() => toBar(ci.bar, ci.layer)}>Bar 보기에서 열기</button>
                <button type="button" className="btn sm" aria-label="닫기" onClick={() => setCard(null)}>✕</button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}

function info(d: FpRun, col: number, colInfo: (c: number) => { bar: number; layer: number; odd: boolean } | null) {
  const ci = colInfo(col);
  if (!ci) return '';
  const b = d.bars[ci.bar];
  return `${b?.label ?? ''} · ${ci.layer}층 (${ci.odd ? '홀' : '짝'})${b?.ng ? ' · NG' : ''}${b?.restart ? ' · 재시작 ↻' : ''}`;
}

function Head({ d, W, xs, selUid }: { d: FpRun; W: number; xs: (c: number) => number; selUid: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const r = window.devicePixelRatio || 1;
    c.width = W * r; c.height = HEAD * r; c.style.width = `${W}px`; c.style.height = `${HEAD}px`;
    const ctx = c.getContext('2d')!;
    ctx.scale(r, r);
    ctx.font = '10px system-ui';
    ctx.textBaseline = 'top';
    let last = -1e9;
    d.bars.forEach((b) => {
      const x = xs(b.i0);
      if (x > W || xs(b.i1) < 0) return;
      if (b.uid === selUid) { ctx.fillStyle = 'rgba(31,95,191,0.18)'; ctx.fillRect(x, 0, xs(b.i1) - x, HEAD); }
      ctx.fillStyle = '#5B6470';
      ctx.fillRect(x, 20, 1, HEAD - 20);
      const label = `${b.label}${b.ng ? ' NG' : ''}${b.restart ? ' ↻' : ''}`;
      if (x - last > ctx.measureText(label).width + 6) { ctx.fillStyle = b.ng ? '#B45309' : '#1C1F24'; ctx.fillText(label, x + 2, 2); last = x; }
      if (b.gap_before_min) { ctx.fillStyle = '#7A4FD0'; ctx.fillText(`⏸ ${Math.round(b.gap_before_min)}분`, x + 2, 12); }
    });
  }, [d, W, xs, selUid]);
  return <canvas ref={ref} className="fprun-head" data-testid="fprun-head" />;
}

function Chart({ s, d, W, H, xs, colAt, common, parity, hoverCol, setHoverCol, sel, summary, onSelect, onWheel, onReset, onPoint }: {
  s: FpRunSeries; d: FpRun; W: number; H: number; xs: (c: number) => number; colAt: (px: number) => number; common: number | null;
  parity: string; hoverCol: number | null; setHoverCol: (c: number | null) => void; sel: Sel | null; summary: boolean;
  onSelect: (a: number, b: number, shift: boolean) => void; onWheel: (col: number, f: number) => void; onReset: () => void;
  onPoint: (col: number, x: number, y: number, dbl: boolean) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [drag, setDrag] = useState<{ a: number; b: number; shift: boolean } | null>(null);
  const x0 = d.window[0];
  const step = d.step;
  const n = (s.v ?? s.lo ?? []).length;
  const colOf = (k: number) => x0 + k * step;
  const [lo, hi] = useMemo(() => {
    const a = (s.v ?? s.lo ?? []).filter((x): x is number => x != null), b = (s.v ?? s.hi ?? []).filter((x): x is number => x != null);
    if (!a.length) return [-1, 1];
    const mn = Math.min(...a), mx = Math.max(...b);
    if (common) { const c = (mn + mx) / 2; return [c - common / 2, c + common / 2]; }
    const p = (mx - mn) * 0.05 || 1;
    return [mn - p, mx + p];
  }, [s, common]);
  const ys = useCallback((v: number) => 4 + (1 - (v - lo) / (hi - lo)) * (H - 8), [lo, hi, H]);
  const draw = useCallback(() => {
    const c = ref.current;
    if (!c) return;
    const r = window.devicePixelRatio || 1;
    const TH = H + (summary ? SUM_H : 0);
    c.width = W * r; c.height = TH * r; c.style.width = `${W}px`; c.style.height = `${TH}px`;
    const ctx = c.getContext('2d')!;
    ctx.scale(r, r);
    ctx.clearRect(0, 0, W, TH);
    // NG bars faint, separators
    d.bars.forEach((b) => {
      const a = xs(b.i0), e = xs(b.i1);
      if (e < 0 || a > W) return;
      if (b.ng) { ctx.fillStyle = 'rgba(180,83,9,0.07)'; ctx.fillRect(a, 0, e - a, H); }
      ctx.fillStyle = '#D5DAE1'; ctx.fillRect(a, 0, 1, H);
    });
    // Datum per bar (dashed, ± SD band)
    s.datum.forEach((dd) => {
      const b = d.bars[dd.bar];
      if (!b) return;
      const a = Math.max(0, xs(b.i0)), e = Math.min(W, xs(b.i1));
      if (e <= a) return;
      (['odd', 'even'] as const).forEach((p) => {
        const v = dd[p];
        if (v == null || (parity === 'odd' && p === 'even') || (parity === 'even' && p === 'odd')) return;
        if (dd.sd) { ctx.fillStyle = p === 'odd' ? 'rgba(194,65,12,0.08)' : 'rgba(31,95,191,0.08)'; ctx.fillRect(a, ys(v + dd.sd), e - a, ys(v - dd.sd) - ys(v + dd.sd)); }
        ctx.strokeStyle = p === 'odd' ? ODD : EVEN; ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(a, ys(v)); ctx.lineTo(e, ys(v)); ctx.stroke(); ctx.setLineDash([]);
      });
    });
    // raw: thin grey (min / max columns when thinned)
    ctx.strokeStyle = '#B8BEC7'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const x = xs(colOf(k));
      if (s.v) { const v = s.v[k]; if (v == null) continue; ctx.moveTo(x, ys(v) - 0.5); ctx.lineTo(x, ys(v) + 0.5); }
      else { const a = s.lo![k], b = s.hi![k]; if (a == null || b == null) continue; ctx.moveTo(x, ys(b)); ctx.lineTo(x, ys(a) + 0.5); }
    }
    ctx.stroke();
    // the moving average per parity (never across a bar: the server cut it)
    (['odd', 'even'] as const).forEach((p) => {
      if ((parity === 'odd' && p === 'even') || (parity === 'even' && p === 'odd')) return;
      ctx.strokeStyle = p === 'odd' ? ODD : EVEN; ctx.lineWidth = 1.8;
      ctx.beginPath();
      let pen = false, lastBar = -1;
      for (let k = 0; k < n; k++) {
        const isOdd = d.layer_of.odd[k], v = s.ma[k], bar = d.layer_of.bar[k];
        if ((p === 'odd') !== isOdd && step === 1) continue;
        if (v == null || bar !== lastBar) { pen = false; lastBar = bar; if (v == null) continue; }
        const x = xs(colOf(k)), y = ys(v);
        if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        pen = true;
      }
      ctx.stroke();
    });
    // selection / drag / crosshair
    const sh = (a: number, b: number, col: string) => { ctx.fillStyle = col; ctx.fillRect(xs(a), 0, Math.max(1, xs(b) - xs(a)), H); };
    if (sel) sh(sel.a, sel.b, 'rgba(31,95,191,0.12)');
    if (drag) sh(Math.min(drag.a, drag.b), Math.max(drag.a, drag.b), drag.shift ? 'rgba(122,79,208,0.15)' : 'rgba(31,95,191,0.15)');
    if (hoverCol != null) { ctx.fillStyle = '#1C1F24'; ctx.fillRect(xs(hoverCol), 0, 1, H); }
    // R10 the per-bar slope row
    if (summary) {
      const vals = s.slope.map((x) => x.slope_um_per_100 ?? 0), m = Math.max(1e-6, ...vals.map(Math.abs));
      s.slope.forEach((x) => {
        const b = d.bars[x.bar];
        if (!b || x.slope_um_per_100 == null) return;
        const a = xs(b.i0), e = xs(b.i1), mid = H + SUM_H / 2, h = (x.slope_um_per_100 / m) * (SUM_H / 2 - 2);
        ctx.fillStyle = x.slope_um_per_100 >= 0 ? '#C2410C' : '#1F5FBF';
        ctx.fillRect(a + 1, Math.min(mid, mid - h), Math.max(1, e - a - 2), Math.abs(h));
      });
      ctx.fillStyle = '#E5E7EB'; ctx.fillRect(0, H, W, 1);
    }
  }, [W, H, s, d, xs, ys, n, step, parity, sel, drag, hoverCol, summary]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { draw(); }, [draw]);
  const px = (e: React.MouseEvent) => { const r = ref.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  return (
    <div className="fprun-chart" data-testid="fprun-chart" data-key={`${s.cam}${s.axis}`}>
      <div className="fprun-label small"><b>{s.cam} {s.axis === 'x' ? 'X · MD' : 'Y · CD'}</b><span className="muted"> {fmt(lo, 1)}…{fmt(hi, 1)} µm</span></div>
      <canvas ref={ref} style={{ cursor: 'crosshair', touchAction: 'none' }}
        onMouseDown={(e) => { const [x] = px(e); const c = colAt(x); setDrag({ a: c, b: c, shift: e.shiftKey }); }}
        onMouseMove={(e) => { const [x] = px(e); const c = colAt(x); setHoverCol(c); if (drag) setDrag({ ...drag, b: c }); }}
        onMouseLeave={() => setHoverCol(null)}
        onMouseUp={(e) => {
          const [x, y] = px(e);
          if (drag && Math.abs(xs(drag.b) - xs(drag.a)) > 5) onSelect(Math.min(drag.a, drag.b), Math.max(drag.a, drag.b) + 1, drag.shift);
          else onPoint(colAt(x), x, y, false);
          setDrag(null);
        }}
        onDoubleClick={(e) => { const [x, y] = px(e); if (y > H) { onReset(); return; } onPoint(colAt(x), x, y, true); }}
        onWheel={(e) => { const [x] = px(e); onWheel(colAt(x), e.deltaY > 0 ? 1.3 : 0.75); }}
        onContextMenu={(e) => { e.preventDefault(); onReset(); }} />
    </div>
  );
}

function exportPng(root: HTMLElement | null, eq: string) {
  if (!root) return;
  const cs = [...root.querySelectorAll('canvas')] as HTMLCanvasElement[];
  const w = Math.max(...cs.map((c) => c.width)), h = cs.reduce((a, c) => a + c.height, 0);
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  let y = 0;
  cs.forEach((c) => { ctx.drawImage(c, 0, y); y += c.height; });
  const a = document.createElement('a'); a.download = `FP_run_${eq}.png`; a.href = out.toDataURL('image/png'); a.click();
}
