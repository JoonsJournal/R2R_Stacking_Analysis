// 영향 보기 걸음 2 (S7_rc6_걸음0_영향보기 §6 ① ③ · U-190 의 rc6 몫): what the rolls' flow did to their bars — seen, not reckoned.
// ① 한눈표: rows = the phenomena (자리 잡기 · 롤 위치 · 사행 · 다시 시작) · columns = the results (마진 · B 이하 · Tilt · Bow · Twist ·
// bar 크기 X · Y) · a cell = ▼ worse / ▲ better + ● big · ◐ small (or 'seen' — no mark) · ○ none · — cannot, and the effect.
// ③ 짝지은 견줌: the cell picked — per roll a line from its bars that went through little to much (Y's middle), the rolls'
// middle thick. The server's numbers only (app/impact — the rolls' cause answer already made · never started here).
import { useContext, useEffect, useMemo, useRef } from 'react';
import { ResultsContext, useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import type { Analysis } from './server';
import { BoxRows, READ_WORDS, type BoxSum } from '../lib/box';
import { saveCardPng } from '../lib/cardPng';
import { OptCarryLine, useOptCarry } from './optCarry';
import { PLATE_OR } from '../lib/cardPlate';
import { PlatePanel } from '../views/cause/platePanel';
import { plateOn } from '../lib/cardPlate';
import { ImpactFall, ImpactPlane, type Fall } from './impactPanels';

export const EQVIEW_IMPACT: Analysis = {
  url: (q) => `/eqview/impact?${new URLSearchParams({ eq: String(q.cond?.eq ?? ''), product: String(q.cond?.product ?? ''), rolls: ((q.cond?.rolls as string[]) ?? []).join(',') })}`,
};

type Dose = { rho: number; lo: number | null; hi: number | null; per_um: number } | null;
type Bin = { lo: number; hi: number; sum: BoxSum };
type Cell = { ph: string; y: string; effect: number | null; lo: number | null; hi: number | null; q: number | null; state: 'big' | 'small' | 'yes' | 'none' | 'cannot'; n_rolls: number; dose: Dose; bins?: Bin[] | null; axis?: [number, number] | null };
type Pair = { roll: string; few: number; many: number; n_few: number; n_many: number };
type SizeAxis = { sigma: (number | null)[]; p5_95: (number | null)[]; chance: number | null; n_bars: number; n_rolls: number };
type Size = { Sx?: SizeAxis; Sy?: SizeAxis; model?: { between_eq: number | null; between_roll: number; within_roll: number } };
type Answer = { state: 'ready'; n_rolls: number; n_bars: number; order: string[]; ys: string[]; marks: Record<string, number | null>; cells: Cell[];
  pairs: Record<string, Record<string, Pair[]>>; missing: { roll: string; why: string }[]; size?: Size; fall?: Record<string, Record<string, Fall>> } | { state: 'missing'; act: 'cause'; why: string; n_rolls: number };

/** A result where larger is worse (마진 · its share above: larger is better). */
const WORSE_UP: Record<string, boolean> = { margin: false, bad: true, Tilt: true, Bow: true, Twist: true, Sx: true, Sy: true };
const GLYPH: Record<Cell['state'], string> = { big: '●', small: '◐', yes: '◐', none: '○', cannot: '—' };

/** The cell's words (pure — the test's way in): its arrow (▼ worse · ▲ better), its mark and the effect. */
export function cellWords(c: Cell): { arrow: string; glyph: string; num: string } {
  const sig = c.state === 'big' || c.state === 'small' || c.state === 'yes';
  const worse = c.effect != null && (WORSE_UP[c.y] ? c.effect > 0 : c.effect < 0);
  return { arrow: sig && c.effect ? (worse ? '▼' : '▲') : '', glyph: GLYPH[c.state], num: c.effect == null ? '' : `${c.effect > 0 ? '+' : ''}${Math.abs(c.effect) >= 10 ? c.effect.toFixed(0) : c.effect.toFixed(2)}` };
}

export function ImpactBody({ resolved, win, view, report, open, lead }: BodyProps) {
  const box = useRef<HTMLDivElement | null>(null);
  // (동기화 다 — 검토 S7-152a §1-4: opened from a phenomenon (the cause card · a map cell) — that row marked · '넘어옴' in the head)
  const oc = useOptCarry('impact', {}, (k, v) => { if (k === 'ph') view.set('impact.ph', v); });
  const phMark = (view.get('impact.ph') as string | null | undefined) ?? null;
  const rolls = resolved.units.filter((u) => u.ref.kind === 'roll').map((u) => u.ref.id);
  const root = resolved.units[0]?.ref.root ?? null;
  const [eq, product] = (rolls[0] ?? '').split('|');
  const rKey = rolls.join(',');
  const q = useMemo<Question | null>(() => (root && eq && product ? { what: 'eqview.impact', root, target: resolved.key, cond: { eq, product, rolls: rolls.map((r) => r.split('|').slice(2).join('|')) } } : null),
    [root, eq, product, rKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.data ?? null) as Answer | null;
  useEffect(() => { report?.({ line: t('baro.impact.trial') }); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- ('시험' in the head)
  const picked = (view.get('impact.cell') as { ph: string; y: string } | null) ?? null;
  // (rc8 · 12/14: 'missing — 원인 분석부터' was kept as the answer — after the cause answers were made elsewhere the window still said it.
  //  While it says so, ask again every 10 s (and on [다시 보기]) — the server answers ready once the rolls' cause answers exist)
  const missing = d?.state === 'missing', results = useContext(ResultsContext);
  const again = () => { results?.settingsChanged('eqview.impact'); r.start(); }; // (the kept 'missing' answer made stale — asked again)
  useEffect(() => { if (!missing) return; const id = window.setInterval(again, 10000); return () => window.clearInterval(id); }, [missing]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rolls.length) return <div className="empty small" data-testid="impact-body">{t('baro.impact.pick')}</div>;
  if (!d) return <div className="empty small" data-testid="impact-body">{t('baro.impact.wait')}</div>;
  if (d.state === 'missing') {
    return (
      <div className="small" data-testid="impact-body" data-state="missing" style={{ padding: 12 }}>
        <div>{t('baro.impact.missing', { n: d.n_rolls })}</div>
        {open && <button type="button" className="core-btn t-body" data-testid="impact-cause" onClick={() => open('causean')}>{t('baro.impact.toCause')}</button>}
        <button type="button" className="core-btn t-body" data-testid="impact-again" style={{ marginLeft: 8 }} onClick={again}>{t('baro.impact.again')}</button>
        <div className="small muted" style={{ marginTop: 6 }}>{t('baro.impact.againNote')}</div>
      </div>);
  }
  const cellOf = (ph: string, y: string) => d.cells.find((c) => c.ph === ph && c.y === y);
  const pk = picked && cellOf(picked.ph, picked.y) ? picked : null;
  const pairs = pk ? d.pairs[pk.ph]?.[pk.y] ?? [] : [];
  // (걸음 0 영향보기 ② ④ §3 다: ① 's cell (else the marked phenomenon · else the first) leads ② · ④ — switch impact24)
  const on24 = plateOn('impact24'), sel = pk ?? { ph: phMark && d.order.includes(phMark) ? phMark : d.order[0], y: 'margin' };
  return (
    <div ref={box} data-testid="impact-body" data-state="ready" data-rolls={d.n_rolls} data-ph={phMark ?? ''} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      <OptCarryLine oc={oc} testid="impact-carried" />
      <div className="row small" style={{ gap: 6, marginBottom: 4 }}>
        <button type="button" className="core-btn t-body" data-testid="impact-png" onClick={() => { if (box.current) void saveCardPng(box.current, `영향보기_${eq}_${product}`); }}>{t('baro.wi.png')}</button>
        {root && <a className="core-btn t-body" data-testid="impact-xlsx" href={`/api/eqview/impact.xlsx?${new URLSearchParams({ dataset: root, eq, product, rolls: rolls.map((r) => r.split('|').slice(2).join('|')).join(',') })}`} download>{t('baro.wi.xlsx')}</a>}
      </div>
      <div className="row" style={{ gap: 16, alignItems: 'baseline', flexWrap: 'wrap', margin: '4px 0 10px' }}>{/* (rc8 판 6: the head large) */}
        <b style={{ fontSize: 22 }} data-testid="g6-title">{t('baro.g6.title', { eq, product, n: d.n_rolls })}</b>
        <span className="small muted" data-testid="impact-head">{t('baro.impact.head', { r: d.n_rolls, b: d.n_bars })}{d.missing.length ? ` · ${t('baro.impact.left', { n: d.missing.length })}` : ''}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: 12 }}>
        <PlatePanel testid="g6-glance" title={t('baro.g6.glance')}>
          <table data-testid="impact-table" style={{ borderCollapse: 'collapse', width: '100%' }}>
            <thead><tr><th />{d.ys.map((y) => <th key={y} className="small" style={{ padding: '4px 6px', fontWeight: 500 }}>{t(`baro.impact.y.${y}`)}</th>)}</tr></thead>
            <tbody>{d.order.map((ph) => (
              <tr key={ph} data-testid="impact-row" data-ph={ph} data-marked={phMark === ph ? 1 : 0} style={{ borderTop: '1px solid var(--stroke-1)', ...(phMark === ph ? { outline: '2px solid var(--accent, #1F5FBF)' } : {}) }}>
                <th style={{ textAlign: 'left', padding: '8px 6px', fontWeight: 600 }}>{t(`baro.impact.ph.${ph}`)}</th>
                {d.ys.map((y) => { const c = cellOf(ph, y); if (!c) return <td key={y} style={{ textAlign: 'center', opacity: 0.4 }}>·</td>;
                  const w = cellWords(c), on = pk?.ph === ph && pk.y === y;
                  return (
                    <td key={y} data-testid="impact-cell" data-ph={ph} data-y={y} data-state={c.state} data-nav-skip="" onClick={() => view.set('impact.cell', on ? null : { ph, y })}
                      title={t('baro.impact.tip', { n: c.n_rolls, e: c.effect ?? '—', lo: c.lo ?? '—', hi: c.hi ?? '—', rho: c.dose?.rho ?? '—' })}
                      style={{ padding: '6px', textAlign: 'center', cursor: 'pointer', outline: on ? '2px solid var(--accent, #1F5FBF)' : undefined, opacity: c.state === 'cannot' ? 0.55 : 1 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }} aria-label={`${w.arrow}${w.glyph}`}>{w.arrow && <span className="small">{w.arrow}</span>}<Mark state={c.state} /></span>
                      <div className="small muted">{w.num}</div>
                    </td>); })}
              </tr>))}</tbody>
          </table>
          <div className="small muted" style={{ marginTop: 8 }}>{t('baro.impact.legend')}</div>{/* (one line — the panel's foot would split it at every ' · ') */}
        </PlatePanel>
        <PlatePanel testid="g6-priority" title={t('baro.g6.priority')}>{on24 ? <ImpactPlane root={root} eq={eq} product={product} ph={sel.ph} y={sel.y} onPick={(e, pr) => { if (root) lead?.({ root, kind: 'product', id: `${e}|${pr}` }); }} /> : <div className="small muted">{t('baro.g6.priorityNone')}</div>}</PlatePanel>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 12, marginTop: 12 }}>
        <PlatePanel testid="g6-pairs" title={pk ? `${t('baro.g6.pairs')} — ${t(`baro.impact.ph.${pk.ph}`)} × ${t(`baro.impact.y.${pk.y}`)}` : t('baro.g6.pairs')}>
          {pk ? <><Pairs pairs={pairs} label={`${t(`baro.impact.ph.${pk.ph}`)} × ${t(`baro.impact.y.${pk.y}`)}`} onRoll={(roll) => { if (root) lead?.({ root, kind: 'roll', id: `${eq}|${product}|${roll}` }); }} />
            <Dose c={cellOf(pk.ph, pk.y)!} /></> : <div className="small muted" data-testid="g6-pairs-none">{t('baro.g6.pairsNone')}</div>}
        </PlatePanel>
        <PlatePanel testid="g6-fall" title={t('baro.g6.fall')}>{on24 ? <ImpactFall fall={d.fall?.[sel.ph]?.[sel.y]} y={sel.y} first={cellOf(sel.ph, 'margin')?.effect ?? null} firstState={cellOf(sel.ph, sel.y)?.state ?? null} onRoll={(roll) => { if (root) lead?.({ root, kind: 'roll', id: `${eq}|${product}|${roll}` }); }} /> : <div className="small muted">{t('baro.g6.fallNone')}</div>}</PlatePanel>
        <PlatePanel testid="g6-size" title={t('baro.g6.size')}>{d.size && (d.size.Sx || d.size.Sy) ? <SizeSpread s={d.size} /> : <div className="small muted">{t('baro.g6.sizeNone')}</div>}</PlatePanel>
      </div>
      <div className="small muted" style={{ marginTop: 8 }}>{t('baro.g6.src')}</div>
    </div>);
}

