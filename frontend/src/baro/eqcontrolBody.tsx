// 7단계 차례 3 걸음 5 (S7_차례3_걸음5_걸음0_관리도): 관리도 — one equipment's rolls in time order (rc8's timeline roll values),
// the centre and ± 3σ limits from its earlier rolls (I-MR), the EWMA (an option), rc8's change point (a dashed line with
// 'before → after'), the equipment records (lines, as on the timeline). A point: the tooltip (roll · model · time · value);
// a click picks it in the window; a right click is the roll's quick menu. One equipment at a time (paged).
import { MATRIX_METRIC, setOptCarry } from './optCarry';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useResult } from '../core/results';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { shownLimits, beforeAfterQuestion, beforeAfterWords, type BeforeAfter, CONTROL_METRICS, type Control, controlQuestion, scales } from './eqview/control';
import { niceTicks, timeTicks } from '../views/timeline/rows';
import { ctlScale } from './eqResultPics';
import { type EquipRecords, recordsQuestion } from './eqview/timelineMarks';
import { FPRUN_OPTIONS } from './fprunOptions';
import { useChartNav } from '../lib/useChartNav';
import type { Tool } from '../lib/interaction';
import type { CommandDef } from '../core/commands/types';
import { kindTab } from '../core/windows/optionCommands';
import { useWindowHandlers } from '../core/app/handlers';

export const EQCONTROL_OPTIONS: OptionDef[] = [
  { key: 'metric', term: 'baro.opt.eqcontrol.metric', scope: 'window', type: 'pick', toolsOne: true, initial: 'final_margin', calc: true, onTarget: 'keep', place: { tools: 5, menu: true },
    values: CONTROL_METRICS.map((id) => ({ id, term: `baro.opt.eqcontrol.metric.${id}` })) },
  // (rc5 #2 · S7-67 답 3: 자동 = two models or more, each 8 rolls or more → each model its own limits; else the equipment whole)
  { key: 'limits', term: 'baro.opt.eqcontrol.limits', scope: 'window', type: 'pick', toolsOne: true, initial: 'rule', calc: true, onTarget: 'keep', place: { tools: 7, menu: true }, // (ids not 'auto' · 'model' — core holds those words · L-2)
    values: [{ id: 'rule', term: 'baro.opt.eqcontrol.limits.rule' }, { id: 'eq', term: 'baro.opt.eqcontrol.limits.eq' }, { id: 'each', term: 'baro.opt.eqcontrol.limits.each' }] },
  { key: 'ewma', term: 'baro.opt.eqcontrol.ewma', scope: 'window', type: 'flag', initial: false, calc: false, onTarget: 'keep', place: { tools: 10, menu: true } },
  // (걸음 3 · S7-45 §2-3: a record's before / after — the rolls a side)
  { key: 'ban', term: 'baro.opt.eqcontrol.ban', scope: 'window', type: 'pick', toolsOne: true, initial: '4', calc: true, onTarget: 'keep', place: { tools: 15, menu: true },
    values: [{ id: '4', term: 'baro.opt.eqcontrol.ban.4' }, { id: '8', term: 'baro.opt.eqcontrol.ban.8' }, { id: 'between', term: 'baro.opt.eqcontrol.ban.all' }] }, // (not 'all' — core holds that word · L-2)
  // (U-185 · 검토 S7-95a §2-1: the FP continuous chart's controls — its options exactly)
  ...['tool', 'autoFit', 'grid'].map((k) => FPRUN_OPTIONS.find((o) => o.key === k)!),
];
/** U-185: 전체 보기 · 값 맞춤 (the FP continuous chart's words · the window's handlers). */
export const EQCONTROL_COMMANDS: CommandDef[] = [
  { id: 'eqcontrol.full', term: 'baro.cmd.fprun.full', one: 'baro.cmd.fprun.fullOne', icon: 'fit', scope: 'window', needs: 'view', place: { ribbon: { tab: kindTab('eqcontrol'), group: 'baro.cmd.fprun.g.look' }, tools: 60, search: true } },
  { id: 'eqcontrol.valueFit', term: 'baro.cmd.fprun.valueFit', one: 'baro.cmd.fprun.valueFitOne', icon: 'fity', scope: 'window', needs: 'view', place: { ribbon: { tab: kindTab('eqcontrol'), group: 'baro.cmd.fprun.g.look' }, menu: 'other', tools: 70, search: true } },
];

const RECORD_KIND: Record<string, string> = { stop: '긴 정지 (사유)', maintenance: '유지보수', camera: '카메라 조정', consumable: '소모품 교체', other: '기타' }; // (rc8 원인 분석's words)
const num = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toFixed(3));
const when = (s: string) => s.replace('T', ' ').slice(0, 16);

