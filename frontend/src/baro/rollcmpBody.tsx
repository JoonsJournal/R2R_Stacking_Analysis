// rc5 #4 ① (S9d 걸음 0 §3-1 · 검토 S7-81 — U-164 (가)): 프로파일 비교 — the rolls' profiles along the roll, of several groups
// (equipment × model) on one sheet. Each group is asked its own roll matrix (the same question the roll matrix · the cards
// ask — nothing new reckoned) · a colour each (groupColor) and its rolls lighter → darker · up to six groups and five rolls a
// group (the rest said, never cut silently). Drawn here (2판) — rc8's one-model card stays in the old frame.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { DetailRows } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { Ridge } from '../lib/ridge';
import { MANY_CURVES, STACK_OPTION } from './stackOption';
import { keyOf } from '../core/targets/types';
import type { RollMatrix } from '../api';
import { FLAG, axisLabel } from '../views/roll/matrixUtil';
import { fmt, rollLabel } from '../lib/format';
import { periodOf } from './period';
import { cmpAxis, cmpGroups, type CmpGroup } from './rollcmpPic';
import { CARDS_OPTIONS } from './cardsOptions';
import { GROUP_MAX, groupsOf } from './groupColor';
import { FPRUN_OPTIONS } from './fprunOptions';
import { lastPointer, useChartNav } from '../lib/useChartNav';
import type { Tool } from '../lib/interaction';
import type { CommandDef } from '../core/commands/types';
import { kindTab } from '../core/windows/optionCommands';
import { useWindowHandlers } from '../core/app/handlers';

export const ROLLS_PER_GROUP = 5; // (rc8's 행 머리글 rule — 검토 S7-81 Q1)
export const ROLLCMP_OPTIONS: OptionDef[] = [...CARDS_OPTIONS,
  { key: 'xby', term: 'baro.opt.rollcmp.xby', scope: 'window', type: 'pick', toolsOne: true, initial: 'xpos', calc: false, onTarget: 'keep', place: { tools: 30, menu: true },
    values: [{ id: 'xpos', term: 'baro.opt.rollcmp.xby.xpos' }, { id: 'xpct', term: 'baro.opt.rollcmp.xby.xpct' }] },
  // (U-185 · 검토 S7-95a §2-1: the FP continuous chart's controls — its options exactly · one chart, so no [같은 눈금])
  ...['tool', 'autoFit', 'grid', 'gridStep'].map((k) => FPRUN_OPTIONS.find((o) => o.key === k)!), STACK_OPTION]; // (능선 걸음 4 · 자리 6)
/** U-185: 전체 보기 · 값 맞춤 (the FP continuous chart's words · the window's handlers). */
export const ROLLCMP_COMMANDS: CommandDef[] = [
  { id: 'rollcmp.full', term: 'baro.cmd.fprun.full', one: 'baro.cmd.fprun.fullOne', icon: 'fit', scope: 'window', needs: 'view', place: { ribbon: { tab: kindTab('rollcmp'), group: 'baro.cmd.fprun.g.look' }, tools: 60, search: true } },
  { id: 'rollcmp.valueFit', term: 'baro.cmd.fprun.valueFit', one: 'baro.cmd.fprun.valueFitOne', icon: 'fity', scope: 'window', needs: 'view', place: { ribbon: { tab: kindTab('rollcmp'), group: 'baro.cmd.fprun.g.look' }, menu: 'other', tools: 70, search: true } },
];

type Group = ReturnType<typeof groupsOf<BodyProps['resolved']['units'][number]>>[number];
type Series = { group: Group; roll: string; shade: number; pts: { x: number; y: number }[] };

/** A group's rolls taken (a model picked → none: rc8's — '롤을 고르면 선') and whether more were picked than drawn. */
export function rollsOfGroup(g: { units: { ref: { kind: string; id: string }; from: { kind: string }[] }[] }): { rolls: string[]; more: number } {
  if (g.units.some((u) => u.from.some((f) => f.kind === 'product'))) return { rolls: [], more: 0 };
  const all = g.units.filter((u) => u.ref.kind === 'roll').map((u) => u.ref.id.split('|').slice(2).join('|'));
  return { rolls: all.slice(0, ROLLS_PER_GROUP), more: Math.max(0, all.length - ROLLS_PER_GROUP) };
}

