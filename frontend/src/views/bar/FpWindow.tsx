// W FP 차트 창 (PLAN bar 3.2 · 3.3 · 3.4 · 3.6 · 3.7 · 3.9): a floating window per camera with its X · MD and Y · CD charts
// (FpChart) — moved by its title, sized from its lower right corner (≥ 280 × 220), closed by ✕ or Esc, brought to the
// front when clicked, kept inside the browser; its place remembered per camera; placed by the camera's corner when
// opened ([정렬] places them again); 📌 keeps it on the bar it shows; the value kind follows the coordinate setting
// with "DB 원값" added; the layer range linked with the 3D (🔗); PNG and xlsx export. [표시 ▾] (W6 · W7): the value
// axis [자동 | X·Y 공통 | 열린 창 공통] and overlays — the other cameras faint, the part the layer components explain
// (이동 + 간격 + 회전 + 전단, corners) and this camera's trend segment lines. The numbers:
// GET /bars/u/{uid}/fp-series (that bar's rows only), /segments?cams=true for the segment lines.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, type BarDetail } from '../../api';
import { store as keep } from '../../lib/browserStore';
import { cornerXi, part } from '../../lib/components';
import { cornerArms } from '../../lib/geometry';
import { useAsync } from '../../hooks';
import { fmt } from '../../lib/format';
import { autoRect, clampRect, closeFp, front, loadRect, pinFp, type Rect, saveRect } from '../../lib/fpWindows';
import { type FpWin, useUI } from '../../store';
import { FpChart, type FpTrack } from './FpChart';

type Kind = 'coord' | 'raw';
const FLAG = ['', ' · 측정 의심(정리됨)', ' · 값 없음(OFF 추정)'];

function valueOf(coord: string, kind: Kind): 'rel' | 'actual' | 'both' | 'raw' {
  if (kind === 'raw') return 'raw';
  return coord === 'abs' ? 'actual' : coord === 'both' ? 'both' : 'rel';
}

export function FpWindows({ detail }: { detail: BarDetail }) {
  const wins = useUI((s) => s.fpOpen);
  return <>{wins.map((w) => <FpWindow key={`${w.cam}~${w.pin?.uid ?? ''}`} win={w} detail={detail} n={wins.length} />)}</>;
}

const FP_MA = 21; // the window's moving average when ④'s is off (layers)