export function EqcontrolBody({ resolved, opt, win, tip, menu, view, setOpt }: BodyProps) {
  const th = theme();
  const ref = resolved.units[0]?.ref ?? null;
  const root = ref?.root ?? '', eq = ref?.kind === 'eq' ? ref.id : null;
  const metric = typeof opt.metric === 'string' ? opt.metric : 'final_margin'; // (검토 S7-145 §2: first a metric that moves)
  const carryMetric = () => { const m = MATRIX_METRIC[metric]; if (m) setOptCarry({ kinds: ['rollmatrix'], opts: { metric: m }, from: t('baro.kind.eqcontrol'), what: t(`baro.opt.eqcontrol.metric.${metric}`) }); };
  const limits = opt.limits === 'eq' ? 'eq' : opt.limits === 'each' ? 'model' : 'auto'; // (the server's words)
  const q = useMemo(() => (root && eq ? controlQuestion(root, resolved.key, eq, metric, limits) : null), [root, eq, metric, limits, resolved.key]);
  const rq = useMemo(() => (root && eq ? recordsQuestion(root, resolved.key, [eq]) : null), [root, eq, resolved.key]);
  const r = useResult(win, q, 'sum'), rr = useResult(`${win}:records`, rq, 'sum');
  const c = (r.cell?.data ?? null) as Control | null;
  // (U-185 · 검토 S7-95a: the FP continuous chart's controls — the time window and the value window are the window's view (kept);
  //  the hook is above the early returns — it reads the drawing's scales from `geo` (set where they are made))
  const ctlX = (view.get('eqcontrol.x') as [number, number] | null | undefined) ?? null, ctlY = (view.get('eqcontrol.y') as [number, number] | null | undefined) ?? null;
  const geo = useRef<{ s: ReturnType<typeof scales> | null; w: number; plotH: number }>({ s: null, w: 0, plotH: 0 });
  const navBox = useRef<HTMLDivElement | null>(null), nrect = () => navBox.current?.getBoundingClientRect() ?? null;
  const home = () => { view.set('eqcontrol.x', null); view.set('eqcontrol.y', null); };
  const { ref: navRef } = useChartNav({ axis: 'x', full: geo.current.s?.full ?? [0, 1], range: ctlX, setRange: (x) => view.set('eqcontrol.x', x), minSpan: 3600e3,
    tool: (opt.tool as Tool) ?? 'select', setTool: (x) => setOpt('tool', x), name: 'eqcontrol',
    unitAt: (cx) => { const g = geo.current, r0 = nrect(); if (!g.s || !r0) return 0; const { win: wn, pad } = g.s; return wn[0] + ((cx - r0.left - pad.l) / Math.max(1, g.w - pad.l - pad.r)) * (wn[1] - wn[0]); },
    valueZone: (_t, cx) => { const g = geo.current, r0 = nrect(); return !!g.s && !!r0 && cx - r0.left < g.s.pad.l; },
    valueAt: (_cx, cy) => { const g = geo.current, r0 = nrect(); if (!g.s || !r0) return 0; const { lo, hi, pad } = g.s; return lo + (1 - (cy - r0.top - pad.t) / Math.max(1, g.plotH - pad.t - pad.b)) * (hi - lo); },
    onValueZoom: (f, at) => { const s0 = geo.current.s; if (!s0) return; const c0 = at ?? (s0.lo + s0.hi) / 2, k = Math.max(0.05, Math.min(20, f)); view.set('eqcontrol.y', [c0 - (c0 - s0.lo) * k, c0 + (s0.hi - c0) * k]); },
    onValuePan: (dPx) => { const g = geo.current; if (!dPx || !g.s) return; const du = (dPx / Math.max(1, g.plotH - g.s.pad.t - g.s.pad.b)) * (g.s.hi - g.s.lo); view.set('eqcontrol.y', [g.s.lo + du, g.s.hi + du]); },
    onHomeAll: home });
  useWindowHandlers(win, { 'eqcontrol.full': home, 'eqcontrol.valueFit': () => view.set('eqcontrol.y', null) });
  const recs = ((rr.cell?.data ?? null) as EquipRecords | null)?.records[eq ?? ''] ?? [];
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: 320 });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.max(320, el.clientWidth), h: Math.max(200, el.clientHeight) }));
    ro.observe(el); return () => ro.disconnect();
  }, [!!c, c?.few]); // (the box is another element once the answer comes)
  // (rc5 #3: the points pressed are the window's view — the detail pane's '선택 항목' reads them; another equipment: none)
  const pv = view.get('eqcontrol.picked') as { eq: string; keys: string[] } | undefined;
  const picked = pv && pv.eq === eq ? pv.keys : [];
  const setPicked = (f: (s0: string[]) => string[]) => { if (eq) view.set('eqcontrol.picked', { eq, keys: f(picked) }); };
  // (걸음 3: a record pressed → its before / after over these rolls)
  const [recAt, setRecAt] = useState<string | null>(null);
  useEffect(() => setRecAt(null), [eq]);
  const ban = opt.ban === '8' ? '8' : opt.ban === 'between' ? 'all' : '4'; // (the server's n: 4 · 8 · all)
  const bq = useMemo(() => (root && eq && recAt ? beforeAfterQuestion(root, resolved.key, eq, metric, recAt, ban) : null), [root, eq, recAt, metric, ban, resolved.key]);
  const br = useResult(`${win}:ba`, bq, 'sum');
  const ba = recAt ? ((br.cell?.data ?? null) as BeforeAfter | null) : null;
  if (!eq) return null; // (the frame says '탐색기에서 선택하면 그립니다')
  const col = (n: string) => color(n, th);
  const words = t(`baro.opt.eqcontrol.metric.${metric}`);
  if (!c) return <div ref={box} className="small muted" data-testid="eqcontrol-body" data-eq={eq} style={{ position: 'absolute', inset: 0, padding: 12 }}>{t('baro.eqcontrol.loading')}</div>;
  if (c.few) return <div ref={box} className="small" data-testid="eqcontrol-body" data-eq={eq} data-few="1" style={{ position: 'absolute', inset: 0, padding: 12 }}>{t('baro.eqcontrol.few', { need: c.need ?? 8, n: c.n })}</div>;
  // (검토 S7-145 §2: every roll the same value — no variation to chart: said so, with the way to a metric that moves)
  const vals = c.points.map((p) => p.v).filter((v) => v != null && Number.isFinite(v));
  if (vals.length && vals.every((v) => v === vals[0])) return (
    <div ref={box} className="small" data-testid="eqcontrol-body" data-eq={eq} data-metric={metric} data-flat="1" style={{ position: 'absolute', inset: 0, padding: 12 }}>
      {t('baro.eqcontrol.flat', { what: words, v: num(vals[0]), unit: c.unit })}
      {metric !== 'final_margin' && <> <button type="button" className="core-btn t-body" data-testid="eqcontrol-flat-go" onClick={() => setOpt('metric', 'final_margin')}>{t('baro.eqcontrol.flatGo')}</button></>}
    </div>);
  const s = scales(c, size.w, size.h - 28, undefined, { t: ctlX, v: ctlY, fit: opt.autoFit !== false });
  geo.current = { s, w: size.w, plotH: size.h - 28 };
  const rollKey = (p: { roll: string; product: string }) => `${eq}|${p.product}|${p.roll}`;
  // (rc5 #2 · S7-67 답 3: the models — a colour each (the points always) · each model's own limits when split)
  const models = [...new Set(c.points.map((p) => p.product))];
  const mcol = (m: string) => col(`series-${(models.indexOf(m) % 8) + 1}`);
  // (S7-75 §2: '모델마다' asked but every model under the server's 8 rolls — the equipment's limits drawn, and said so in the head)
  const { split, eachFew } = shownLimits(c, models);
  const outRolls = new Set(split ? Object.values(c.by_model!).flatMap((m) => (m.out ?? []).map((i) => m.points[i]?.roll)) : []);
  const out = new Set(split ? c.points.flatMap((p, i) => (outRolls.has(p.roll) ? [i] : [])) : c.out ?? []);
  const changes = c.points.flatMap((p, i) => (i > 0 && c.points[i - 1].product !== p.product ? [p] : []));
  const plotH = size.h - 28, x0 = s.pad.l, x1 = size.w - s.pad.r, yTop = s.pad.t, yBot = plotH - s.pad.b;
  const tt = timeTicks(s.tmin, s.tmax, x1 - x0), yt = niceTicks(s.lo, s.hi, 6); // (S7-40 §2: the timeline's time rule · round values with a faint grid)
  const md = (t: number) => { const d = new Date(t); return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const hm = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  return (
    <div ref={box} className="baro-eqcontrol" data-testid="eqcontrol-body" data-eq={eq} data-metric={metric} data-n={c.n} data-out={out.size} data-change={split ? '' : c.change?.roll ?? ''} data-limits={eachFew ? 'eq-few' : c.limits ?? 'eq'} data-models={models.length} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div className="small" data-testid="eqcontrol-line" style={{ height: 24, padding: '4px 8px', color: col('text-2') }}>
        {split ? t('baro.eqcontrol.lineByModel', { what: words, unit: c.unit, out: out.size }) : t('baro.eqcontrol.line', { what: words, unit: c.unit, base: c.base_n ?? 0, c: num(c.centre ?? 0), s3: num(3 * (c.sigma ?? 0)), out: out.size })}
        {split ? ` · ${t('baro.eqcontrol.byModel', { n: models.length })}` : c.change ? ` · ${t('baro.eqcontrol.change', { at: when(c.change.t0), a: num(c.change.before), b: num(c.change.after) })}` : ` · ${t('baro.eqcontrol.nochange')}`}
        {!split && models.length > 1 ? ` · ${t('baro.eqcontrol.mixed', { n: models.length })}` : ''}
        {eachFew && <span data-testid="eqcontrol-each-few" style={{ color: col('text-1') }}>{` · ${t('baro.eqcontrol.eachFew', { n: 8 })}`}</span>}
        {' '}<span className="muted" data-testid="eqcontrol-help" style={{ cursor: 'help' }} title={t('baro.eqcontrol.help')}>[?]</span>{/* (검토 S7-41a §2-3) */}
      </div>
      {recAt && ( /* (걸음 3: the record's before / after — the words never say '효과 없음'; the caution always) */
        <div className="small" data-testid="eqcontrol-ba-line" data-judged={ba ? (ba.judged ? 1 : 0) : ''} style={{ height: 0, overflow: 'visible', position: 'relative', top: -2, padding: '0 8px', color: col('text-1'), zIndex: 1 }}>
          <span style={{ background: col('surface-1'), padding: '1px 4px' }}>{when(recAt)} {t('baro.eqcontrol.ba.head')} — {ba ? (() => { const w = beforeAfterWords(ba, num); return t(w.key, w.slots); })() : t('baro.eqcontrol.loading')}{ba?.straddle?.length ? ` · ${t('baro.eqcontrol.ba.straddle', { n: ba.straddle.length })}` : ''}
            {' '}· {t('baro.eqcontrol.ba.note')} <span className="muted" style={{ cursor: 'help' }} title={t('baro.eqcontrol.ba.help')}>[?]</span></span>
        </div>)}
      <div ref={(el) => { navBox.current = el; navRef(el); }} data-zoom-guard data-testid="eqcontrol-nav" data-x={ctlX ? ctlX.map((v) => String(Math.round(v))).join('~') : ''} data-y={`${s.lo.toFixed(4)}~${s.hi.toFixed(4)}`} style={{ touchAction: 'none' }}>
      <svg width={size.w} height={size.h - 28} role="img" aria-label={t('baro.kind.eqcontrol')} data-testid="eqcontrol-svg">
        <defs><clipPath id={`ec-clip-${win}`}><rect x={s.pad.l} y={0} width={Math.max(0, size.w - s.pad.l - s.pad.r)} height={size.h - 28} /></clipPath></defs>
        <rect x={s.pad.l} y={s.pad.t} width={Math.max(0, size.w - s.pad.l - s.pad.r)} height={Math.max(0, size.h - 28 - s.pad.t - s.pad.b)} fill="none" stroke={col('stroke-1')} />
        {yt.map((v) => <g key={`y${v}`} data-testid="eqcontrol-ytick">{opt.grid !== false && <line x1={x0} x2={x1} y1={s.y(v)} y2={s.y(v)} stroke={col('stroke-1')} />}
          <text x={x0 - 4} y={s.y(v)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill={col('text-3')}>{num(v)}</text></g>)}
        <g clipPath={`url(#ec-clip-${win})`}>
        {tt.days.map((t) => <g key={`d${t}`} data-testid="eqcontrol-day"><line x1={s.x(t)} x2={s.x(t)} y1={yTop} y2={yBot} stroke={col('stroke-2')} />
          <text x={s.x(t) + 3} y={yBot + 14} fontSize={11} fill={col('text-2')}>{md(t)}</text></g>)}
        {tt.hours.map((t) => <g key={`h${t}`}><line x1={s.x(t)} x2={s.x(t)} y1={yTop} y2={yBot} stroke={col('stroke-1')} strokeDasharray="1 3" />
          <text x={s.x(t) + 3} y={yBot + 14} fontSize={10} fill={col('text-3')}>{hm(t)}</text></g>)}
        {!split && ([['ucl', c.ucl], ['centre', c.centre], ['lcl', c.lcl]] as const).map(([k, v]) => v != null && <text key={k} x={x1 - 2} y={s.y(v) - 3} textAnchor="end" fontSize={10} fill={k === 'centre' ? col('text-2') : col('rank-5')}>{num(v)}</text>)}
        {split && models.map((m) => { const mc = c.by_model![m]; return mc && !mc.few && mc.ucl != null && mc.lcl != null && mc.centre != null && (
          <g key={`m${m}`} data-testid="eqcontrol-model-limits" data-model={m}>
            <line x1={s.pad.l} x2={size.w - s.pad.r} y1={s.y(mc.ucl)} y2={s.y(mc.ucl)} stroke={mcol(m)} strokeDasharray="5 3" />
            <line x1={s.pad.l} x2={size.w - s.pad.r} y1={s.y(mc.lcl)} y2={s.y(mc.lcl)} stroke={mcol(m)} strokeDasharray="5 3" />
            <line x1={s.pad.l} x2={size.w - s.pad.r} y1={s.y(mc.centre)} y2={s.y(mc.centre)} stroke={mcol(m)} strokeOpacity={0.7} /></g>); })}
        {changes.map((p) => { const x = s.x(Date.parse(p.t0)); return <line key={`mc${p.roll}`} data-testid="eqcontrol-model-change" x1={x} x2={x} y1={s.pad.t} y2={size.h - 28 - s.pad.b} stroke={mcol(p.product)} strokeDasharray="2 2" strokeOpacity={0.8}><title>{t('baro.eqcontrol.modelChange', { m: p.product })}</title></line>; })}
        {!split && c.ucl != null && <line data-testid="eqcontrol-ucl" x1={s.pad.l} x2={size.w - s.pad.r} y1={s.y(c.ucl)} y2={s.y(c.ucl)} stroke={col('rank-5')} strokeDasharray="5 3" />}
        {!split && c.lcl != null && <line data-testid="eqcontrol-lcl" x1={s.pad.l} x2={size.w - s.pad.r} y1={s.y(c.lcl)} y2={s.y(c.lcl)} stroke={col('rank-5')} strokeDasharray="5 3" />}
        {!split && c.centre != null && <line data-testid="eqcontrol-centre" x1={s.pad.l} x2={size.w - s.pad.r} y1={s.y(c.centre)} y2={s.y(c.centre)} stroke={col('text-2')} />}
        {c.base_n != null && c.points[c.base_n - 1] && (() => { const x = s.x(Date.parse(c.points[c.base_n - 1].t0)); return <line x1={x} x2={x} y1={s.pad.t} y2={size.h - 28 - s.pad.b} stroke={col('stroke-2')} strokeDasharray="1 3"><title>{t('baro.eqcontrol.base', { n: c.base_n })}</title></line>; })()}
        {recs.map((rec) => { const x = s.x(Date.parse(rec.at)); return Number.isFinite(x) && x >= s.pad.l && (
          <g key={rec.id} data-testid="eqcontrol-record"><line x1={x} x2={x} y1={s.pad.t} y2={size.h - 28 - s.pad.b} stroke={col('text-2')} strokeWidth={1.5} />
            <line x1={x} x2={x} y1={s.pad.t} y2={size.h - 28 - s.pad.b} stroke="transparent" strokeWidth={9} style={{ cursor: 'pointer' }} data-testid="eqcontrol-record-hit" data-at={rec.at}
              data-nav-skip onClick={() => setRecAt((a) => (a === rec.at ? null : rec.at))}><title>{`${when(rec.at)} · ${RECORD_KIND[rec.kind] ?? rec.kind}${rec.memo ? ` — ${rec.memo}` : ''} — ${t('baro.eqcontrol.ba.pick')}`}</title></line></g>); })}
        {ba?.judged && ba.t_before && ba.t_after && ba.mean_before != null && ba.mean_after != null && ( /* (걸음 3: the two sides' means over their rolls) */
          <g data-testid="eqcontrol-ba">
            <line x1={s.x(Date.parse(ba.t_before[0]))} x2={s.x(Date.parse(ba.t_before[1]))} y1={s.y(ba.mean_before)} y2={s.y(ba.mean_before)} stroke={col('rank-2')} strokeWidth={4} strokeOpacity={0.8} />
            <line x1={s.x(Date.parse(ba.t_after[0]))} x2={s.x(Date.parse(ba.t_after[1]))} y1={s.y(ba.mean_after)} y2={s.y(ba.mean_after)} stroke={col('rank-4')} strokeWidth={4} strokeOpacity={0.8} />
          </g>)}
        {!split && c.change && (() => { const x = s.x(Date.parse(c.change.t0)); return (
          <g data-testid="eqcontrol-cp"><line x1={x} x2={x} y1={s.pad.t} y2={size.h - 28 - s.pad.b} stroke={col('accent')} strokeDasharray="6 4" strokeWidth={1.5} />
            <text x={x + 4} y={s.pad.t + 12} fontSize={11} fill={col('accent')}>{`${num(c.change.before)} → ${num(c.change.after)}`}</text></g>); })()}
        <polyline points={c.points.map((p) => `${s.x(Date.parse(p.t0))},${s.y(p.v)}`).join(' ')} fill="none" stroke={col('text-3')} strokeWidth={1} />
        {opt.ewma === true && c.ewma && (
          <g data-testid="eqcontrol-ewma"><polyline points={c.points.map((p, i) => `${s.x(Date.parse(p.t0))},${s.y(c.ewma![i])}`).join(' ')} fill="none" stroke={col('accent')} strokeWidth={2} />
            {c.ewma_ucl != null && <line x1={s.pad.l} x2={size.w - s.pad.r} y1={s.y(c.ewma_ucl)} y2={s.y(c.ewma_ucl)} stroke={col('accent')} strokeDasharray="2 3" />}
            {c.ewma_lcl != null && <line x1={s.pad.l} x2={size.w - s.pad.r} y1={s.y(c.ewma_lcl)} y2={s.y(c.ewma_lcl)} stroke={col('accent')} strokeDasharray="2 3" />}</g>)}
        {c.points.map((p, i) => {
          const k = rollKey(p), on = picked.includes(k), bad = out.has(i);
          return <circle key={k + i} data-testid="eqcontrol-pt" data-roll={p.roll} data-model={p.product} data-out={bad ? 1 : 0} data-picked={on ? 1 : 0} cx={s.x(Date.parse(p.t0))} cy={s.y(p.v)} r={on ? 6 : 4}
            fill={bad ? col('rank-5') : models.length > 1 ? mcol(p.product) : col('surface-1')} stroke={bad ? col('rank-5') : on ? col('accent') : models.length > 1 ? mcol(p.product) : col('text-1')} strokeWidth={on ? 2.5 : 1.5} style={{ cursor: 'pointer' }}
            onMouseMove={(e) => tip([`${p.roll.split('@')[0]} · ${p.product}`, when(p.t0), `${words} ${num(p.v)} ${c.unit}`.trim(), ...(bad ? [t('baro.eqcontrol.outside')] : [])], e.clientX, e.clientY)}
            onMouseLeave={() => tip(null, 0, 0)}
            onClick={(e) => setPicked((s0) => (e.ctrlKey || e.metaKey ? (s0.includes(k) ? s0.filter((x) => x !== k) : s0.concat(k)) : s0.length === 1 && s0[0] === k ? [] : [k]))}
            data-nav-skip onContextMenu={(e) => { e.preventDefault(); tip(null, 0, 0); carryMetric(); menu({ root, kind: 'roll', id: k }, e.clientX, e.clientY); }} />; // (E13: its metric → the roll matrix opened from the menu)
        })}
        </g>
      </svg>
      </div>
    </div>
  );
}

/** rc5 #3 (S7_설비원인 §1 — 관리도의 세 탭): the same question as the body (the store answers once). */
function useControl(p: BodyProps) {
  const ref = p.resolved.units[0]?.ref ?? null;
  const root = ref?.root ?? '', eq = ref?.kind === 'eq' ? ref.id : null;
  const metric = typeof p.opt.metric === 'string' ? p.opt.metric : 'final_margin';
  const limits = p.opt.limits === 'eq' ? 'eq' : p.opt.limits === 'each' ? 'model' : 'auto';
  const q = useMemo(() => (root && eq ? controlQuestion(root, p.resolved.key, eq, metric, limits) : null), [root, eq, metric, limits, p.resolved.key]);
  const r = useResult(p.win, q, 'sum');
  return { eq, metric, c: (r.cell?.data ?? null) as Control | null };
}
const modelsOf = (c: Control) => [...new Set(c.points.map((p) => p.product))];
/** The rolls outside — by the limits the body draws (shownLimits: '모델마다' with every model few → the equipment's). */
const outOf = (c: Control): Set<number> => {
  if (shownLimits(c, modelsOf(c)).split && c.by_model) { const rolls = new Set(Object.values(c.by_model).flatMap((m) => (m.out ?? []).map((i) => m.points[i]?.roll))); return new Set(c.points.flatMap((x, i) => (rolls.has(x.roll) ? [i] : []))); }
  return new Set(c.out ?? []);
};
/** '선택 항목': the points pressed — each roll's model · time · value (and whether outside). */
export function EqcontrolPicked(p: BodyProps) {
  const { eq, metric, c } = useControl(p);
  const pv = p.view.get('eqcontrol.picked') as { eq: string; keys: string[] } | undefined;
  if (!eq || !c || c.few) return null;
  const keys = pv && pv.eq === eq ? pv.keys : [];
  const out = outOf(c), words = t(`baro.opt.eqcontrol.metric.${metric}`);
  const rows = c.points.flatMap((x, i) => (keys.includes(`${eq}|${x.product}|${x.roll}`) ? [{ x, bad: out.has(i) }] : []));
  if (!rows.length) return <div className="t-body muted" data-testid="eqcontrol-picked" data-n={0} style={{ padding: '0 12px' }}>{t('baro.eqcontrol.pickHint')}</div>;
  return (
    <table className="t-body" data-testid="eqcontrol-picked" data-n={rows.length} style={{ borderCollapse: 'collapse', width: 'calc(100% - 24px)', margin: '0 12px' }}>
      <thead><tr><th className="t-label" style={{ textAlign: 'left' }}>{t('baro.eqcontrol.col.roll')}</th><th className="t-label" style={{ textAlign: 'left' }}>{t('baro.eqcontrol.col.when')}</th><th className="t-label" style={{ textAlign: 'right' }}>{words}</th></tr></thead>
      <tbody>{rows.map(({ x, bad }) => <tr key={x.roll}><td>{x.roll.split('@')[0]} · {x.product}</td><td>{when(x.t0)}</td><td style={{ textAlign: 'right', fontWeight: bad ? 700 : 400 }}>{num(x.v)} {c.unit}{bad ? ` — ${t('baro.eqcontrol.outside')}` : ''}</td></tr>)}</tbody>
    </table>);
}
/** '결과' (rc10 #23 · 차례 24): a small control strip — the rolls in the chart's order (even steps) · the limits as the body draws
 *  them (one band lcl ~ ucl with its centre · '모델마다' each model's dashed lines in its colour — its words in the balloon) · the
 *  rolls outside red (= '한계 밖 롤 n') · the change point a dashed mark (its words in the balloon) · the words of the rolls
 *  outside behind 자세히 · '읽는 법' one line. The same points, limits and change the words used (nothing new). */
const CTL_W = 232, CTL_H = 76, CTL_PAD = { l: 4, r: 4, t: 6, b: 6 };
export function EqcontrolResult(p: BodyProps) {
  const { eq, metric, c } = useControl(p);
  if (!eq || !c || c.few) return null;
  const col = (n: string) => color(n, theme());
  const outI = outOf(c), out = [...outI].map((i) => c.points[i]).filter(Boolean), words = t(`baro.opt.eqcontrol.metric.${metric}`);
  const models = c.models ? Object.entries(c.models) : [], mList = modelsOf(c), split = shownLimits(c, mList).split;
  const mcol = (m: string) => col(`series-${(mList.indexOf(m) % 8) + 1}`);
  const modelWords = models.map(([m, n]) => { const mc = c.by_model?.[m];
    return `${m} · ${t('baro.ed.rollsN', { n })}${mc && !mc.few && mc.centre != null ? ` · ${words} ${num(mc.centre)} ± ${num(3 * (mc.sigma ?? 0))}` : c.limits === 'model' ? ` · ${t('baro.eqcontrol.res.modelFew')}` : ''}`; });
  const lims: { m: string | null; ucl: number; lcl: number; centre: number | null }[] = split
    ? Object.entries(c.by_model ?? {}).flatMap(([m, mc]) => (!mc.few && mc.ucl != null && mc.lcl != null ? [{ m, ucl: mc.ucl, lcl: mc.lcl, centre: mc.centre ?? null }] : []))
    : c.ucl != null && c.lcl != null ? [{ m: null, ucl: c.ucl, lcl: c.lcl, centre: c.centre ?? null }] : [];
  const s = ctlScale(c.points.length, c.points.map((x) => x.v).concat(lims.flatMap((l) => [l.ucl, l.lcl])), CTL_PAD.l, CTL_W - CTL_PAD.l - CTL_PAD.r, CTL_PAD.t, CTL_H - CTL_PAD.t - CTL_PAD.b);
  const chg = !split && c.change ? c.points.findIndex((x) => x.roll === c.change!.roll) : -1;
  const chgWords = !split ? (c.change ? t('baro.eqcontrol.change', { at: when(c.change.t0), a: num(c.change.before), b: num(c.change.after) }) : t('baro.eqcontrol.nochange')) : '';
  return (
    <div className="t-body" data-testid="eqcontrol-result" data-out={out.length} data-split={split ? 1 : 0} style={{ padding: '0 12px' }}>
      <div className="t-label">{t('baro.eqcontrol.res.out', { n: out.length })}{chgWords ? ` · ${chgWords}` : ''}</div>
      <svg width={CTL_W} height={CTL_H} data-testid="eqcontrol-r-svg" data-lo={s.lo} data-hi={s.hi} data-n={c.points.length} style={{ display: 'block', margin: '4px 0' }} role="img" aria-label={t('baro.eqcontrol.res.out', { n: out.length })}>
        {!split && modelWords.length > 1 && <title>{modelWords.join('\n')}</title>}
        <rect x={0.5} y={0.5} width={CTL_W - 1} height={CTL_H - 1} fill="none" stroke={col('stroke-2')} strokeWidth={0.5} />
        {lims.map((l) => (l.m == null
          ? <g key="eq" data-testid="eqcontrol-r-lim" data-ucl={l.ucl} data-lcl={l.lcl}><rect x={CTL_PAD.l} y={s.y(l.ucl)} width={CTL_W - CTL_PAD.l - CTL_PAD.r} height={Math.max(1, s.y(l.lcl) - s.y(l.ucl))} fill={col('accent')} fillOpacity={0.12} />
            {l.centre != null && <line x1={CTL_PAD.l} x2={CTL_W - CTL_PAD.r} y1={s.y(l.centre)} y2={s.y(l.centre)} stroke={col('text-2')} strokeWidth={1} />}</g>
          : <g key={l.m} data-testid="eqcontrol-r-lim" data-model={l.m} data-ucl={l.ucl} data-lcl={l.lcl}><title>{modelWords[models.findIndex(([m]) => m === l.m)] ?? l.m}</title>
            <line x1={CTL_PAD.l} x2={CTL_W - CTL_PAD.r} y1={s.y(l.ucl)} y2={s.y(l.ucl)} stroke={mcol(l.m)} strokeDasharray="5 3" />
            <line x1={CTL_PAD.l} x2={CTL_W - CTL_PAD.r} y1={s.y(l.lcl)} y2={s.y(l.lcl)} stroke={mcol(l.m)} strokeDasharray="5 3" />
            {l.centre != null && <line x1={CTL_PAD.l} x2={CTL_W - CTL_PAD.r} y1={s.y(l.centre)} y2={s.y(l.centre)} stroke={mcol(l.m)} strokeOpacity={0.7} />}</g>))}
        {chg >= 0 && <line data-testid="eqcontrol-r-change" data-roll={c.change!.roll} x1={s.x(chg)} x2={s.x(chg)} y1={CTL_PAD.t} y2={CTL_H - CTL_PAD.b} stroke={col('accent')} strokeDasharray="4 3" strokeWidth={1.5}><title>{chgWords}</title></line>}
        <polyline points={c.points.map((x, i) => `${s.x(i)},${s.y(x.v)}`).join(' ')} fill="none" stroke={col('text-3')} strokeWidth={0.75} />
        {c.points.map((x, i) => { const bad = outI.has(i); return <circle key={`${x.roll}${i}`} data-testid="eqcontrol-r-pt" data-roll={x.roll} data-model={x.product} data-v={x.v} data-out={bad ? 1 : 0} cx={s.x(i)} cy={s.y(x.v)} r={bad ? 3 : 1.75}
          fill={bad ? col('rank-5') : col('text-2')}><title>{`${x.roll.split('@')[0]} · ${x.product} · ${when(x.t0)} · ${num(x.v)} ${c.unit}${bad ? ` — ${t('baro.eqcontrol.outside')}` : ''}`}</title></circle>; })}
      </svg>
      <div className="t-label muted" data-testid="eqcontrol-r-read">{t('baro.eqcontrol.res.read')}</div>
      {out.length > 0 && <details data-testid="eqcontrol-r-more" style={{ marginTop: 2 }}><summary className="t-label" style={{ cursor: 'pointer' }}>{t('baro.rb.more')}</summary>
        <table style={{ borderCollapse: 'collapse', width: '100%' }}><tbody>{out.map((x) => <tr key={x.roll}><td>{x.roll.split('@')[0]} · {x.product}</td><td>{when(x.t0)}</td><td style={{ textAlign: 'right' }}>{num(x.v)} {c.unit}</td></tr>)}</tbody></table></details>}
    </div>);
}
