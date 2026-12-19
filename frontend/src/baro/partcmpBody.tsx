// 검토 S7-59a §2 · NOTE_1201e §5 (U-171): 성분 비교 — the FP run chart's '반복' and '흐름' gathered over groups (equipment ×
// model, up to six) and rolls (up to twenty), from the roll trend's kept values (backend eqview/parts). Body = the drawing only:
// eight small panels (the signals) · the groups in the frame's series colours (a roll: its group's colour, lighter or deeper).
// A line pressed = that roll chosen (the group's view 'partSel') → the detail pane's 선택 항목. Rolls not made yet: made by the
// job (asked once) · drawn as they come. A trial (시험): a new count — its thresholds (10 % · 60 %) are temporary.
// Words never say a cause (U-131): '공통 모양' · '롤 사이의 차'.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useWindowHandlers } from '../core/app/handlers';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { TargetRef } from '../core/targets/types';
import type { BodyProps, DetailParts } from '../core/windows/kind';
import { fmt } from '../lib/format';
import { Ridge } from '../lib/ridge';
import { useChartNav } from '../lib/useChartNav';
import type { Tool } from '../lib/interaction';
import { runXlsx } from './exportJob';
import { partsQuery } from './partcmpOptions';
import { splitParts } from './splitParts';
import { baroTree } from './treeRef';
import { askRep, REP, repAnswer } from './rep';
import { median, repSize, scaleLens } from './partcmpPic';

type Num = number | null;
type Band = { x: Num[]; lo: Num[]; hi: Num[] } | null;
type FlowBar = { uid: string; label: string; x_cum: number; x_pos: number; x_bar: number; t0: string | null; gap: number | null; stop?: boolean; v: Num[]; lo: Num[]; hi: Num[] };
type Roll = { roll: string; eq: string; product: string; n_bars: number; repeat: { k: Num[]; R: Num[][]; ma: Num[][]; band: Band[]; agree: Num[] }; flow: { bars: FlowBar[]; line: Num[][] } };
type Group = { id: string; eq: string; product: string; n_rolls: number; n_bars: number; repeat: { k: Num[]; R: Num[][]; ma: Num[][]; band: Band[] };
  v1: { R: Num; D: Num; e: Num }[]; v2: Num[]; v4: { judged: boolean; why: string | null; common: Num[]; chance?: Num[]; clear?: (boolean | null)[]; lag1: Num[] }; rolls: Roll[] };
export type Parts = { kind: string; signals: string[]; groups: Group[]; v3: { rolls: Num; eqs_same_model: Num; models_same_eq: Num; pairs?: Record<string, number> }; missing: string[]; empty: string[]; n_rolls: number;
  too_many?: { eps: number; rolls: number; max_eps: number; max_rolls: number }; job: { status: string; done?: number; total?: number } | null };
type Sel = { g: string; roll: string } | null;

const SERIES = ['series-1', 'series-2', 'series-3', 'series-4', 'series-5', 'series-6'];
const DATUM_LAYERS = 20;
const enc = (o: Record<string, string>) => new URLSearchParams(Object.entries(o).filter(([, x]) => x !== '')).toString();

/** The window's groups (equipment × model) and the rolls picked, from what is picked (one group per equipment × model). */
export function partsTarget(units: BodyProps['resolved']['units'], fence: BodyProps['fence']): { eps: string[]; rolls: string[] } {
  const tree = baroTree();
  const seen = new Map<string, TargetRef>();
  for (const u of units) for (const f of (u.from?.length ? u.from : [u.ref])) seen.set(`${f.kind}:${f.id}`, f);
  const parts = tree ? splitParts([...seen.values()], tree, fence) : [];
  const eps: string[] = [], rolls: string[] = [];
  for (const p of parts) {
    const r0 = p[0];
    if (!r0) continue;
    const ep = r0.kind === 'product' ? r0.id : r0.id.split('|').slice(0, 2).join('|');
    if (!eps.includes(ep)) eps.push(ep);
    for (const r of p) if (r.kind === 'roll') rolls.push(r.id);
  }
  return { eps, rolls };
}

