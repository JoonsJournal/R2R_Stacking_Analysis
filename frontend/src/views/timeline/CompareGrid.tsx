// RC5 6.5 ② 설비 비교의 제품 모델 × 설비 격자: a canvas wide enough for 150 equipments × 50 models on one screen ([맞춤]),
// [−] [+] and the zoom key + wheel zoom about the mouse, a drag moves it (Space / the middle button too), a plain wheel
// scrolls the page; the equipment names (left) and model names (top) stay put while it moves; a cell's tooltip
// "EQ022 · M002 · 보정 MARGIN 79.4 · bar 31개 · 표본 적음"; a click on a cell or a name opens that equipment's
// diagnosis. Rows [제품 모델끼리 묶기 (default) | 설비 효과 순 | 이름순]: grouped = the equipments running the same model
// together (an equipment under its main model, by effect within), models by how many equipments run them.
import { ink } from '../../lib/theme';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CompareResult } from '../../api';
import { fmt } from '../../lib/format';
import { countUse, keyName, wheelZooms } from '../../lib/interaction';
import { useSessionState } from '../../lib/viewState';
import { useCanvasEpoch } from '../../lib/canvasKeep';

type Ok = Extract<CompareResult, { available: true }>;
type Order = 'group' | 'effect' | 'name';
const NAME_W = 92, HEAD_H = 64, MIN_K = 3, MAX_K = 60, MAX_Z = 12;