function FpWindow({ win, detail, n }: { win: FpWin; detail: BarDetail; n: number }) {
  const ui = useUI();
  const uid = win.pin?.uid ?? detail.uid;
  const [kind, setKind] = useState<Kind>('coord');
  const value = valueOf(ui.coord, kind);
  const [s, err] = useAsync(() => api.fpSeries(uid, value), [uid, value]);
  const cam = s?.cams.find((c) => c.cam === win.cam) ?? null;
  const box = useRef<HTMLDivElement>(null);
  const arrange = useUI((x) => x.fpArrange);
  const [rect, setRect] = useState<Rect>(() => loadRect(win.cam) ?? { x: 80, y: 120, w: 420, h: 360 });
  useLayoutEffect(() => {  // W2 automatic place (unless moved by the viewer)
    if (loadRect(win.cam)) return;
    // over the 3D (fix 1): never on the right panel (MARGIN · GRADE · index cards)
    const area = (document.querySelector('[data-testid="bar-3d"]') as HTMLElement | null)?.getBoundingClientRect()
      ?? (document.querySelector('main.main') as HTMLElement | null)?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
    const pt = detail.cams?.points.find((p) => p.channel === win.cam);
    setRect(clampRect(autoRect(pt?.corner ?? 'mid', n, area, pt?.design_xy?.[0] ?? 0)));
  }, [n, arrange]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {  // kept inside when the browser gets smaller
    const onR = () => setRect((r) => clampRect(r));
    window.addEventListener('resize', onR);
    return () => window.removeEventListener('resize', onR);
  }, []);
  const moveBy = (mode: 'move' | 'size') => (e: React.PointerEvent) => {
    e.preventDefault();
    front(win.cam, win.pin?.uid ?? null);
    const s0 = { ...rect }, x0 = e.clientX, y0 = e.clientY;
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      setRect(clampRect(mode === 'move' ? { ...s0, x: s0.x + dx, y: s0.y + dy } : { ...s0, w: s0.w + dx, h: s0.h + dy }));
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      setRect((r) => { saveRect(win.cam, { ...r, moved: true }); return r; });
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  };
  // W7 the layer range: linked (🔗, default) with the 3D range mode, or this window's own
  const [linked, setLinked] = useState(true);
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
  const odd = (s?.parity ?? []).map((p) => p === 1);
  const xscale = useUI((x) => x.fpXScale);
  const spans = useUI((x) => x.fpSpans);
  const ov = useUI((x) => x.fpOverlays);
  const [segs] = useAsync(() => (ov.segs ? api.camSegments(uid).catch(() => null) : Promise.resolve(null)), [uid, ov.segs]);
  const relLike = value === 'rel' || value === 'both' || value === 'actual';
  const overlays = (axis: 'x' | 'y'): FpTrack[] => {  // W6
    if (!s || !cam || value === 'raw') return [];
    const out: FpTrack[] = [];
    const a = axis === 'x' ? 0 : 1;
    const base = (i: number) => (value === 'actual' ? (s.parity[i] === 1 ? cam.datum.odd[a] : cam.datum.even[a]) ?? 0 : 0);
    if (ov.others) s.cams.filter((c) => c.cam !== win.cam).forEach((c) => out.push({
      v: (value === 'actual' ? (axis === 'x' ? c.ax : c.ay) : (axis === 'x' ? c.dx : c.dy)) ?? [], overlay: true, faint: true, color: '#B8BEC7', label: `${c.cam} (다른 카메라)` }));
    const ci = (detail.nominal.corners ?? []).findIndex((c) => c.channel === win.cam);
    if (ov.comp && ci >= 0 && relLike) {
      const L = detail.layers, xi = cornerXi(cornerArms(detail.nominal)), at = new Map(L.layer_idx.map((l, k) => [l, k]));
      out.push({ v: z.map((l, i) => { const k = at.get(l); if (k == null) return null;
        const v = (['translation', 'scale', 'rotation', 'shear'] as const).reduce((acc, c) => acc + part(L, xi, c, ci, k)[a], 0);
        return Number.isFinite(v) ? v + base(i) : null; }), overlay: true, both: true, dash: '5 3', color: '#7A4FD0', label: '층 성분으로 설명되는 부분 (이동+간격+회전+전단) — 나머지 = 국부' });
    }
    if (ov.segs && segs && relLike) {
      const v: (number | null)[] = z.map(() => null);
      segs.cam_segments.filter((g) => g.cam === win.cam && g.axis === (axis === 'x' ? 'dx' : 'dy') && g.k_start != null && g.fit_start != null).forEach((g) => {
        z.forEach((l, i) => { if (l >= g.k_start! && l <= g.k_end!) v[i] = g.fit_start! + (g.fit_end! - g.fit_start!) * ((l - g.k_start!) / Math.max(1, g.k_end! - g.k_start!)) + base(i); });
      });
      out.push({ v, overlay: true, both: true, dash: '2 2', color: '#1C1F24', label: '이 카메라의 추세 구간 적합선' });
    }
    return out;
  };
  const tracks = (axis: 'x' | 'y'): FpTrack[] => [...baseTracks(axis), ...overlays(axis)];
  const baseTracks = (axis: 'x' | 'y'): FpTrack[] => {
    if (!cam) return [];
    const d = axis === 'x' ? cam.dx : cam.dy, a = axis === 'x' ? cam.ax : cam.ay, r = axis === 'x' ? cam.raw_dx : cam.raw_dy;
    if (value === 'rel') return [{ v: d ?? [], label: 'Datum 상대' }];
    if (value === 'actual') return [{ v: a ?? [], label: '실제' }];
    if (value === 'both') return [{ v: a ?? [], alt: true, faint: true, label: '실제' }, { v: d ?? [], label: 'Datum 상대' }];
    return [{ v: a ?? [], label: '실제(정리)' }, { v: r ?? [], hollow: true, label: 'DB 원값' }];
  };
  const datumOf = (axis: 0 | 1) => (!cam ? null : value === 'rel' || value === 'both' ? { odd: 0, even: 0 }
    : { odd: cam.datum.odd[axis], even: cam.datum.even[axis] });
  const info = (axis: 'x' | 'y') => (i: number) => {
    if (!s || !cam) return '';
    const t = baseTracks(axis).filter((x) => !x.alt);
    const v = t[t.length > 1 && value === 'raw' ? 1 : 0]?.v[i];
    const g = s.grade?.[i];
    return `${z[i]}층 · ${fmt(v ?? NaN, 2)} µm${s.time?.[i] ? ` · ${s.time[i]!.slice(5, 19)}` : ''}${g ? ` · 등급 ${'ABCDE'[Number(g) - 1] ?? g}` : ''}${FLAG[cam.flag[i]] ?? ''}`;
  };
  const exportPng = () => {
    const el = box.current;
    if (!el) return;
    const svgs = [...el.querySelectorAll('.fp-chart svg')] as SVGSVGElement[];
    const w = svgs.reduce((a, x) => a + x.width.baseVal.value, 0), h = Math.max(...svgs.map((x) => x.height.baseVal.value));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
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
  const spanOf = (axis: 'x' | 'y') => {
    let lo = Infinity, hi = -Infinity;
    baseTracks(axis).filter((t) => !t.alt).forEach((t) => t.v.forEach((v, i) => { if (v != null && z[i] >= range[0] && z[i] <= range[1]) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }));
    return Number.isFinite(lo) ? (hi - lo) * 1.12 || 1 : 0;
  };
  const sx = spanOf('x'), sy = spanOf('y');
  const key = `${win.cam}~${win.pin?.uid ?? ''}`;
  useEffect(() => {
    const m = Math.max(sx, sy);
    const cur = useUI.getState().fpSpans;
    if (m > 0 && Math.abs((cur[key] ?? 0) - m) > 1e-9) ui.set({ fpSpans: { ...cur, [key]: m } });
  }, [sx, sy, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { const cur = { ...useUI.getState().fpSpans }; delete cur[key]; useUI.getState().set({ fpSpans: cur }); }, [key]);
  const xSpan = useMemo(() => (xscale === 'xy' ? Math.max(sx, sy) || undefined : xscale === 'all' ? Math.max(0, ...Object.values(spans)) || undefined : undefined),
    [xscale, sx, sy, spans]);
  const setOv = (k: 'others' | 'comp' | 'segs', v: boolean) => { const n = { ...ov, [k]: v }; keep('ui.fpOverlays', JSON.stringify(n)); ui.set({ fpOverlays: n }); };
  const cw = Math.floor((rect.w - 24) / 2), ch = rect.h - 84;
  return (
    <div ref={box} className="fp-win panel" data-testid="fp-window" data-cam={win.cam} data-pinned={win.pin ? 1 : 0} tabIndex={0}
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, zIndex: 50 + win.z }}
      onPointerDown={() => front(win.cam, win.pin?.uid ?? null)}
      onKeyDown={(e) => { if (e.key === 'Escape') closeFp(win.cam, win.pin?.uid ?? null); }}>
      <div className="fp-title row" onPointerDown={moveBy('move')} data-testid="fp-title">
        <b>{win.cam}</b>{cam && <span className="muted small">({cam.pos})</span>}
        <span className="small">{win.pin ? `📌 ${win.pin.label}` : detail.label}</span>
        <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} aria-label="창 닫기" data-testid="fp-close"
          onPointerDown={(e) => e.stopPropagation()} onClick={() => closeFp(win.cam, win.pin?.uid ?? null)}>✕</button>
      </div>
      <div className="row small fp-tools">
          <select className="select sm" value={kind} onChange={(e) => setKind(e.target.value as Kind)} title="값 종류 (W4)" data-testid="fp-kind">
            <option value="coord">{ui.coord === 'abs' ? '실제 좌표' : ui.coord === 'both' ? '실제 + 상대' : 'Datum 상대'}</option>
            <option value="raw">DB 원값</option>
          </select>
          <button type="button" className={`btn sm${linked ? ' primary' : ''}`} title="층 범위를 3D 와 함께 (W7)" data-testid="fp-link" onClick={() => setLinked(!linked)}>🔗</button>
          <button type="button" className={`btn sm${win.pin ? ' primary' : ''}`} title="이 bar 로 고정 (다른 bar 로 넘어가도 남음)" data-testid="fp-pin"
            onClick={() => pinFp(win.cam, win.pin ? null : { uid: detail.uid, label: detail.label })}>📌</button>
          <button type="button" className="btn sm" title="그림 (PNG)" data-testid="fp-png" onClick={exportPng}>PNG</button>
          <a className="btn sm" title="값 (xlsx)" data-testid="fp-xlsx" href={api.fpXlsxUrl(uid)} download>xlsx</a>
          <details className="menu fp-show" data-testid="fp-show" onPointerDown={(e) => e.stopPropagation()}>
            <summary className="btn sm">표시 ▾</summary>
            <div className="menu-pop">
              <label className="row small" style={{ gap: 4 }}>가로 눈금
                <select className="select sm" value={xscale} data-testid="fp-xscale" onChange={(e) => { const v = e.target.value as 'auto' | 'xy' | 'all'; keep('ui.fpXScale', v); ui.set({ fpXScale: v }); }}>
                  <option value="auto">자동</option><option value="xy">X·Y 공통</option><option value="all">열린 창 공통</option>
                </select></label>
              <label className="row small" style={{ gap: 4 }}><input type="checkbox" data-testid="fp-ov-others" checked={ov.others} onChange={(e) => setOv('others', e.target.checked)} /> 다른 카메라 (옅게)</label>
              <label className="row small" style={{ gap: 4 }} title="모서리 카메라만 — 층 분해의 적합값, 실제와의 차이 = 국부"><input type="checkbox" data-testid="fp-ov-comp" checked={ov.comp} onChange={(e) => setOv('comp', e.target.checked)} /> 층 성분으로 설명되는 부분</label>
              <label className="row small" style={{ gap: 4 }}><input type="checkbox" data-testid="fp-ov-segs" checked={ov.segs} onChange={(e) => setOv('segs', e.target.checked)} /> 추세 구간 적합선</label>
              <span className="seg" role="group" aria-label="값 표시">
                {(['dot', 'line'] as const).map((m) => <button key={m} type="button" className={ui.fpMark === m ? 'on' : ''} data-testid={`fp-mark-${m}`}
                  onClick={() => { keep('ui.fpMark', m === 'dot' ? null : m); ui.set({ fpMark: m }); }}>{m === 'dot' ? '점' : '선'}</button>)}
              </span>
              <span className="small muted">점(또는 1 px 선) + 이동평균 {ui.ma || FP_MA}층 · Shift+끌기 = 값 확대 · 두 번 클릭 = 처음으로</span>
            </div>
          </details>
      </div>
      {err && <div className="small warn-txt">{err}</div>}
      {s && cam && (
        <div className="row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
          {(['x', 'y'] as const).map((axis, k) => (
            <FpChart key={axis} testid={`fp-chart-${axis}`} title={axis === 'x' ? `X · MD (${win.cam}_DX)` : `Y · CD (${win.cam}_DY)`}
              z={z} odd={odd} tracks={tracks(axis)} datum={datumOf(k as 0 | 1)} limits={cam.limits?.[axis] ?? null}
              parity={ui.parity} ghost={ui.ghost} selected={selIdx >= 0 ? selIdx : null} range={range} maWin={ui.ma || FP_MA}
              onPick={pick} onRange={onRange} width={cw} height={ch} info={info(axis)} xSpan={xSpan} mark={ui.fpMark} zero={value === 'rel' || value === 'both'} />
          ))}
        </div>
      )}
      <div className="fp-resize" onPointerDown={moveBy('size')} data-testid="fp-resize" />
    </div>
  );
}

