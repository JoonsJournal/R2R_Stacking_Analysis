// RC5 4 the bar name row of the common bar axis — the same on every ③ analysis tab: each bar's name and start tick,
// roll boundaries bold with the roll's order, NG in amber, ↻ restarts, ⏸ pauses (when the tab knows them), the bar
// under the mouse (on any tab) shaded with its name. Drawn in the plot column (after the name column AXIS_L).
import { ink } from '../lib/theme';
import { useEffect, useRef } from 'react';
import { AXIS_L, type BarAxis } from '../lib/barAxis';
import { setAxisMode } from '../lib/useRollAxis';
import { rollCode } from '../lib/format';
import { useUI } from '../store';
import { usePointer } from '../lib/link';

export const HEAD_H = 34;

export function BarAxisHead({ axis, pauses, selUid, testid = 'axis-head', onBarContext }: {
  axis: BarAxis; pauses?: Record<string, number | null>; selUid?: string | null; testid?: string;
  onBarContext?: (bi: number, uid: string, x: number, y: number) => void; // RC6 3 ⑥ a right click on a bar's name
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const hover = usePointer((p) => p.uid);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const W = axis.plotW, r = window.devicePixelRatio || 1;
    c.width = W * r; c.height = HEAD_H * r; c.style.width = `${W}px`; c.style.height = `${HEAD_H}px`;
    const ctx = c.getContext('2d')!;
    ctx.scale(r, r);
    ctx.clearRect(0, 0, W, HEAD_H);
    ctx.font = '10px system-ui'; ctx.textBaseline = 'top';
    let last = -1e9;
    const order: string[] = [];
    axis.bars.forEach((b, i) => {
      if (!order.includes(b.roll_id)) order.push(b.roll_id);
      const x = axis.x(i), e = axis.x(i + 1);
      if (e < 0 || x > W) return;
      const newRoll = i > 0 && axis.bars[i - 1].roll_id !== b.roll_id;
      if (b.uid === selUid || b.uid === hover) { ctx.fillStyle = b.uid === hover ? ink('rgba(28,31,36,0.08)') : 'rgba(31,95,191,0.18)'; ctx.fillRect(x, 0, e - x, HEAD_H); }
      ctx.fillStyle = newRoll ? ink('#1C1F24') : ink('#5B6470');
      ctx.fillRect(x - (newRoll ? 1 : 0), 20, newRoll ? 2.5 : 1, HEAD_H - 20);
      if (newRoll || i === 0) { ctx.font = 'bold 9px system-ui'; ctx.fillStyle = ink('#1C1F24'); ctx.fillText(`R${order.length} ${rollCode(b.roll_id)}`, Math.max(0, x + 2), 23); ctx.font = '10px system-ui'; }
      const label = `${b.label}${b.ng ? ' NG' : ''}${b.restart ? ' ↻' : ''}`;
      const at = Math.max(0, x + 2), lw = ctx.measureText(label).width; // (room after the last name's end — not this name's width: "Bar30Bar1", RF7)
      const sliver = x < 0 && e - at < lw + 6; // (RC7 묶음 7 B13: a bar mostly off the left edge — its pinned name would stand over the next bar and hide that one's)
      if ((at > last + 6 && !sliver) || b.uid === hover) { ctx.fillStyle = b.ng ? '#B45309' : ink('#1C1F24'); ctx.fillText(label, at, 2); last = at + lw; }
      const p = pauses?.[b.uid];
      if (p) { ctx.fillStyle = '#7A4FD0'; ctx.fillText(`⏸ ${Math.round(p)}분`, Math.max(0, x + 2), 12); }
    });
  }, [axis, pauses, selUid, hover]);
  return (
    <div className="axis-head" style={{ marginLeft: AXIS_L }} data-testid={testid} data-sel-uid={selUid ?? ''}>
      <canvas ref={ref} onContextMenu={onBarContext ? (e) => {
        const r = e.currentTarget.getBoundingClientRect(), k = Math.floor(axis.u(e.clientX - r.left));
        const b = axis.bars[k];
        if (!b) return;
        e.preventDefault();
        onBarContext(k, b.uid, e.clientX, e.clientY);
      } : undefined} />
    </div>
  );
}

/** The common axis' controls on the analysis panel (every tab): the bar width [층 수에 비례 | 같은 폭] and the shared zoom. */
export function AxisControls({ axis }: { axis: BarAxis | null }) {
  const mode = useUI((s) => s.rollAxisMode);
  const zoom = useUI((s) => s.rollZoom);
  const n = axis?.bars.length ?? 0;
  const name = (u: number) => axis?.bars[Math.max(0, Math.min(n - 1, Math.floor(u)))]?.label ?? '';
  return (
    <span className="row small" style={{ gap: 6 }} data-testid="axis-controls" data-mode={mode} data-zoom={zoom ? zoom.map((x) => x.toFixed(2)).join('-') : ''}>
      <span className="muted">bar 폭</span>
      <span className="seg" role="group" aria-label="bar 폭">
        {([['layers', '층 수에 비례'], ['equal', '같은 폭']] as const).map(([k, l]) => (
          <button key={k} type="button" className={mode === k ? 'on' : ''} data-testid={`axis-mode-${k}`} onClick={() => setAxisMode(k)}
            title="분석 패널의 모든 탭이 같은 가로축 — 같은 bar 는 탭을 넘겨도 같은 자리">{l}</button>))}
      </span>
      {zoom && <span className="chip accent" data-testid="axis-zoom">{axis ? `확대: ${name(zoom[0])}~${name(zoom[1] - 1e-6)}` : '확대 중'} (모든 탭)
        <button type="button" className="btn sm" aria-label="확대 해제" onClick={() => useUI.getState().set({ rollZoom: null })}>✕</button></span>}
    </span>
  );
}