export function CompareGrid({ r, sel, onPick }: { r: Ok; sel: string | null; onPick: (e: string) => void }) {
  const [order, setOrder] = useSessionState<Order>('timeline', 'cmp.gridOrder', 'group');
  const by = useMemo(() => new Map(r.grid.cells.map((c) => [`${c.model}|${c.equip}`, c])), [r]);
  const effect = useMemo(() => new Map(r.effects.map((e, i) => [e.equip, { ...e, rank: i }])), [r]);
  const models = useMemo(() => {
    const nEq = (m: string) => r.grid.cells.filter((c) => c.model === m && c.mean != null).length;
    return r.grid.models.filter((m) => nEq(m) > 0).sort((a, b) => nEq(b) - nEq(a) || a.localeCompare(b));
  }, [r]);
  const eqs = useMemo(() => {
    const list = [...new Set(r.grid.cells.filter((c) => c.mean != null).map((c) => c.equip))];
    const rank = (e: string) => effect.get(e)?.rank ?? 1e9;
    if (order === 'name') return list.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (order === 'effect') return list.sort((a, b) => rank(a) - rank(b));
    const main = (e: string) => { let best = '', n = -1; models.forEach((m) => { const c = by.get(`${m}|${e}`); if (c?.mean != null && c.n > n) { n = c.n; best = m; } }); return best; };
    const mi = new Map(models.map((m, i) => [m, i]));
    return list.sort((a, b) => (mi.get(main(a)) ?? 1e9) - (mi.get(main(b)) ?? 1e9) || rank(a) - rank(b));
  }, [r, order, models, by, effect]);
  const vals = r.grid.cells.map((c) => c.mean ?? NaN).filter(Number.isFinite);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const col = (v: number) => `hsl(${((v - lo) / (hi - lo || 1)) * 120}, 55%, 55%)`;

  const body = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(800);
  const boxH = Math.max(360, Math.min(900, window.innerHeight - 260)); // one screen for 150 equipments
  useLayoutEffect(() => {
    const el = body.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxW(Math.max(300, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // [맞춤]: the columns fill the width and the rows the height (cells need not be square); the zoom scales both
  const fitX = Math.max(MIN_K, Math.min(MAX_K, (boxW - NAME_W - 4) / Math.max(1, models.length)));
  const fitY = Math.max(MIN_K, Math.min(MAX_K, (boxH - HEAD_H) / Math.max(1, eqs.length)));
  const [k, setK] = useState<number | null>(null); // the zoom (null = 맞춤 = 1)
  const z = k ?? 1;
  const KX = Math.floor(fitX * z), K = Math.floor(fitY * z); // (K: a row's height)
  const [scroll, setScroll] = useState({ x: 0, y: 0 });
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const W = models.length * KX, H = eqs.length * K;
  const zoomTo = (nz: number, ax = (boxW - NAME_W) / 2, ay = (boxH - HEAD_H) / 2) => {  // keep the point under (ax, ay) in place
    const el = body.current;
    const z2 = Math.max(1, Math.min(MAX_Z, nz));
    const kx2 = Math.floor(fitX * z2), ky2 = Math.floor(fitY * z2);
    if (!el) { setK(z2 === 1 ? null : z2); return; }
    const cx = (el.scrollLeft + ax) / KX, cy = (el.scrollTop + ay) / K;
    setK(z2 === 1 ? null : z2);
    requestAnimationFrame(() => { el.scrollLeft = cx * kx2 - ax; el.scrollTop = cy * ky2 - ay; });
  };
  // draw
  const cv = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null), left = useRef<HTMLCanvasElement>(null);
  useCanvasEpoch(); // (검토 S7-163d B: a lost canvas re-renders this — the effect below runs on every render)
  useEffect(() => {
    const dpr = window.devicePixelRatio || 1;
    const prep = (c: HTMLCanvasElement | null, w: number, h: number) => {
      if (!c) return null;
      c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr)); c.style.width = `${w}px`; c.style.height = `${h}px`;
      const x = c.getContext('2d')!; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h); return x;
    };
    const g = prep(cv.current, W, H);
    if (g) {
      eqs.forEach((e, i) => models.forEach((m, j) => {
        const c = by.get(`${m}|${e}`);
        if (c?.mean == null) return;
        g.fillStyle = col(c.mean); g.fillRect(j * KX, i * K, KX - (KX > 6 ? 1 : 0), K - (K > 6 ? 1 : 0));
        if (KX >= 30 && K >= 14) { g.fillStyle = ink('#1C1F24'); g.font = '10px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(fmt(c.mean, 1), j * KX + KX / 2, i * K + K / 2); }
      }));
      const si = sel ? eqs.indexOf(sel) : -1;
      if (si >= 0) { g.strokeStyle = '#1F5FBF'; g.lineWidth = 2; g.strokeRect(1, si * K + 1, W - 2, K - 2); }
    }
    const t = prep(top.current, W, HEAD_H);
    if (t) {
      t.fillStyle = ink('#5B6470'); t.font = `${Math.min(11, Math.max(8, KX - 2))}px system-ui`;
      models.forEach((m, j) => { if (KX < 9 && j % Math.ceil(9 / KX) !== 0) return; t.save(); t.translate(j * KX + KX / 2 + 3, HEAD_H - 4); t.rotate(-Math.PI / 3); t.fillText(m, 0, 0); t.restore(); });
    }
    const l = prep(left.current, NAME_W, H);
    if (l) {
      l.font = `${Math.min(11, Math.max(8, K - 2))}px system-ui`; l.textBaseline = 'middle';
      eqs.forEach((e, i) => {
        if (K < 7 && i % Math.ceil(7 / K) !== 0 && e !== sel) return;
        const cls = effect.get(e)?.cls;
        l.fillStyle = e === sel ? '#1F5FBF' : cls === '문제' ? '#C2410C' : ink('#1C1F24');
        l.fillText(e, 4, i * K + K / 2);
      });
    }
  });
  // controls: zoom key + wheel = zoom about the mouse (a plain wheel: the page), drag = move
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!wheelZooms(e)) return; // (a plain wheel scrolls the page — the box has no own scroll in 맞춤)
      e.preventDefault();
      countUse('cmpgrid.key.zoom+wheel');
      const rr = el.getBoundingClientRect();
      zoomTo(z * (e.deltaY > 0 ? 0.8 : 1.25), e.clientX - rr.left, e.clientY - rr.top);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  const drag = useRef<{ x: number; y: number; sx: number; sy: number; moved: boolean } | null>(null);
  const cellAt = (e: React.PointerEvent | React.MouseEvent) => {
    const rr = cv.current!.getBoundingClientRect();
    const j = Math.floor((e.clientX - rr.left) / KX), i = Math.floor((e.clientY - rr.top) / K);
    return i >= 0 && i < eqs.length && j >= 0 && j < models.length ? { i, j } : null;
  };
  const shown = W > boxW - NAME_W || H > boxH - HEAD_H;
  return (
    <div data-testid="cmp-gridbox">
      <div className="row small" style={{ gap: 6, flexWrap: 'wrap' }}>
        <span className="seg" role="group" aria-label="확대">
          <button type="button" className="btn sm" data-testid="cmp-zoom-out" title={`축소 — ${keyName()}+휠`} onClick={() => { countUse('cmpgrid.btn.zoom_out'); zoomTo(z * 0.8); }}>−</button>
          <button type="button" className="btn sm" data-testid="cmp-zoom-in" title={`확대 — ${keyName()}+휠`} onClick={() => { countUse('cmpgrid.btn.zoom_in'); zoomTo(z * 1.25); }}>+</button>
          <button type="button" className={`btn sm${k == null ? ' primary' : ''}`} data-testid="cmp-zoom-fit" title="설비·제품 모델 전체가 한 화면에" onClick={() => { countUse('cmpgrid.btn.fit'); setK(null); }}>맞춤</button>
        </span>
        <span className="muted">줄</span>
        <span className="seg" role="group" aria-label="줄 정렬" data-testid="cmp-grid-order" data-order={order}>
          {([['group', '제품 모델끼리 묶기'], ['effect', '설비 효과 순'], ['name', '이름순']] as const).map(([o, l]) => (
            <button key={o} type="button" className={order === o ? 'on' : ''} data-testid={`cmp-order-${o}`} onClick={() => setOrder(o)}>{l}</button>))}
        </span>
        <span className="muted" data-testid="cmp-grid-size">설비 {eqs.length} × 제품 모델 {models.length} · 칸 {KX}×{K} px</span>
        <span className="muted">휠 = 페이지 · {keyName()}+휠 = 확대 · 끌기 = 이동 · 칸·이름 클릭 = 진단</span>
      </div>
      <div className="cmp-canvas" style={{ display: 'grid', gridTemplateColumns: `${NAME_W}px minmax(0, 1fr)`, gridTemplateRows: `${HEAD_H}px auto`, position: 'relative' }}>
        <div />
        <div style={{ overflow: 'hidden' }}><canvas ref={top} style={{ display: 'block', transform: `translateX(${-scroll.x}px)` }} /></div>
        <div style={{ overflow: 'hidden', maxHeight: boxH - HEAD_H }}>
          <canvas ref={left} style={{ display: 'block', transform: `translateY(${-scroll.y}px)`, cursor: 'pointer' }} data-testid="cmp-grid-names"
            onClick={(e) => { const rr = e.currentTarget.getBoundingClientRect(); const i = Math.floor((e.clientY - rr.top) / K); if (eqs[i]) onPick(eqs[i]); }} />
        </div>
        <div ref={body} className="cmp-grid-body" style={{ overflow: shown ? 'auto' : 'hidden', maxHeight: boxH - HEAD_H, cursor: 'grab' }}
          onScroll={(e) => setScroll({ x: e.currentTarget.scrollLeft, y: e.currentTarget.scrollTop })}>
          <canvas ref={cv} data-testid="cmp-grid" data-rows={eqs.length} data-cols={models.length} data-k={`${KX}x${K}`} data-first={eqs[0] ?? ''} style={{ display: 'block', touchAction: 'none' }}
            onPointerDown={(e) => { if (e.button > 1) return; const el = body.current!; drag.current = { x: e.clientX, y: e.clientY, sx: el.scrollLeft, sy: el.scrollTop, moved: false };
              e.currentTarget.setPointerCapture(e.pointerId); if (e.button === 1) e.preventDefault(); }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (d) {
                if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 4) d.moved = true;
                if (d.moved) { body.current!.scrollLeft = d.sx - (e.clientX - d.x); body.current!.scrollTop = d.sy - (e.clientY - d.y); setTip(null); return; }
              }
              const c = cellAt(e);
              if (!c) { setTip(null); return; }
              const eq = eqs[c.i], m = models[c.j], cell = by.get(`${m}|${eq}`), ef = effect.get(eq);
              const rr = body.current!.getBoundingClientRect();
              setTip(cell?.mean != null ? { x: e.clientX - rr.left, y: e.clientY - rr.top,
                text: `${eq} · ${m} · 보정 MARGIN ${fmt(cell.mean, 1)} · bar ${cell.n}개${ef ? ` · ${ef.cls}` : ''}` } : null);
            }}
            onPointerUp={(e) => { const d = drag.current; drag.current = null; if (d && !d.moved) { const c = cellAt(e); if (c) onPick(eqs[c.i]); } }}
            onPointerLeave={() => setTip(null)} />
        </div>
        {tip && <div className="mx-tip small" data-testid="cmp-grid-tip" style={{ position: 'absolute', left: NAME_W + Math.min(tip.x + 12, boxW - NAME_W - 300), top: HEAD_H + tip.y + 12 }}>{tip.text}</div>}
      </div>
    </div>
  );
}