/** ③ — per roll a line from 'little' to 'much' (Y's middle) · the rolls' middle thick. */
function Pairs({ pairs, label, onRoll }: { pairs: Pair[]; label: string; onRoll?: (roll: string) => void }) {
  if (!pairs.length) return <div className="small muted" data-testid="impact-pairs" data-n={0}>{t('baro.impact.noPairs')}</div>;
  const W = 260, H = 180, P = 24, vs = pairs.flatMap((p) => [p.few, p.many]), lo = vs.reduce((a, b) => Math.min(a, b), Infinity), hi = vs.reduce((a, b) => Math.max(a, b), -Infinity), // (K-1: no spread call)
    span = hi - lo || 1;
  const Y = (v: number) => H - P - ((v - lo) / span) * (H - 2 * P);
  const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), h = (s.length - 1) / 2; return (s[Math.floor(h)] + s[Math.ceil(h)]) / 2; };
  const mf = med(pairs.map((p) => p.few)), mm = med(pairs.map((p) => p.many));
  return (
    <div data-testid="impact-pairs" data-n={pairs.length} style={{ marginTop: 8 }}>
      <div className="small"><b>{label}</b> — {t('baro.impact.pairsWords')}</div>
      <svg width={W} height={H} role="img" aria-label={label}>
        <text x={60} y={H - 6} fontSize={10} textAnchor="middle">{t('baro.impact.few')}</text>
        <text x={W - 60} y={H - 6} fontSize={10} textAnchor="middle">{t('baro.impact.many')}</text>
        <text x={4} y={Y(hi) + 4} fontSize={9}>{+hi.toFixed(3)}</text><text x={4} y={Y(lo) + 4} fontSize={9}>{+lo.toFixed(3)}</text>
        {pairs.map((p) => <line key={p.roll} data-testid="impact-pair" data-roll={p.roll} data-nav-skip="" x1={60} x2={W - 60} y1={Y(p.few)} y2={Y(p.many)} stroke="currentColor" strokeOpacity={0.35} strokeWidth={4} style={{ cursor: 'pointer' }} onClick={() => onRoll?.(p.roll)}><title>{`${p.roll.split('@')[0]} · ${p.few} → ${p.many} (bar ${p.n_few} · ${p.n_many})`}</title></line>)}
        <line data-testid="impact-pair-mid" x1={60} x2={W - 60} y1={Y(mf)} y2={Y(mm)} stroke="currentColor" strokeWidth={3} />
      </svg>
    </div>);
}