/** A roll's points along the roll (NG and empty cells left out) — rc8's RollCompare's, x the cell's middle. */
export function profileOf(m: RollMatrix, roll: string): { x: number; y: number }[] {
  const r = m.rows.findIndex((x) => x.roll_id === roll), c = m.cells, out: { x: number; y: number }[] = [];
  if (r < 0) return out;
  c.row.forEach((rr, i) => { if (rr === r && !(c.flags[i] & FLAG.NG) && c.value[i] != null) out.push({ x: (c.x0[i] + c.x1[i]) / 2, y: c.value[i]! }); });
  return out.sort((a, b) => a.x - b.x);
}

/** The body's lines shared with the detail pane's parts in this page (nothing asked again · never sent out). */
type Shared = { series: { group: string; roll: string; ys: number[] }[]; unit: string };
const shared = new Map<string, Shared>(), heard = new Map<string, Set<() => void>>();
const publish = (win: string, s: Shared) => { shared.set(win, s); heard.get(win)?.forEach((f) => f()); };
function useShared(win: string): Shared | null {
  return useSyncExternalStore((f) => { if (!heard.has(win)) heard.set(win, new Set()); heard.get(win)!.add(f); return () => { heard.get(win)?.delete(f); }; }, () => shared.get(win) ?? null);
}
const mean = (ys: number[]) => (ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : NaN);

