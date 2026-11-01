// Period filter (wire_02_roll): datetime inputs + bars-per-time-bin histogram with a brush.
// No presets (spec). Times are naive local wall-clock strings, as stored by the backend.
import { useEffect, useRef, useState } from 'react';
import type { RollMatrix } from '../../api';
import { localIso, pad } from './matrixUtil';

const VB_W = 620, X0 = 10, X1 = 610, BAR_H = 34;

const toInput = (s: string | null) => (s ? s.slice(0, 16) : '');

export default function PeriodFilter({ m, from, to, onChange }: {
  m: RollMatrix; from: string | null; to: string | null; onChange: (from: string | null, to: string | null) => void;
}) {
  const h = m.hist;
  const n = h.counts.length;
  const t0 = h.start ? new Date(h.start).getTime() : 0;
  const binMs = h.bin_minutes * 60000;
  const tEnd = t0 + n * binMs;
  const xOf = (t: number) => X0 + ((t - t0) / Math.max(1, tEnd - t0)) * (X1 - X0);
  const tOf = (x: number) => t0 + ((Math.max(X0, Math.min(X1, x)) - X0) / (X1 - X0)) * (tEnd - t0);
  const cur: [number, number] = [from ? new Date(from).getTime() : t0, to ? new Date(to).getTime() : tEnd];
  const [brush, setBrush] = useState<[number, number] | null>(null);
  const shown = brush ?? cur;
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ kind: 'new' | 'move' | 'lo' | 'hi'; x: number; start: [number, number] } | null>(null);
  const [inputs, setInputs] = useState<[string, string]>([toInput(from ?? m.period?.[0] ?? null), toInput(to ?? m.period?.[1] ?? null)]);
  useEffect(() => { setInputs([toInput(from ?? m.period?.[0] ?? null), toInput(to ?? m.period?.[1] ?? null)]); }, [from, to, m.period]);
  const timer = useRef<number>(0);

  const maxC = Math.max(1, ...h.counts);
  const svgX = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * VB_W;
  };
  const commit = (lo: number, hi: number) => {
    const a = Math.min(lo, hi), b = Math.max(lo, hi);
    const full = a <= t0 + 1000 && b >= tEnd - 1000;
    onChange(full ? null : localIso(new Date(a)), full ? null : localIso(new Date(b)));
  };
  const typed = (k: 0 | 1, v: string) => {
    const next: [string, string] = k ? [inputs[0], v] : [v, inputs[1]];
    setInputs(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      onChange(next[0] ? `${next[0]}:00` : null, next[1] ? `${next[1]}:59` : null);
    }, 400);
  };
  const ticks = [0, 0.5, 1].map((f) => t0 + f * (tEnd - t0));
  const lab = (t: number) => { const d = new Date(t); return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}${tEnd - t0 < 3 * 86400000 ? ` ${pad(d.getHours())}:00` : ''}`; };

  return (
    <section className="panel mx-period" aria-label="기간 필터">
      <span className="panel-title">기간</span>
      <input aria-label="시작" type="datetime-local" className="select sm" value={inputs[0]} onChange={(e) => typed(0, e.target.value)} />
      <span className="muted">~</span>
      <input aria-label="끝" type="datetime-local" className="select sm" value={inputs[1]} onChange={(e) => typed(1, e.target.value)} />
      <div style={{ flex: '1 1 420px', minWidth: 0 }}>
        <svg ref={svg} viewBox={`0 0 ${VB_W} 44`} style={{ width: '100%', height: 44, touchAction: 'none', cursor: 'ew-resize' }} role="img"
          aria-label="시간대별 생산 bar 수 히스토그램과 선택 구간(브러시)"
          onPointerDown={(e) => {
            const x = svgX(e);
            const [a, b] = shown.map(xOf);
            const kind = Math.abs(x - a) < 8 ? 'lo' : Math.abs(x - b) < 8 ? 'hi' : x > a && x < b ? 'move' : 'new';
            drag.current = { kind, x, start: kind === 'new' ? [tOf(x), tOf(x)] : shown };
            (e.currentTarget as Element).setPointerCapture(e.pointerId);
            if (kind === 'new') setBrush([tOf(x), tOf(x)]);
          }}
          onPointerMove={(e) => {
            const dr = drag.current;
            if (!dr) return;
            const x = svgX(e);
            const [a, b] = dr.start;
            if (dr.kind === 'new') setBrush([a, tOf(x)]);
            else if (dr.kind === 'lo') setBrush([tOf(x), b]);
            else if (dr.kind === 'hi') setBrush([a, tOf(x)]);
            else {
              const dt = ((x - dr.x) / (X1 - X0)) * (tEnd - t0);
              const w = b - a;
              const lo = Math.max(t0, Math.min(tEnd - w, a + dt));
              setBrush([lo, lo + w]);
            }
          }}
          onPointerUp={() => {
            const dr = drag.current;
            drag.current = null;
            if (!dr || !brush) { setBrush(null); return; }
            const [a, b] = brush;
            if (Math.abs(b - a) < binMs / 4) { setBrush(null); return; } // a click is not a selection
            commit(a, b);
            setBrush(null);
          }}>
          {h.counts.map((c, i) => {
            const x = xOf(t0 + i * binMs), w = Math.max(1, xOf(t0 + (i + 1) * binMs) - x - 1);
            const mid = t0 + (i + 0.5) * binMs;
            const inside = mid >= Math.min(...shown) && mid <= Math.max(...shown);
            const bh = (c / maxC) * (BAR_H - 2);
            return <rect key={i} x={x} y={BAR_H - bh} width={w} height={bh} fill={inside ? '#8FB0E2' : '#D9DCE1'} />;
          })}
          {(from || to || brush) && (() => {
            const a = xOf(Math.min(...shown)), b = xOf(Math.max(...shown));
            return (
              <g>
                <rect x={a} y={0} width={Math.max(1, b - a)} height={38} fill="#1F5FBF" fillOpacity={0.06} stroke="#1F5FBF" strokeWidth={1.2} />
                <rect x={a - 4} y={10} width={8} height={18} rx={2} fill="#1F5FBF" />
                <rect x={b - 4} y={10} width={8} height={18} rx={2} fill="#1F5FBF" />
              </g>
            );
          })()}
          {ticks.map((t, k) => <text key={k} x={k === 2 ? X1 - 30 : xOf(t)} y={44} fontSize={8} fill="#5B6470" fontFamily="system-ui">{lab(t)}</text>)}
        </svg>
      </div>
      <span className="small muted">롤 {m.n_rolls}{m.n_rolls !== m.n_rolls_total ? `/${m.n_rolls_total}` : ''} · bar {m.n_bars}</span>
    </section>
  );
}