/** ③ 옆 '클수록 큰가' — the exposure in five equal bins (µm) · each bin's result (each roll's middle taken off) as a box · ρ. */
function Dose({ c }: { c: Cell }) {
  if (!c.bins?.length) return <div className="small muted" data-testid="impact-dose" data-n={0}>{t('baro.impact.noDose')}</div>;
  const f = (v: number) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2));
  return (
    <div data-testid="impact-dose" data-n={c.bins.length} style={{ marginTop: 8 }}>
      <div className="small"><b>{t('baro.impact.dose')}</b>{c.dose ? ` — ρ ${c.dose.rho} (${c.dose.lo ?? '—'} ~ ${c.dose.hi ?? '—'}) · ${t('baro.impact.perUm', { v: c.dose.per_um })}` : ''}</div>
      <BoxRows rows={c.bins.map((b, i) => ({ key: String(i), label: `${f(b.lo)} ~ ${f(b.hi)}`, sum: b.sum }))} width={380} rowH={22} labelW={96} testid="impact-dose-box" domain={c.axis ?? undefined} />
      <div className="small muted">{t('baro.impact.doseWords')} · {READ_WORDS}</div>
    </div>);
}

/** ⑤ (영향보기 §4 · 만약 보기 P4 와 같은 셈): the bar size's spread — σ actual → the roll position taken out → both taken out ·
 *  the 5 ~ 95 % width · the share a fit removes by chance · the model's split. 'Taken out' is an assumption (the bars as they are). */