/** One group's roll matrix — the same question as the cards · the roll matrix (asked once for all of them). */
function GroupAsk({ win, g, q, onData }: { win: string; g: Group; q: Question | null; onData: (key: string, m: RollMatrix | null) => void }) {
  const r = useResult(`${win}:g:${g.key}`, q, 'sum');
  const m = r.cell && !r.cell.old ? ((r.cell.data ?? null) as RollMatrix | null) : null;
  useEffect(() => { onData(g.key, m); }, [g.key, m]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export function RollcmpBody({ resolved, opt, win, fence, tip, report, view, lead, menu, setOpt }: BodyProps) {
  const th = theme();
  const col = (n: string) => color(n, th);
  const all = useMemo(() => groupsOf(resolved.units), [resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = all.slice(0, GROUP_MAX);
  const metric = (opt.metric as string) ?? 'final_grade', colMode = (opt.col as string) ?? 'bar', pct = opt.xby === 'xpct';
  const period = periodOf(fence);
  const qOf = (g: Group): Question => ({ what: 'matrix', root: g.units[0].ref.root, target: `ok|whole|${keyOf({ root: g.units[0].ref.root, kind: 'product', id: g.key })}[]`,
    opt: { metric, col_mode: colMode, ...(period?.from ? { from: period.from } : {}), ...(period?.to ? { to: period.to } : {}) } });
  const [mats, setMats] = useState<Record<string, RollMatrix | null>>({});
  const onData = useMemo(() => (key: string, m: RollMatrix | null) => setMats((s) => (s[key] === m ? s : { ...s, [key]: m })), []);
  const taken = groups.map((g) => ({ g, ...rollsOfGroup(g) }));
  const series: Series[] = taken.flatMap(({ g, rolls }) => { const m = mats[g.key]; if (!m || m.kind === 'categorical') return [];
    return rolls.map((roll, i) => ({ group: g, roll, shade: rolls.length > 1 ? 0.45 + (0.55 * i) / (rolls.length - 1) : 1,
      pts: profileOf(m, roll).map((p) => ({ x: pct ? (100 * p.x) / Math.max(1e-9, m.axis.max) : p.x, y: p.y })) })).filter((s) => s.pts.length); });
  const more = taken.reduce((a, x) => a + x.more, 0), noRolls = taken.filter((x) => !x.rolls.length).length;
  const cat = groups.some((g) => mats[g.key]?.kind === 'categorical');
  const picked = (view.get('rollcmp.picked') as string | null | undefined) ?? null;
  const unit = groups.map((g) => mats[g.key]?.unit).find(Boolean) ?? '';
  const sig = series.map((s) => `${s.group.key}|${s.roll}|${s.pts.length}`).join(',');
  useEffect(() => { publish(win, { series: series.map((s) => ({ group: s.group.key, roll: s.roll, ys: s.pts.map((q) => q.y) })), unit }); }, [win, sig, unit]); // eslint-disable-line react-hooks/exhaustive-deps
  // the head: groups · rolls · what is not drawn (said — never cut silently)
  useEffect(() => { report?.({ line: [t('baro.rollcmp.line', { g: groups.length, r: series.length }), all.length > GROUP_MAX ? t('baro.rollcmp.moreGroups', { n: all.length, m: GROUP_MAX }) : null,
    more ? t('baro.rollcmp.moreRolls', { n: more, m: ROLLS_PER_GROUP }) : null].filter(Boolean).join(' · ') }); }, [groups.length, series.length, all.length, more]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: 300 });
  // (검토 S7-87d §3: the drawing's own cell measured — the legend above it may take two lines · no constants)
  const cell = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = cell.current; if (!el) return; const ro = new ResizeObserver(() => setSize((o) => { const w = Math.max(320, Math.floor(el.clientWidth)), h = Math.max(200, Math.floor(el.clientHeight)); return o.w === w && o.h === h ? o : { w, h }; })); ro.observe(el); return () => ro.disconnect(); }, []);
  const L = 52, R = 12, T = 10, B = 26, W = size.w, H = size.h;
  const xs = series.flatMap((s) => s.pts.map((p) => p.x)), ys = series.flatMap((s) => s.pts.map((p) => p.y));
  // (U-185: the X window (the window's view — kept) · [값 맞춤] = the values inside it · a value zoom its own — K-1: no spread)
  const full: [number, number] = [0, xs.length ? xs.reduce((a, b) => Math.max(a, b)) : 1];
  const xr = (view.get('rollcmp.x') as [number, number] | null | undefined) ?? null, ym = (view.get('rollcmp.y') as [number, number] | null | undefined) ?? null;
  const [x0, x1] = xr ?? full;
  const fitYs = opt.autoFit !== false && xr ? series.flatMap((s) => s.pts.filter((p) => p.x >= x0 && p.x <= x1).map((p) => p.y)) : ys;
  const [y0, y1] = ym ?? (fitYs.length ? [fitYs.reduce((a, b) => Math.min(a, b)), fitYs.reduce((a, b) => Math.max(a, b))] : [0, 1]);
  const X = (x: number) => L + ((x - x0) / Math.max(1e-9, x1 - x0)) * (W - L - R), Y = (y: number) => T + (1 - (y - y0) / Math.max(1e-9, y1 - y0)) * (H - T - B);
  const nameOf = (s: Series) => `${s.group.eq} · ${s.group.product}`;
  const nearest = (px: number, py: number) => { let best: { s: Series; p: { x: number; y: number }; d: number } | null = null;
    for (const s of series) for (const p of s.pts) { const d = Math.hypot(X(p.x) - px, Y(p.y) - py); if (!best || d < best.d) best = { s, p, d }; } return best && best.d < 24 ? best : null; };
  const posWord = (s: Series, x: number) => (pct ? `${fmt(x, 0)} %` : (mats[s.group.key] ? axisLabel(mats[s.group.key]!, colMode === 'bar' ? Math.floor(x) : x) : fmt(x, 1)));
  const ticks = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  const step = Number(opt.gridStep ?? 0), yt = step > 0 && (y1 - y0) / step <= 60 ? (() => { const o: number[] = []; for (let v = Math.ceil(y0 / step) * step; v <= y1 + 1e-9; v += step) o.push(v); return o; })() : ticks(y0, y1, 4);
  const navBox = useRef<HTMLDivElement | null>(null), rect = () => navBox.current?.getBoundingClientRect() ?? null;
  const pick = (px: number, py: number) => { const n = nearest(px, py); if (!n) return; const id = `${n.s.group.key}|${n.s.roll}`, off = picked === id; view.set('rollcmp.picked', off ? null : id);
    lead?.(off ? null : { root: n.s.group.units[0].ref.root, kind: 'roll', id }); };
  const { ref: navRef, drag } = useChartNav({ axis: 'x', full, range: xr, setRange: (r) => view.set('rollcmp.x', r), minSpan: Math.max(1e-6, (full[1] - full[0]) / 500),
    tool: (opt.tool as Tool) ?? 'select', setTool: (x) => setOpt('tool', x), name: 'rollcmp',
    unitAt: (cx) => { const r = rect(); return r ? x0 + ((cx - r.left - L) / Math.max(1, W - L - R)) * (x1 - x0) : x0; },
    valueZone: (_t, cx) => { const r = rect(); return !!r && cx - r.left < L; },
    valueAt: (_cx, cy) => { const r = rect(); return r ? y0 + (1 - (cy - r.top - T) / Math.max(1, H - T - B)) * (y1 - y0) : (y0 + y1) / 2; },
    onValueZoom: (f, at) => { const c = at ?? (y0 + y1) / 2, k = Math.max(0.05, Math.min(20, f)); view.set('rollcmp.y', [c - (c - y0) * k, c + (y1 - c) * k]); },
    onValuePan: (dPx) => { if (!dPx) return; const du = (dPx / Math.max(1, H - T - B)) * (y1 - y0); view.set('rollcmp.y', [y0 + du, y1 + du]); },
    onHomeAll: () => { view.set('rollcmp.x', null); view.set('rollcmp.y', null); },
    onPoint: () => { const r = rect(), pt = lastPointer; if (r && pt) pick(pt.x - r.left, pt.y - r.top); }, // (the drag takes the pointer — the click is the chart's)
    onContext: (_u, cx, cy) => { const r = rect(); if (!r || !groups.length) return false; const n = nearest(cx - r.left, cy - r.top), g = n?.s.group ?? groups[0];
      menu(n ? { root: g.units[0].ref.root, kind: 'roll', id: `${g.key}|${n.s.roll}` } : { root: g.units[0].ref.root, kind: 'product', id: g.key }, cx, cy); return true; } });
  useWindowHandlers(win, { 'rollcmp.full': () => { view.set('rollcmp.x', null); view.set('rollcmp.y', null); }, 'rollcmp.valueFit': () => { view.set('rollcmp.y', null); } });
  return (
    <div ref={box} className="t-label" data-testid="rollcmp-body" data-groups={groups.length} data-series={series.length} data-xby={pct ? 'xpct' : 'xpos'} style={{ position: 'absolute', inset: 0, overflow: 'hidden', padding: 8, display: 'flex', flexDirection: 'column' }}>
      {groups.map((g) => <GroupAsk key={g.key} win={win} g={g} q={qOf(g)} onData={onData} />)}
      <div className="row" data-testid="rollcmp-legend" style={{ gap: 14, flexWrap: 'wrap', marginBottom: 4, color: col('text-2') }}>
        {taken.map(({ g, rolls }) => (
          <span key={g.key} data-testid="rollcmp-group" data-group={g.key} data-color={g.color} style={{ whiteSpace: 'nowrap' }}>
            <span style={{ display: 'inline-block', width: 14, height: 4, background: col(g.color), verticalAlign: 'middle', marginRight: 4 }} />
            {g.eq} · {g.product} <span className="muted">{rolls.length ? t('baro.rollcmp.rolls', { n: rolls.length }) : t('baro.rollcmp.pickRolls')}</span></span>))}
      </div>
      {opt.stack !== 'ridge' && series.length > MANY_CURVES && <div className="small muted" data-testid="rollcmp-many">{t('baro.stack.many')}</div>}
      <div ref={cell} data-testid="rollcmp-cell" style={{ flex: '1 1 0', minHeight: 0, overflow: 'auto' }}>
      {!cat && series.length > 0 && opt.stack === 'ridge' ? (
        <Ridge rows={series.map((sr) => ({ key: `${sr.group.key}|${sr.roll}`, label: `${groups.length > 1 ? `${sr.group.eq} ` : ''}${rollLabel(sr.roll, mats[sr.group.key]?.rows.map((x) => x.roll_id) ?? [])}`, x: sr.pts.map((p) => p.x), y: sr.pts.map((p) => p.y), color: col(sr.group.color) }))}
          width={W} height={H} x0={x0} x1={x1} board={col('surface-1')} ink={col('text-2')} picked={picked} testid="rollcmp-ridge" fmt={(v) => fmt(v, 2)}
          onRow={(id) => { const sr = series.find((x) => `${x.group.key}|${x.roll}` === id); if (!sr) return; const off = picked === id; view.set('rollcmp.picked', off ? null : id); lead?.(off ? null : { root: sr.group.units[0].ref.root, kind: 'roll', id }); }} />)
      : cat ? <div className="muted" data-testid="rollcmp-cat">{t('baro.rollcmp.categorical')}</div>
        : !series.length ? <div className="muted" data-testid="rollcmp-none">{noRolls ? t('baro.cards.cmpEmpty') : t('baro.rollcmp.loading')}</div>
        : <div ref={(el) => { navBox.current = el; navRef(el); }} data-zoom-guard data-testid="rollcmp-nav" data-x={xr ? xr.map((v) => v.toFixed(2)).join('~') : ''} data-y={`${y0.toFixed(3)}~${y1.toFixed(3)}`} style={{ width: W, height: H, touchAction: 'none' }}>
          <svg width={W} height={H} role="img" aria-label={t('baro.kind.rollcmp')} data-testid="rollcmp-svg" style={{ display: 'block' }}
            onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left; // (rc8's tooltip — 위치 · each line's value there)
              if (px < L || px > W - R) { tip(null, 0, 0); return; }
              const xv = x0 + ((px - L) / Math.max(1e-9, W - L - R)) * (x1 - x0), first = series[0];
              const lines = series.map((sr) => { let best = sr.pts[0]; for (const q of sr.pts) if (Math.abs(q.x - xv) < Math.abs(best.x - xv)) best = q;
                return `${groups.length > 1 ? `${nameOf(sr)} ` : ''}${rollLabel(sr.roll, mats[sr.group.key]?.rows.map((x) => x.roll_id) ?? [])}: ${fmt(best.y, 2)}`; });
              tip([t('baro.cards.pos', { x: posWord(first, xv) }), ...lines], e.clientX, e.clientY); }}
            onMouseLeave={() => tip(null, 0, 0)}>
            <defs><clipPath id={`rc-clip-${win}`}><rect x={L} y={T} width={Math.max(0, W - L - R)} height={Math.max(0, H - T - B)} /></clipPath></defs>
            {yt.map((v) => <g key={`y${v}`}>{opt.grid !== false && <line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke={col('stroke-1')} />}
              <text x={L - 4} y={Y(v)} textAnchor="end" dominantBaseline="middle" fontSize={12} fill={col('text-3')}>{fmt(v, 1)}</text></g>)}
            {ticks(x0, x1, 5).map((v) => <text key={`x${v}`} x={X(v)} y={H - 8} textAnchor="middle" fontSize={12} fill={col('text-3')}>{pct ? `${fmt(v, 0)}%` : fmt(v, 0)}</text>)}
            <g clipPath={`url(#rc-clip-${win})`}>
            {series.map((s) => { const id = `${s.group.key}|${s.roll}`; return (
              <polyline key={id} data-testid="rollcmp-line" data-group={s.group.key} data-roll={s.roll} data-picked={picked === id ? 1 : 0} points={s.pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')}
                fill="none" stroke={col(s.group.color)} strokeOpacity={s.shade} strokeWidth={picked === id ? 3 : 1.6} />); })}
            {drag && <rect data-testid="rollcmp-drag" x={Math.min(X(drag.a), X(drag.b))} y={T} width={Math.abs(X(drag.b) - X(drag.a))} height={Math.max(0, H - T - B)} fill={col('chart-select-wash-2')} opacity={0.35} />}
            </g>
          </svg></div>}
      </div>
    </div>
  );
}

