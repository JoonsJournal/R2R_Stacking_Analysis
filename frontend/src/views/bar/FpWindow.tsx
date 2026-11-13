// W FP 차트 창 (PLAN bar 3.2 · 3.3 · 3.4 · 3.6 · 3.7 · 3.9): a floating window per camera with its X · MD and Y · CD charts
// (FpChart) — moved by its title, sized from its lower right corner (≥ 280 × 220), closed by ✕ or Esc, brought to the
// front when clicked, kept inside the browser; its place remembered per camera; placed by the camera's corner when
// opened ([정렬] places them again); 📌 keeps it on the bar it shows; the value kind follows the coordinate setting
// with "DB 원값" added; the layer range linked with the 3D (🔗); PNG and xlsx export. The numbers:
// GET /bars/u/{uid}/fp-series (that bar's rows only).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api, type BarDetail } from '../../api';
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
    const area = (document.querySelector('main.main') as HTMLElement | null)?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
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
  const tracks = (axis: 'x' | 'y'): FpTrack[] => {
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
    const t = tracks(axis).filter((x) => !x.alt);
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
      </div>
      {err && <div className="small warn-txt">{err}</div>}
      {s && cam && (
        <div className="row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
          {(['x', 'y'] as const).map((axis, k) => (
            <FpChart key={axis} testid={`fp-chart-${axis}`} title={axis === 'x' ? `X · MD (${win.cam}_DX)` : `Y · CD (${win.cam}_DY)`}
              z={z} odd={odd} tracks={tracks(axis)} datum={datumOf(k as 0 | 1)} limits={cam.limits?.[axis] ?? null}
              parity={ui.parity} ghost={ui.ghost} selected={selIdx >= 0 ? selIdx : null} range={range} maWin={ui.ma}
              onPick={pick} onRange={onRange} width={cw} height={ch} info={info(axis)} />
          ))}
        </div>
      )}
      <div className="fp-resize" onPointerDown={moveBy('size')} data-testid="fp-resize" />
    </div>
  );
}