/** The question (the body and the detail parts ask the same — the parts under their own key). */
export function usePartsData(p: BodyProps, key: string, tick = 0) {
  const { resolved, opt, fence } = p;
  const root = resolved.units[0]?.ref.root ?? '';
  // (every render — the tree loads an equipment's models later; a memo on the target alone kept a group out until it changed)
  const tg0 = partsTarget(resolved.units, fence);
  const tgKey0 = `${tg0.eps.join(',')}|${tg0.rolls.join(',')}`;
  const tg = useMemo(() => tg0, [tgKey0]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = useMemo<Question | null>(() => (root && tg.eps.length ? { what: 'eqview.parts', root, target: resolved.key,
    cond: { eps: tg.eps, rolls: tg.rolls, kind: String(opt.sig ?? 'cam'), ma: String(opt.ma ?? '31'), line: String(opt.fline ?? '5'), tick } } : null),
  [root, resolved.key, tg.eps.join(','), tg.rolls.join(','), opt.sig, opt.ma, opt.fline, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(key, q, 'sum');
  return { root, tg, q, d: (r.cell?.data ?? null) as Parts | null, cell: r.cell };
}

const num = (x: Num | undefined): number => (x == null ? NaN : x);
/** (K-1: no spread call — a long array would overflow the stack) */
const maxOf = (a: number[], start = -Infinity) => a.reduce((m, x) => (x > m ? x : m), start);
const minOf = (a: number[], start = Infinity) => a.reduce((m, x) => (x < m ? x : m), start);
const shade = (_col: string, i: number, n: number) => (n <= 1 ? 1 : 0.45 + (0.55 * i) / (n - 1));

type Line = { id: string; g: string; roll: string | null; color: string; opacity: number; xs: number[]; ys: number[]; band?: { xs: number[]; lo: number[]; hi: number[] }; pts?: { x: number; y: number; lo: number; hi: number; stop: boolean }[] };

/** The odd and even layers' moving averages as one line (the stagger out — S7-59a: '홀짝' in 표시 draws them apart). */
const unStagger = (y: number[]): number[] => y.map((v, i) => { const o = Number.isFinite(y[i + 1]) ? y[i + 1] : y[i - 1]; return Number.isFinite(v) && Number.isFinite(o) ? (v + o) / 2 : v; });

function linesOf(d: Parts, s: number, opt: Record<string, unknown>): Line[] {
  const part = String(opt.part ?? 'repeat'), byRoll = String(opt.line ?? 'group') === 'roll', ma = Number(opt.ma ?? 31) > 1;
  const one = (y: number[]) => (opt.parity ? y : unStagger(y));
  const out: Line[] = [];
  d.groups.forEach((g, gi) => {
    const col = color(SERIES[gi % SERIES.length]);
    if (part === 'repeat') {
      const pct = String(opt.xr ?? 'layer') === 'pct';
      const xsOf = (k: Num[]) => { const mx = maxOf(k.map(num).filter(Number.isFinite), 1); return k.map((x) => (pct ? (100 * num(x)) / mx : num(x))); };
      const bandOf = (b: Band | undefined, k: Num[]) => (b && opt.band !== false ? (() => { const mx = maxOf(k.map(num).filter(Number.isFinite), 1); return { xs: b.x.map((x) => (pct ? (100 * num(x)) / mx : num(x))), lo: b.lo.map(num), hi: b.hi.map(num) }; })() : undefined);
      if (!byRoll) out.push({ id: g.id, g: g.id, roll: null, color: col, opacity: 1, xs: xsOf(g.repeat.k), ys: one((ma && g.repeat.ma[s]?.length ? g.repeat.ma[s] : g.repeat.R[s] ?? []).map(num)), band: bandOf(g.repeat.band[s], g.repeat.k) });
      else g.rolls.forEach((r, ri) => out.push({ id: `${g.id}|${r.roll}`, g: g.id, roll: r.roll, color: col, opacity: shade(col, ri, g.rolls.length), xs: xsOf(r.repeat.k),
        ys: one((ma && r.repeat.ma[s]?.length ? r.repeat.ma[s] : r.repeat.R[s] ?? []).map(num)), band: bandOf(r.repeat.band[s], r.repeat.k) }));
    } else {
      const xf = String(opt.xf ?? 'cum');
      const xOf = (b: FlowBar) => (xf === 'pos' ? b.x_pos : xf === 'bar' ? b.x_bar : xf === 'time' ? (b.t0 ? Date.parse(b.t0) / 60000 : NaN) : b.x_cum);
      g.rolls.forEach((r, ri) => {
        const bs = r.flow.bars;
        const gap = 30;
        // (CLAUDE.md · the data: each camera's values are about its own image centre — a level is not comparable between
        //  equipment, its movement is: each roll drawn about its own middle (the median of its bars' points = 0))
        const vs = bs.map((b) => num(b.v[s])).filter(Number.isFinite).sort((a, b2) => a - b2);
        const mid = vs.length ? vs[Math.floor(vs.length / 2)] : 0;
        out.push({ id: `${g.id}|${r.roll}`, g: g.id, roll: r.roll, color: col, opacity: byRoll ? shade(col, ri, g.rolls.length) : 1, xs: bs.map(xOf), ys: (r.flow.line[s] ?? []).map((y) => num(y) - mid),
          pts: bs.map((b) => ({ x: xOf(b), y: num(b.v[s]) - mid, lo: num(b.lo[s]) - mid, hi: num(b.hi[s]) - mid, stop: b.stop ?? (b.gap ?? 0) > gap })) });
      });
    }
  });
  return out;
}

/** About n round values between a and b (the axes' ticks — S7-61 §3-1). */
function ticks(a: number, b: number, n: number): number[] {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return [];
  const raw = (b - a) / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((m) => m * mag).find((x) => x >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(Math.round(v / step) * step);
  return out;
}

/** (U-185: the controls a panel is given — one X window for all panels (the window's view) · its own value window · the five options) */
type Nav = { xr: [number, number] | null; setXr: (r: [number, number] | null) => void; ym: [number, number] | null; setYm: (r: [number, number] | null) => void;
  tool: Tool; setTool: (t: Tool) => void; autoFit: boolean; grid: boolean; gridStep: number; home: () => void };

/** The lines' and points' values inside an X window (all when none). */
const ysIn = (lines: Line[], xr: [number, number] | null): number[] => lines.flatMap((l) => l.xs.map((x, i) => (!xr || (x >= xr[0] && x <= xr[1]) ? l.ys[i] : NaN))
  .concat((l.pts ?? []).filter((p) => !xr || (p.x >= xr[0] && p.x <= xr[1])).map((p) => p.y))).filter(Number.isFinite);

function Panel({ name, lines, w, h, yr, datumX, sel, onPick, tipOf, xLabel, nav }: { name: string; lines: Line[]; w: number; h: number; yr: [number, number] | null; datumX: number | null;
  sel: Sel; onPick: (l: Line) => void; tipOf: (l: Line) => string; xLabel: (v: number) => string; nav: Nav }) {
  const L = 40, R = 8, T = 18, B = 18;
  const xsAll = lines.flatMap((l) => l.xs.concat(l.band?.xs ?? [])).filter(Number.isFinite);
  const full: [number, number] = xsAll.length ? [minOf(xsAll), maxOf(xsAll)] : [0, 1];
  const [x0, x1] = nav.xr ?? full;
  // (the scale by the lines and points only — a wide band or long whiskers would squash them (S7-61 §3-2); both are clipped ·
  //  U-185: [값 맞춤] on — the values inside the X window; a value zoom of this panel wins · [같은 눈금] — the window's one)
  const ysFit = ysIn(lines, nav.autoFit ? nav.xr : null);
  const [y0, y1] = nav.ym ?? yr ?? (ysFit.length ? [minOf(ysFit), maxOf(ysFit)] : [0, 1]);
  const X = (x: number) => L + ((x - x0) / Math.max(1e-9, x1 - x0)) * (w - L - R);
  const Y = (y: number) => T + (1 - (y - y0) / Math.max(1e-9, y1 - y0)) * (h - T - B);
  const path = (xs: number[], ys: number[]) => xs.map((x, i) => (Number.isFinite(x) && Number.isFinite(ys[i]) ? `${X(x).toFixed(1)},${Y(ys[i]).toFixed(1)}` : null))
    .reduce<string[]>((a, p) => { if (p) a.push((a.length && a[a.length - 1] !== 'M' ? 'L' : 'M') + p); else a.push('M'); return a; }, []).filter((p) => p !== 'M').join(' ');
  const ink = color('chart-tick'), soft = color('chart-rule-faint');
  const box = useRef<HTMLDivElement | null>(null);
  const hit = useRef<Line | null>(null); // (the line pressed — the drag takes the pointer, so the click is the chart's: onPoint picks it)
  const rect = () => box.current?.getBoundingClientRect() ?? null;
  const { ref, drag } = useChartNav({
    axis: 'x', full, range: nav.xr, setRange: nav.setXr, minSpan: Math.max(1e-6, (full[1] - full[0]) / 500), tool: nav.tool, setTool: nav.setTool, name: 'partcmp',
    unitAt: (cx) => { const r = rect(); return r ? x0 + ((cx - r.left - L) / Math.max(1, w - L - R)) * (x1 - x0) : x0; },
    valueZone: (_t, cx) => { const r = rect(); return !!r && cx - r.left < L; },
    valueAt: (_cx, cy) => { const r = rect(); return r ? y0 + (1 - (cy - r.top - T) / Math.max(1, h - T - B)) * (y1 - y0) : (y0 + y1) / 2; },
    onValueZoom: (f, at) => { const c = at ?? (y0 + y1) / 2, k = Math.max(0.05, Math.min(20, f)); nav.setYm([c - (c - y0) * k, c + (y1 - c) * k]); },
    onValuePan: (dPx) => { if (!dPx) return; const du = (dPx / Math.max(1, h - T - B)) * (y1 - y0); nav.setYm([y0 + du, y1 + du]); },
    onHomeAll: nav.home, onPoint: () => { const l = hit.current; hit.current = null; if (l) onPick(l); },
  });
  const setBox = (el: HTMLDivElement | null) => { box.current = el; ref(el); };
  const tk = nav.gridStep > 0 && (y1 - y0) / nav.gridStep <= 60 ? (() => { const out: number[] = []; for (let v = Math.ceil(y0 / nav.gridStep) * nav.gridStep; v <= y1 + 1e-9; v += nav.gridStep) out.push(v); return out; })() : ticks(y0, y1, 3);
  const clip = `pc-${name.replace(/\W/g, '')}`;
  return (
    <div ref={setBox} data-zoom-guard data-testid="partcmp-nav" data-signal={name} data-x={nav.xr ? nav.xr.map((v) => v.toFixed(2)).join('~') : ''} data-y={`${y0.toFixed(3)}~${y1.toFixed(3)}`}
      onPointerDownCapture={() => { hit.current = null; }} style={{ width: w, height: h, touchAction: 'none' }}>
    <svg width={w} height={h} data-testid="partcmp-panel" data-signal={name} style={{ display: 'block' }}>
      <defs><clipPath id={clip}><rect x={L} y={T} width={w - L - R} height={h - T - B} /></clipPath></defs>
      <text x={L} y={12} fontSize={12} fill={color('chart-label')} fontWeight={600}>{name}</text>
      <rect x={L} y={T} width={w - L - R} height={h - T - B} fill="none" stroke={soft} />
      {datumX != null && datumX > x0 && (
        <rect data-testid="partcmp-datum" x={X(x0)} y={T} width={Math.max(0, X(Math.min(datumX, x1)) - X(x0))} height={h - T - B} fill={color('chart-fill-neutral')} opacity={0.35}>
          <title>{t('baro.partcmp.datumTip')}</title></rect>)}
      {y0 < 0 && y1 > 0 && <line x1={L} x2={w - R} y1={Y(0)} y2={Y(0)} stroke={soft} strokeDasharray="3 3" />}
      <g clipPath={`url(#${clip})`}>
      {lines.map((l) => l.band && (
        <path key={`b${l.id}`} d={`${path(l.band.xs, l.band.hi)} ${path([...l.band.xs].reverse(), [...l.band.lo].reverse()).replace(/^M/, 'L')} Z`} fill={l.color} opacity={0.06 * l.opacity} stroke="none" />))}
      {lines.map((l) => l.pts?.map((p, i) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= x0 && p.x <= x1 && (
        <g key={`p${l.id}${i}`} opacity={0.55 * l.opacity}>
          {Number.isFinite(p.lo) && Number.isFinite(p.hi) && <line x1={X(p.x)} x2={X(p.x)} y1={Y(p.lo)} y2={Y(p.hi)} stroke={l.color} strokeOpacity={0.3} />}
          <circle cx={X(p.x)} cy={Y(p.y)} r={2} fill={l.color} />
          {p.stop && <line x1={X(p.x) - 3} x2={X(p.x) - 3} y1={T} y2={T + 6} stroke={ink} strokeOpacity={0.4} />}
        </g>)))}
      {lines.map((l) => {
        const on = sel && sel.g === l.g && (sel.roll === l.roll || l.roll == null);
        return (
          <path key={l.id} d={path(l.xs, l.ys)} fill="none" stroke={l.color} strokeOpacity={l.opacity} strokeWidth={on ? 3 : 1.6} style={{ cursor: 'pointer' }}
            data-testid="partcmp-line" data-g={l.g} data-roll={l.roll ?? ''} onPointerDown={() => { hit.current = l; }} onClick={() => { if (hit.current !== l) onPick(l); }}><title>{tipOf(l)}</title></path>);
      })}
      {drag && <rect data-testid="partcmp-drag" x={Math.min(X(drag.a), X(drag.b))} y={T} width={Math.abs(X(drag.b) - X(drag.a))} height={h - T - B} fill={color('chart-select-wash-2')} opacity={0.35} />}
      </g>
      {tk.map((v) => (<g key={`y${v}`}>{nav.grid && <line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke={soft} strokeOpacity={0.5} />}
        <text x={L - 3} y={Y(v) + 4} fontSize={12} fill={ink} textAnchor="end">{fmt(v, Math.abs(y1 - y0) < 3 ? 1 : 0)}</text></g>))}
      {ticks(x0, x1, 4).map((v) => (<text key={`x${v}`} x={X(v)} y={h - 3} fontSize={12} fill={ink} textAnchor="middle">{xLabel(v)}</text>))}
    </svg>
    </div>
  );
}

/** rc6 걸음 3b (검토 S7-94 §2): [대표 셈하기] — the bases' make job for one group (read only), then the answer asked again until
 *  the group is no longer 'missing' (a few seconds · at most thirty). */
function MakeRep({ root, id }: { root: string; id: string }) {
  const [busy, setBusy] = useState(false);
  const go = () => {
    setBusy(true);
    void fetch(`/api/eqview/base/make?eps=${encodeURIComponent(id)}&dataset=${encodeURIComponent(root)}`, { method: 'POST' }).then(() => {
      let n = 0; const t0 = setInterval(() => { n++; askRep(root, true); const g = repAnswer(root)?.groups[id]; if ((g && g.why !== 'missing') || n >= 15) { clearInterval(t0); setBusy(false); } }, 2000);
    }).catch(() => setBusy(false));
  };
  return <button type="button" className="core-link t-body" style={{ marginLeft: 6 }} data-testid="partcmp-rep-make" disabled={busy} title={t('baro.rep.makeTip')} onClick={go}>{t(busy ? 'baro.rep.making' : 'baro.rep.make')}</button>;
}

export function PartcmpBody(p: BodyProps) {
  const { opt, win, view, report, say, setOpt } = p;
  const th = theme();
  const [tick, setTick] = useState(0);
  const { root, tg, d } = usePartsData(p, win, tick);
  const running = !!d?.job && (d.job.status === 'running' || d.job.status === 'queued');
  const asked = useRef('');
  const tgKey = `${tg.eps.join(',')}|${tg.rolls.join(',')}`;
  useEffect(() => { // (rolls not made yet: the job is asked once per target — what is made is drawn at once)
    if (!d || running || !d.missing.length || asked.current === tgKey) return;
    asked.current = tgKey;
    void fetch(`/api/eqview/parts/make?${enc({ eps: tg.eps.join(','), rolls: tg.rolls.join(','), dataset: root })}`, { method: 'POST' }).then(() => setTick((x) => x + 1)).catch(() => {});
  }, [d?.missing.length, running, tgKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!running) return undefined; const id = window.setInterval(() => setTick((x) => x + 1), 2000); return () => window.clearInterval(id); }, [running]);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 520 });
  const drawn = !!d && !d.too_many && tg.eps.length > 0;
  useEffect(() => { const el = box.current; if (!el) return undefined; const ro = new ResizeObserver(() => setSize({ w: Math.max(480, el.clientWidth), h: Math.max(300, el.clientHeight) })); ro.observe(el); return () => ro.disconnect(); }, [drawn]); // (the box is there only once drawn)
  const sel = (view.get('partSel') as Sel) ?? null;
  const n = d ? d.groups.reduce((a, g) => a + g.n_rolls, 0) : 0;
  useEffect(() => {
    const parts = [t('baro.partcmp.trial'), d && !d.too_many ? t('baro.partcmp.head', { g: d.groups.length, r: n }) : null,
      d?.missing.length ? t('baro.partcmp.making', { n: d.missing.length }) : null];
    report?.({ line: parts.filter(Boolean).join(' · ') });
  }, [d?.groups.length, n, d?.missing.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const xurl = `/api/eqview/parts.xlsx?${partsQuery({ eps: tg.eps, rolls: tg.rolls, kind: opt.sig, ma: opt.ma, line: opt.fline })}&${enc({ anon: opt.anon ? '1' : '', dataset: root })}`;
  useWindowHandlers(win, { 'partcmp.full': () => { view.set('partX', null); view.set('partY', null); }, 'partcmp.valueFit': () => { view.set('partY', null); }, 'export.xlsx': () => { void runXlsx(xurl, 'parts.xlsx', (s) => say?.(s)).catch((e) => say?.(String(e instanceof Error ? e.message : e))); } }, (id) => id !== 'export.xlsx' || !!d?.groups.length);
  const panels = useMemo(() => (d && !d.too_many && d.signals ? d.signals.map((name, s) => ({ name, lines: linesOf(d, s, opt) })) : []), [d, opt.part, opt.line, opt.xr, opt.xf, opt.band, opt.ma, opt.parity, th]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!tg.eps.length) return <div className="t-body" data-testid="partcmp-body" style={{ padding: 12 }}>{t('baro.partcmp.pick')}</div>;
  if (!d) return <div className="t-body" data-testid="partcmp-body" style={{ padding: 12 }}>{t('baro.partcmp.loading')}</div>;
  if (d.too_many) return <div className="t-body" data-testid="partcmp-body" data-too-many="1" style={{ padding: 12 }}>{t('baro.partcmp.tooMany', { g: d.too_many.eps, r: d.too_many.rolls })}</div>;
  // (U-185: one X window for all panels · [같은 눈금] = the window's one value range (inside the X window when [값 맞춤]) · a panel's value zoom its own)
  const xr = (view.get('partX') as [number, number] | null | undefined) ?? null, ymAll = (view.get('partY') as Record<string, [number, number]> | null | undefined) ?? {};
  const yr: [number, number] | null = opt.common ? (() => { const ys = panels.flatMap((pp) => ysIn(pp.lines, opt.autoFit !== false ? xr : null)); return ys.length ? [minOf(ys), maxOf(ys)] : null; })() : null;
  const repeat = String(opt.part ?? 'repeat') === 'repeat';
  const datumX = repeat && opt.datum !== false ? (String(opt.xr ?? 'layer') === 'pct' ? null : DATUM_LAYERS) : null;
  const legendH = 22, pw = Math.floor((size.w - 8) / 4), ph = Math.floor((size.h - legendH - 8) / 2);
  const gName = (id: string) => { const g = d.groups.find((x) => x.id === id); return g ? `${g.eq} · ${g.product}` : id; };
  const xMode = repeat ? String(opt.xr ?? 'layer') : String(opt.xf ?? 'cum');
  const xLabel = (v: number) => (xMode === 'time' ? new Date(v * 60000).toISOString().slice(5, 16).replace('T', ' ') : xMode === 'pct' || xMode === 'pos' ? `${fmt(v, 0)}%` : fmt(v, 0));
  const tipOf = (l: Line) => (l.roll ? `${gName(l.g)} · ${l.roll}` : t('baro.partcmp.groupTip', { g: gName(l.g), n: d.groups.find((x) => x.id === l.g)?.n_rolls ?? 0 }));
  return (
    <div ref={box} className="t-body" data-testid="partcmp-body" data-part={repeat ? 'repeat' : 'flow'} data-groups={d.groups.length} data-rolls={n} data-missing={d.missing.length}
      data-running={running ? 1 : 0} style={{ position: 'absolute', inset: 0, overflow: 'hidden', padding: 4 }}>
      <div className="row" data-testid="partcmp-legend" style={{ gap: 12, height: legendH, alignItems: 'center', flexWrap: 'nowrap', overflow: 'hidden' }}>
        {d.groups.map((g, gi) => (<span key={g.id} style={{ whiteSpace: 'nowrap' }}><span style={{ display: 'inline-block', width: 14, height: 4, background: color(SERIES[gi % SERIES.length]), verticalAlign: 'middle', marginRight: 4 }} />{g.eq} · {g.product} ({t('baro.partcmp.nRolls', { n: g.n_rolls })}){/* (rc6 걸음 4: the group's representative bar — the frame's quick menu for it (3D 보기 · 애니메이션 …) as [FP 연속 차트로 ▸]: no new kind) */}
          {(() => { if (!REP.on) return null; const a = repAnswer(root); if (!a) { askRep(root); return null; } const gg = a.groups[`${g.eq}|${g.product}`], rb = gg?.bar;
            if (!rb && gg?.why === 'missing') return <MakeRep root={root} id={`${g.eq}|${g.product}`} />; // (rc6 걸음 3b · S7-94 §2: the rare group without kept files)
            return rb ? (
            <button type="button" className="core-link t-body" style={{ marginLeft: 6 }} data-testid="partcmp-rep" data-uid={rb.uid} title={t('baro.rep.cmpTip', { label: rb.label, r: rb.r.toFixed(2), n: rb.n_cand })}
              onClick={(e) => p.menu({ root, kind: 'bar', id: rb.uid }, e.clientX, e.clientY)}>{t('baro.rep.cmp')}</button>) : null; })()}</span>))}
        {!repeat && <span style={{ color: color('chart-note') }}>{t('baro.partcmp.flowLegend')}</span>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(4, ${pw}px)`, gap: 0 }}>
        {repeat && opt.stack === 'ridge' ? panels.map((pp) => { const xs = pp.lines.flatMap((l) => l.xs), xa = xr?.[0] ?? xs.reduce((a, b) => Math.min(a, b), Infinity), xb = xr?.[1] ?? xs.reduce((a, b) => Math.max(a, b), -Infinity);
          return (<div key={pp.name} data-testid="partcmp-ridge-panel" data-signal={pp.name}><div className="small" style={{ paddingLeft: 4 }}>{pp.name}</div>
            <Ridge rows={pp.lines.map((l) => ({ key: l.id, label: l.roll ? l.roll.split('@')[0] : (() => { const g = d.groups.find((x) => x.id === l.g); return g ? `${g.eq} · ${g.product}` : l.g; })(), x: l.xs, y: l.ys, color: l.color }))} width={pw} height={Math.max(80, ph - 16)}
              x0={Number.isFinite(xa) ? xa : 0} x1={Number.isFinite(xb) ? xb : 1} board={color('surface-1')} ink={color('text-2')} testid="partcmp-ridge" fmt={(v: number) => v.toFixed(2)}
              onRow={(id: string) => { const l = pp.lines.find((x) => x.id === id); if (l) view.set('partSel', { g: l.g, roll: l.roll ?? d.groups.find((g) => g.id === l.g)?.rolls[0]?.roll ?? '' }); }} /></div>); })
        : panels.map((pp) => <Panel key={pp.name} name={pp.name} lines={pp.lines} w={pw} h={ph} yr={yr} datumX={datumX} sel={sel} tipOf={tipOf} xLabel={xLabel}
          nav={{ xr, setXr: (r) => view.set('partX', r), ym: opt.common ? null : ymAll[pp.name] ?? null, setYm: (r) => view.set('partY', { ...ymAll, [pp.name]: r }), tool: (opt.tool as Tool) ?? 'select', setTool: (x) => setOpt('tool', x),
            autoFit: opt.autoFit !== false, grid: opt.grid !== false, gridStep: Number(opt.gridStep ?? 0), home: () => { view.set('partX', null); view.set('partY', null); } }}
          onPick={(l) => view.set('partSel', { g: l.g, roll: l.roll ?? d.groups.find((g) => g.id === l.g)?.rolls[0]?.roll ?? '' })} />)}
      </div>
    </div>
  );
}

// ── the detail pane (S7-59a §2: 대상 = the groups' table · 선택 항목 = the line pressed · 결과 = V1 ~ V4 + a line a group) ──
function GroupsPart(p: BodyProps) {
  const { d } = usePartsData(p, `${p.win}:dt`);
  if (!d || d.too_many) return null;
  return (
    <table className="t-body" data-testid="partcmp-target" style={{ borderCollapse: 'collapse', width: '100%' }}>
      <thead><tr>{['', 'equip', 'model', 'rolls', 'bars'].map((k) => <th key={k} style={{ textAlign: 'left', fontWeight: 600 }}>{k ? t(`baro.partcmp.col.${k}`) : ''}</th>)}</tr></thead>
      <tbody>{d.groups.map((g, gi) => (
        <tr key={g.id}><td><span style={{ display: 'inline-block', width: 12, height: 12, background: color(SERIES[gi % SERIES.length]) }} /></td>
          <td>{g.eq}</td><td>{g.product}</td><td>{g.n_rolls}</td><td>{g.n_bars}</td></tr>))}</tbody>
    </table>
  );
}

function PickedPart(p: BodyProps) {
  const { d } = usePartsData(p, `${p.win}:dt`);
  const sel = (p.view.get('partSel') as Sel) ?? null;
  const g = d?.groups.find((x) => x.id === sel?.g);
  const r = g?.rolls.find((x) => x.roll === sel?.roll) ?? g?.rolls[0];
  if (!d || !g || !r) return <div className="t-body" data-testid="partcmp-picked" style={{ color: color('chart-note') }}>{t('baro.partcmp.pickLine')}</div>;
  // (the frame's quick menu for that roll — its '롤 분석 ▸ FP 연속 차트' opens on the roll itself: a pick made here would go to
  //  this window's own set, and the window's equipment would split into one FP window each)
  const toFp = (e: { clientX: number; clientY: number }) => { p.menu({ root: p.resolved.units[0]?.ref.root ?? '', kind: 'roll', id: `${g.eq}|${g.product}|${r.roll}` }, e.clientX, e.clientY); };
  return (
    <div className="t-body" data-testid="partcmp-picked" data-roll={r.roll}>
      <div style={{ fontWeight: 600 }}>{g.eq} · {g.product} · {r.roll}</div>
      <div>{t('baro.partcmp.pickedLine', { b: r.n_bars, a: r.repeat.agree.filter((x) => x != null).length ? fmt(median(r.repeat.agree), 0) : '–' })}</div>
      <button type="button" className="core-btn t-body" data-testid="partcmp-tofp" style={{ marginTop: 6 }} onClick={toFp}>{t('baro.partcmp.toFp')}</button>
    </div>
  );
}


/** '결과' (rc10 #27 · 차례 32 · U-187): a block a group — the numbers its line was made of as small pictures: 반복의 크기 as a bar
 *  (one scale over the groups — the largest = full · µm beside it) · 일치도(V2) · 반복의 몫(V1) as gauges on 0 ~ 100 % with the
 *  read line's own marks (60 % · 10 %) as ticks · 흐름의 공통(V4) its one words line · the table below as it was · V3 as three
 *  bars (µm · one scale · the pairs in balloons) · the read line. */
const PC_W = 110;
function PcRow({ label, value, children, testid, data }: { label: string; value: string; children: ReactNode; testid: string; data: Record<string, string | number> }) {
  return (<>
    <span className="t-label" title={label} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
    <svg width={PC_W} height={12} data-testid={testid} data-w={PC_W} {...Object.fromEntries(Object.entries(data).map(([k, v]) => [`data-${k}`, v]))} style={{ display: 'block' }}>{children}</svg>
    <span className="t-label" style={{ color: 'var(--text-1)', whiteSpace: 'nowrap' }}>{value}</span>
  </>);
}
function PcGauge({ v, tick, fill }: { v: number; tick: number; fill: string }) {
  const f = Number.isFinite(v) ? Math.max(0, Math.min(100, v)) / 100 : 0;
  return (<>
    <rect x={0} y={1} width={PC_W} height={10} rx={2} fill="currentColor" fillOpacity={0.15} />
    <rect data-testid="partcmp-r-fill" x={0} y={1} width={f * PC_W} height={10} rx={2} fill={fill} />
    <line data-testid="partcmp-r-tick" data-v={tick} x1={(tick / 100) * PC_W} x2={(tick / 100) * PC_W} y1={0} y2={12} stroke="var(--text-1)" strokeWidth={1.5}><title>{t('baro.partcmp.r.tick', { v: tick })}</title></line>
  </>);
}
function ResultPart(p: BodyProps) {
  const { d } = usePartsData(p, `${p.win}:dt`);
  if (!d || d.too_many || !d.groups.length) return null;
  const v3 = d.v3;
  const n0 = (x: Num) => (x == null ? '–' : fmt(x, 0));
  const pc = (x: number) => (Number.isNaN(x) ? '–' : `${fmt(x, 0)} %`);
  const nums = d.groups.map((g) => ({ rep: repSize(g.repeat.R), agree: median(g.v2), v1: median(g.v1.map((x) => x.R)) }));
  const repLen = scaleLens(nums.map((x) => x.rep), PC_W);
  const v3v = [v3.rolls, v3.eqs_same_model, v3.models_same_eq].map((x) => (x == null ? NaN : x)), v3Len = scaleLens(v3v, PC_W);
  const v3p = [v3.pairs?.rolls ?? 0, v3.pairs?.eqs_same_model ?? 0, v3.pairs?.models_same_eq ?? 0];
  const grid = { display: 'grid', gridTemplateColumns: `minmax(0, max-content) ${PC_W}px max-content`, columnGap: 6, rowGap: 3, alignItems: 'center' } as const;
  return (
    <div className="t-body" data-testid="partcmp-result">
      <div style={{ color: color('chart-note'), marginBottom: 6 }}>{t('baro.partcmp.resultHead')}</div>
      {d.groups.map((g, gi) => {
        const c = color(SERIES[gi % SERIES.length]), x = nums[gi];
        const v4 = g.v4.judged ? t('baro.partcmp.v4', { c: fmt(median(g.v4.common), 0), h: g.v4.chance ? fmt(median(g.v4.chance), 0) : '–' }) + (g.v4.clear && g.v4.clear.every((y) => y === false) ? ` — ${t('baro.partcmp.v4none')}` : '') : g.v4.why ?? '–';
        return (
          <div key={g.id} data-testid="partcmp-groupline" data-g={g.id} data-rep={x.rep} data-agree={x.agree} data-v1={x.v1} style={{ marginBottom: 8 }}>
            <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><span style={{ display: 'inline-block', width: 12, height: 12, background: c, marginRight: 6, verticalAlign: 'middle' }} />{g.eq} · {g.product}</div>
            <div style={grid}>
              <PcRow label={t('baro.partcmp.r.size')} value={Number.isFinite(x.rep) ? `${fmt(x.rep, 1)} µm` : '–'} testid="partcmp-r-size" data={{ v: Number.isFinite(x.rep) ? x.rep : '' }}>
                <title>{`${t('baro.partcmp.r.size')} ${Number.isFinite(x.rep) ? fmt(x.rep, 1) : '–'} µm`}</title><rect data-testid="partcmp-r-sizebar" x={0} y={1} width={repLen[gi]} height={10} rx={2} fill={c} /></PcRow>
              <PcRow label={t('baro.partcmp.r.agree')} value={pc(x.agree)} testid="partcmp-r-agree" data={{ v: Number.isNaN(x.agree) ? '' : x.agree }}><PcGauge v={x.agree} tick={60} fill={c} /></PcRow>
              <PcRow label={t('baro.partcmp.r.v1')} value={pc(x.v1)} testid="partcmp-r-v1" data={{ v: Number.isNaN(x.v1) ? '' : x.v1 }}><PcGauge v={x.v1} tick={10} fill={c} /></PcRow>
            </div>
            <div className="t-label" data-testid="partcmp-r-v4">{`${t('baro.partcmp.r.v4')} ${v4}`}</div>
          </div>);
      })}
      {d.groups.map((g) => (/* (S7-61 §3-3: a small table a group — signal × the four shares) */
        <table key={`t${g.id}`} style={{ borderCollapse: 'collapse', marginTop: 6 }} data-testid="partcmp-v1v2">
          <caption style={{ textAlign: 'left', fontWeight: 600 }}>{g.eq} · {g.product}</caption>
          <thead><tr>{['signal', 'rep', 'start', 'inside', 'agree'].map((k) => <th key={k} style={{ textAlign: k === 'signal' ? 'left' : 'right', padding: '0 6px', fontWeight: 600 }}>{t(`baro.partcmp.col.${k}`)}</th>)}</tr></thead>
          <tbody>{d.signals.map((s, i) => (
            <tr key={s}><td style={{ whiteSpace: 'nowrap', padding: '0 6px' }}>{s}</td>
              {[g.v1[i].R, g.v1[i].D, g.v1[i].e, g.v2[i]].map((x, k) => <td key={k} style={{ textAlign: 'right', padding: '0 6px' }}>{n0(x)}</td>)}</tr>))}</tbody>
        </table>))}
      <div data-testid="partcmp-v3" style={{ marginTop: 8 }}>
        <div className="t-label">{t('baro.partcmp.r.v3')}</div>
        <div style={grid}>
          {(['v3r', 'v3e', 'v3m'] as const).map((k, i) => (
            <PcRow key={k} label={t(`baro.partcmp.r.${k}`)} value={Number.isFinite(v3v[i]) ? `${fmt(v3v[i], 2)} µm` : '–'} testid="partcmp-r-v3" data={{ k, v: Number.isFinite(v3v[i]) ? v3v[i] : '', pairs: v3p[i] }}>
              <title>{`${t(`baro.partcmp.r.${k}`)} ${Number.isFinite(v3v[i]) ? fmt(v3v[i], 2) : '–'} µm · ${t('baro.partcmp.r.pairs', { n: v3p[i] })}`}</title>
              <rect x={0} y={1} width={v3Len[i]} height={10} rx={2} fill="var(--text-2)" /></PcRow>))}
        </div>
      </div>
      <div style={{ color: color('chart-note'), marginTop: 6 }}>{t('baro.partcmp.read')}</div>
    </div>
  );
}

export const PARTCMP_DETAIL: DetailParts = { target: GroupsPart, picked: PickedPart, result: ResultPart };