/** rc5 #4 ⑤ (S9d §3-1): '선택 항목' — the roll pressed: its group · its points · mean · lowest · highest. */
export function RollcmpPicked(p: BodyProps) {
  const sh = useShared(p.win), id = (p.view.get('rollcmp.picked') as string | null | undefined) ?? null;
  if (!sh) return null;
  const s = id ? sh.series.find((x) => `${x.group}|${x.roll}` === id) : undefined;
  if (!s) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="rollcmp-picked" data-roll="">{t('baro.rollcmp.pickHint')}</div>;
  const lo = s.ys.reduce((a, b) => Math.min(a, b), Infinity), hi = s.ys.reduce((a, b) => Math.max(a, b), -Infinity);
  const rows: [string, string][] = [[t('baro.rolloverlay.p.group'), s.group.replace('|', ' · ')], [t('baro.rollcmp.p.roll'), s.roll.split('@')[0]], [t('baro.rollcmp.p.n'), `${s.ys.length}`],
    [t('baro.rollcmp.p.mean'), `${fmt(mean(s.ys), 2)} ${sh.unit}`], [t('baro.rollcmp.p.range'), `${fmt(lo, 2)} ~ ${fmt(hi, 2)} ${sh.unit}`]];
  return <div data-testid="rollcmp-picked" data-roll={s.roll}><DetailRows rows={rows} /></div>;
}
/** '결과' (rc10 #25 · U-187): per group its rolls' means as dots on one axis · a tick at the middle of them (the words' numbers —
 *  roll n · middle · spread — in the group's balloon) · one '읽는 법' line. The reckoning is the words' own (rollcmpPic). */