function SizeSpread({ s }: { s: Size }) {
  const f = (v: number | null | undefined) => (v == null ? '—' : v.toFixed(1));
  const max = (['Sx', 'Sy'] as const).flatMap((m) => (s[m]?.sigma ?? []).map((v) => v ?? 0)).reduce((a, b) => Math.max(a, b), 1e-9); // (K-1: no spread call)
  return (
    <div data-testid="impact-size" className="small" style={{ marginTop: 10 }}>
      <b>⑤ {t('baro.impact.size')}</b> <span className="muted">{t('baro.impact.sizeAssume')}</span>
      {(['Sx', 'Sy'] as const).map((m) => { const a = s[m]; if (!a) return null; return (
        <div key={m} data-testid="impact-size-row" data-mode={m} data-sigma={a.sigma.map((v) => v ?? '').join(',')} style={{ marginTop: 6 }}>
          <div>{t('baro.impact.sizeLine', { m, a: f(a.sigma[0]), b: f(a.sigma[1]), c: f(a.sigma[2]), w: f(a.p5_95[0]), w2: f(a.p5_95[1]), ch: a.chance == null ? '—' : `${Math.round(a.chance * 100)} %` })}</div>
          {(['now', 'radius', 'both'] as const).map((k, i) => <div key={k} className="row" style={{ gap: 6, alignItems: 'center' }}>
            <span className="muted" style={{ width: 110 }}>{t(`baro.impact.size.${k}`)}</span>
            <span style={{ flex: '1 1 0', maxWidth: 240, minWidth: 0 }}><span style={{ display: 'block', height: 8, width: `${Math.max(1, Math.round(((a.sigma[i] ?? 0) / max) * 100))}%`, background: i ? 'var(--accent, #1F5FBF)' : 'var(--text-2)', borderRadius: 2 }} /></span>
            <span style={{ whiteSpace: 'nowrap', flex: 'none' }}>{f(a.sigma[i])} µm</span></div>)}{/* (검토 S8-13a §3-5: the largest bar took 240 px and pushed its number under it in a narrow panel — scene X26) */}
        </div>); })}
      {s.model && <div data-testid="impact-size-model" className="muted" style={{ marginTop: 6 }}>{t('baro.impact.sizeModel', { r: s.model.between_roll, w: s.model.within_roll })}</div>}
    </div>);
}