export function RollcmpResult(p: BodyProps) {
  const sh = useShared(p.win);
  const [cw, setCw] = useState(300), ro = useRef<ResizeObserver | null>(null);
  const box = useCallback((el: HTMLDivElement | null) => { ro.current?.disconnect(); ro.current = null; if (!el) return; // (a callback ref — the measured box may come later than the answer)
    ro.current = new ResizeObserver(() => setCw(el.clientWidth)); ro.current.observe(el); setCw(el.clientWidth); }, []);
  if (!sh) return null;
  const gs = cmpGroups(sh.series);
  if (!gs.length) return <div data-testid="rollcmp-result" data-groups={0}><DetailRows rows={[[t('baro.rollcmp.line', { g: 0, r: 0 }), '—']]} /></div>;
  const [lo, hi] = cmpAxis(gs), NAME = 96, SX = 6, W = Math.max(80, cw - NAME - 8 - 2 * SX), RH = 18;
  const X = (v: number) => SX + ((v - lo) / (hi - lo)) * W;
  const say = (g: CmpGroup) => t('baro.rollcmp.r.group', { n: g.means.length, m: fmt(g.mid, 2), s: fmt(g.spread, 2), u: sh.unit });
  return (
    <div ref={box} data-testid="rollcmp-result" data-groups={gs.length} data-lo={lo} data-hi={hi} data-x0={SX} data-w={W} style={{ margin: '4px 12px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: `${NAME}px auto`, columnGap: 8, alignItems: 'center' }}>
        {gs.map((g) => [
          <span key={`n${g.group}`} className="t-label" title={`${g.group.replace('|', ' · ')} — ${say(g)}`} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.group.replace('|', ' · ')}</span>,
          <svg key={`r${g.group}`} width={W + 2 * SX} height={RH} data-testid="rollcmp-r-row" data-group={g.group} data-n={g.means.length} data-mid={g.mid} data-spread={g.spread} style={{ display: 'block' }}>
            <title>{say(g)}</title>
            <line x1={SX} x2={SX + W} y1={RH / 2} y2={RH / 2} stroke="currentColor" strokeOpacity={0.15} />
            <line data-testid="rollcmp-r-mid" x1={X(g.mid)} x2={X(g.mid)} y1={1} y2={RH - 1} stroke="currentColor" strokeWidth={2} />
            {g.means.filter((x) => Number.isFinite(x.m)).map((x) => <circle key={x.roll} data-testid="rollcmp-r-dot" data-roll={x.roll} data-v={x.m} cx={X(x.m)} cy={RH / 2} r={4} fill="var(--accent, #60a5fa)" fillOpacity={0.75}>
              <title>{`${x.roll.split('@')[0]} · ${fmt(x.m, 2)} ${sh.unit}`}</title></circle>)}
          </svg>])}
        <span />
        <div className="t-label" style={{ display: 'flex', justifyContent: 'space-between', padding: `0 ${SX}px`, color: 'var(--text-2)' }}><span>{`${fmt(lo, 2)} ${sh.unit}`}</span><span>{`${fmt(hi, 2)} ${sh.unit}`}</span></div>
      </div>
      <div className="t-label" data-testid="rollcmp-r-read" style={{ color: 'var(--text-2)' }}>{t('baro.rollcmp.r.read')}</div>
    </div>);
}