/** rc8 판 6 ①: the plate's marks — big = a full orange disc · small = half · none = a ring · cannot = a dash. */
/** rc9 §5 the detail pane's '결과': one line per cell (phenomenon × result — mark · effect) marked with its state for the
 *  frame's band (big · small (seen as small) · none · cannot) — the body's question (the store answers once). rc10 #38 (차례 33 ·
 *  U-187): each line led by the plate's own Mark (● big · ◐ small · ○ none · — cannot — the cell's state) · its words kept. */
export const bandOfState = (s: Cell['state']): string => `band-${s === 'yes' ? 'small' : s}`;
export function ImpactResult({ resolved, win }: BodyProps) {
  const rolls = resolved.units.filter((u) => u.ref.kind === 'roll').map((u) => u.ref.id);
  const root = resolved.units[0]?.ref.root ?? null;
  const [eq, product] = (rolls[0] ?? '').split('|');
  const q = useMemo<Question | null>(() => (root && eq && product ? { what: 'eqview.impact', root, target: resolved.key, cond: { eq, product, rolls: rolls.map((r) => r.split('|').slice(2).join('|')) } } : null),
    [root, eq, product, rolls.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = (useResult(win, q, 'sum').cell?.data ?? null) as Answer | null;
  if (!d || d.state !== 'ready') return null;
  return (
    <ul className="core-detail-list t-body" data-testid="impact-result" data-n={d.cells.length}>
      {d.cells.map((c) => { const w = cellWords(c);
        return <li key={`${c.ph}|${c.y}`} data-band={bandOfState(c.state)} data-ph={c.ph} data-y={c.y}>{/* (no display on the li — the frame's band hides lines by the hidden attribute) */}
          <span data-testid="impact-r-mark" data-state={c.state} style={{ display: 'inline-flex', width: 16, justifyContent: 'center', verticalAlign: 'middle', marginRight: 6 }}><Mark state={c.state} size={16} /></span>
          {`${t(`baro.impact.ph.${c.ph}`)} × ${t(`baro.impact.y.${c.y}`)} — ${w.arrow}${w.glyph} ${w.num}`}</li>; })}
    </ul>);
}

export function Mark({ state, size = 24 }: { state: Cell['state']; size?: number }) { // (rc10 #38: `size` — the detail pane's line marks 16 px)
  if (state === 'cannot') return <span className="muted" style={{ fontSize: size === 24 ? 16 : 12 }}>—</span>;
  const r = 10;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx={12} cy={12} r={r} fill={state === 'big' ? PLATE_OR : 'none'} stroke={state === 'none' ? 'currentColor' : PLATE_OR} strokeOpacity={state === 'none' ? 0.6 : 1} strokeWidth={1.6} />
      {(state === 'small' || state === 'yes') && <path d={`M12 ${12 - r} A ${r} ${r} 0 0 0 12 ${12 + r} Z`} fill={PLATE_OR} />}
    </svg>);
}
