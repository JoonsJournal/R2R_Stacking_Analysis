// 영향 보기 ② 우선순위 평면 · ④ 차이 폭포 (걸음 0 영향보기 ② ④ §1-2 · §2-2 · rc9 — switch impact24, on first). The server's numbers
// only: ② GET /eqview/impact/plane (a point = an equipment × model · the kept summaries · the map's sizes) · ④ the answer's `fall`
// (the same split as ① · ③ — a difference of means that adds up). Seen, not judged: '함께 나온다 ≠ 때문이다'.
import { useEffect, useMemo, useState } from 'react';
import { t } from '../core/terms';
import { PLATE_OR } from '../lib/cardPlate';

type ByRoll = { roll: string; mid: number; min: number; max: number };
export type FallGroup = { key: string; name: string; d: number; lo: number | null; hi: number | null; by_roll?: ByRoll; factors: { key: string; name: string; d: number; by_roll?: ByRoll }[] };
export type Fall = { n_rolls: number; total: number | null; lo: number | null; hi: number | null; groups: FallGroup[]; check: { n_bars: number; off: number }; capped: number; trimmed?: number; total_raw?: number | null };

const GREEN = '#22c55e';
const f1 = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;

/** ④ — the rows (groups · ▸ their factors, the largest group open first), bars stacked from 0 (more used = orange · less = green),
 *  the last row the margin's difference (the total — a white-edged bar), the whiskers the groups' intervals. */
/** A plane point's state in words (rc9 S8-27d ③: the tooltip said the server's key — 'big' · 'small' · 'none' · 'cannot'); an unknown key is '—'. */
const STATES = new Set(['big', 'small', 'yes', 'none', 'cannot']);
export const stateWord = (s: string | null | undefined): string => (s && STATES.has(s) ? t(`baro.g6.state.${s}`) : '—');

export function ImpactFall({ fall, y, first, firstState, onRoll }: { fall: Fall | null | undefined; y: string; /** ① 's median effect of that cell (an integer margin) */ first: number | null;
  /** ① 's state of that cell — none · cannot: the waterfall is shown as a reference (검토 S8-15b §2) */ firstState?: string | null;
  /** §2-2: a row pressed — the roll where it differs most becomes this group (③ 's gesture) */ onRoll?: (roll: string) => void }) {
  const big = useMemo(() => (fall?.groups ?? []).reduce((b, g) => (Math.abs(g.d) > Math.abs(b?.d ?? -1) ? g : b), null as FallGroup | null), [fall]);
  const [open, setOpen] = useState<string[]>(big ? [big.key] : []);
  useEffect(() => { setOpen(big ? [big.key] : []); }, [big?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (y !== 'margin' && y !== 'bad') return <div className="small muted" data-testid="g6-fall-not">{t('baro.g6.fallNot')}</div>;
  if (!fall || fall.total == null || !fall.groups.length) return <div className="small muted" data-testid="g6-fall-none">{t('baro.g6.fallEmpty')}</div>;
  type Row = { id: string; name: string; d: number; lo?: number | null; hi?: number | null; kind: 'group' | 'factor' | 'total'; group?: string; by?: ByRoll };
  const rows: Row[] = [];
  for (const g of fall.groups) {
    rows.push({ id: g.key, name: g.name, d: g.d, lo: g.lo, hi: g.hi, kind: 'group', by: g.by_roll });
    if (open.includes(g.key)) for (const f of g.factors) if (Math.abs(f.d) >= 0.005) rows.push({ id: f.key, name: f.name, d: f.d, kind: 'factor', group: g.key, by: f.by_roll });
  }
  rows.push({ id: 'total', name: t('baro.g6.fallTotal'), d: -fall.total, lo: fall.hi == null ? null : -fall.hi, hi: fall.lo == null ? null : -fall.lo, kind: 'total' }); // (shown as 'used more' — the margin's difference turned)
  let acc = 0; const pos = rows.map((r) => { if (r.kind === 'group') { const a = acc; acc += r.d; return [a, acc] as const; } if (r.kind === 'total') return [0, r.d] as const; return [0, r.d] as const; });
  const ext = Math.max(0.5, ...rows.flatMap((r, i) => [Math.abs(pos[i][0]), Math.abs(pos[i][1]), Math.abs(r.lo ?? 0), Math.abs(r.hi ?? 0)])) * 1.1;
  const refOnly = firstState === 'none' || firstState === 'cannot';
  const W = 420, L = 150, R = 56, RH = 24, H = rows.length * RH + 26, X = (v: number) => L + ((v + ext) / (2 * ext)) * (W - L - R);
  return (
    <div data-testid="g6-fall-body" data-total={fall.total} data-sum={fall.groups.reduce((s, g) => s + g.d, 0).toFixed(4)} data-ref={refOnly ? 1 : 0}>
      {refOnly && <div className="small muted" data-testid="g6-fall-ref" style={{ fontWeight: 600 }}>{t('baro.g6.fallRef')}</div>}
      <div className="small" style={{ fontWeight: 600, marginBottom: 4, opacity: refOnly ? 0.6 : 1 }} title={fall.total_raw == null ? undefined : t('baro.g6.fallRaw', { v: f1(fall.total_raw), n: fall.trimmed ?? 0 })}>
        {t(y === 'bad' ? 'baro.g6.fallHeadBad' : 'baro.g6.fallHead')}</div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 560 }} role="img" aria-label={t('baro.g6.fall')}>
        <line x1={X(0)} x2={X(0)} y1={4} y2={H - 20} stroke="currentColor" strokeOpacity={0.35} />
        {rows.map((r, i) => {
          const yy = 6 + i * RH, [a, b] = pos[i], worse = b - a > 0 || (r.kind !== 'group' && r.d > 0);
          const fill = r.kind === 'total' ? 'none' : worse ? PLATE_OR : GREEN;
          return (
            <g key={`${r.kind}-${r.id}`} data-testid={`g6-fall-${r.kind}`} data-key={r.id} data-d={r.d} data-roll={r.by?.roll} style={{ cursor: r.kind === 'total' ? 'default' : 'pointer' }}
              onClick={r.kind === 'total' ? undefined : (e) => { // (the name of a group: open / close · the bar · the number: the roll where it differs most)
                const svg = (e.currentTarget as SVGGElement).ownerSVGElement, box = svg?.getBoundingClientRect(), x = box ? ((e.clientX - box.left) / box.width) * W : W;
                if (r.kind === 'group' && x < L) setOpen((o) => (o.includes(r.id) ? o.filter((v) => v !== r.id) : [...o, r.id]));
                else if (r.by && onRoll) onRoll(r.by.roll); }}>
              {r.by && <title>{t('baro.g6.fallTip', { roll: r.by.roll, mid: f1(r.by.mid), a: f1(r.by.min), b: f1(r.by.max) })}</title>}
              <rect x={0} y={yy} width={W} height={RH} fill="transparent" />
              <text x={r.kind === 'factor' ? 18 : 4} y={yy + 15} fontSize={r.kind === 'factor' ? 11 : 12} fontWeight={r.kind === 'total' ? 700 : 400} fill="currentColor">
                {r.kind === 'group' ? `${open.includes(r.id) ? '▾' : '▸'} ` : ''}{r.name}</text>
              <rect x={X(Math.min(a, b))} y={yy + (r.kind === 'factor' ? 7 : 4)} width={Math.max(1, Math.abs(X(b) - X(a)))} height={r.kind === 'factor' ? 8 : 14} fill={fill}
                fillOpacity={(r.kind === 'factor' ? 0.55 : 0.9) * (refOnly ? 0.4 : 1)} stroke={r.kind === 'total' ? 'currentColor' : 'none'} strokeWidth={1.5} />
              {r.lo != null && r.hi != null && r.kind !== 'factor' && <line x1={X(r.kind === 'group' ? a + r.lo : r.lo)} x2={X(r.kind === 'group' ? a + r.hi : r.hi)} y1={yy + 11} y2={yy + 11} stroke="currentColor" strokeWidth={1} />}
              <text x={W - 4} y={yy + 15} fontSize={11} textAnchor="end" fill="currentColor">{f1(r.d)}</text>
            </g>);
        })}
        <text x={X(0)} y={H - 6} fontSize={10} textAnchor="middle" fill="currentColor" fillOpacity={0.7}>0</text>
        <text x={W - R} y={H - 6} fontSize={10} textAnchor="end" fill="currentColor" fillOpacity={0.7}>{t('baro.g6.fallAxis')}</text>
      </svg>
      <div className="small" data-testid="g6-fall-line">{t('baro.g6.fallLine', { d: f1(fall.total), parts: fall.groups.map((g) => `${g.name.split(' (')[0]} ${f1(g.d)}`).join(' · ') })}</div>
      <div className="small muted" data-testid="g6-fall-first">{t('baro.g6.fallFirst', { a: first == null ? '—' : f1(first), b: f1(fall.total) })}</div>
      {fall.capped > 0 && <div className="small muted" data-testid="g6-fall-capped">{t('baro.g6.fallCapped', { n: fall.capped })}</div>}
      {fall.n_rolls < 5 && <div className="small muted">{t('baro.g6.fallFew', { n: fall.n_rolls })}</div>}
    </div>);
}

type PPoint = { eq: string; product: string; n_rolls: number; n_hit: number; x: number | null; y?: number; lo?: number | null; hi?: number | null; state?: string };
export type Plane = { points: PPoint[]; cannot: PPoint[]; waiting: PPoint[]; marks: { x_mid: number | null; y_mark: number | null; y_kind: 'effect' | 'rho' }; make: { n: number; eta: { s: number } } };

/** ② — a point = an equipment × model: across the phenomenon's size · up the effect, worse up · four areas by the two lines · the
 *  'cannot' and 'not made' bands under it · this group ringed. */
export function ImpactPlane({ root, eq, product, ph, y, onPick, fixture }: { root: string | null; eq: string; product: string; ph: string; y: string; /** 동기화 나: a point pressed → that group */ onPick?: (eq: string, product: string) => void;
  /** `?cardsheet=impact` (검토 S8-15b §1): the plane given — nothing fetched */ fixture?: Plane }) {
  const [scope, setScope] = useState<'product' | 'all'>('product');
  const [d0, setD] = useState<Plane | null>(null);
  const d = fixture ?? d0;
  const [k, setK] = useState(0);
  const [job, setJob] = useState<string | null>(null);
  const q = root ? `dataset=${encodeURIComponent(root)}` : '';
  useEffect(() => {
    if (fixture || !root || ph === 'restart') return;
    let live = true;
    void fetch(`/api/eqview/impact/plane?${q}&${new URLSearchParams({ ph, y, scope, product })}`).then((r) => (r.ok ? r.json() : null)).then((x) => { if (live) setD(x as Plane); }).catch(() => {});
    return () => { live = false; };
  }, [root, ph, y, scope, product, k]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!job) return undefined;
    let live = true;
    const tick = () => void fetch(`/api/jobs/${job}?${q}`).then((r) => r.json()).then((s: { status: string }) => {
      if (!live) return;
      setK((x) => x + 1);
      if (s.status === 'running' || s.status === 'queued') window.setTimeout(tick, 2000); else setJob(null);
    }).catch(() => live && setJob(null));
    tick();
    return () => { live = false; };
  }, [job]); // eslint-disable-line react-hooks/exhaustive-deps
  if (ph === 'restart') return <div className="small muted" data-testid="g6-plane-restart">{t('baro.g6.planeRestart')}</div>;
  if (!d) return <div className="small muted">{t('baro.impact.wait')}</div>;
  const pts = d.points.filter((p) => p.x != null && p.y != null);
  const xs = [...pts, ...d.cannot, ...d.waiting].map((p) => p.x).filter((v): v is number => v != null);
  const ys = pts.flatMap((p) => [p.y!, p.lo ?? p.y!, p.hi ?? p.y!]);
  const W = 420, H = 260, L = 44, B = 30, T = 10, R = 10, band = 22;
  const x0 = Math.min(0, ...xs), x1 = Math.max(1e-6, ...xs) * 1.08, y0 = Math.min(0, ...ys, -(d.marks.y_mark ?? 1)), y1 = Math.max(d.marks.y_mark ?? 1, ...ys) * 1.1;
  const X = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R), Y = (v: number) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B - 2 * band);
  const xm = d.marks.x_mid, ym = d.marks.y_mark;
  const col = (s?: string) => (s === 'big' ? PLATE_OR : s === 'small' ? 'rgba(234,88,12,0.55)' : 'rgba(154,160,166,0.9)');
  const me = (p: PPoint) => p.eq === eq && p.product === product;
  const tip = (p: PPoint) => t('baro.g6.planeTip', { eq: p.eq, product: p.product, n: p.n_rolls, h: p.n_hit, x: p.x ?? '—', y: p.y ?? '—', lo: p.lo ?? '—', hi: p.hi ?? '—', s: stateWord(p.state) });
  const make = () => { if (!root) return; void fetch(`/api/eqview/impact/plane/make?${q}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ scope, product }) })
    .then((r) => r.json()).then((j: { job_id?: string | null }) => { if (j.job_id) setJob(j.job_id); else setK((x) => x + 1); }).catch(() => {}); };
  const yb = H - B - 2 * band + 6;
  return (
    <div data-testid="g6-plane" data-ph={ph} data-y={y} data-points={pts.length} data-cannot={d.cannot.length} data-waiting={d.waiting.length}>
      <div className="row small" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
        <span className="seg" role="group">
          {(['product', 'all'] as const).map((s) => <button key={s} type="button" className={`btn sm${scope === s ? ' on' : ''}`} data-testid={`g6-plane-scope-${s}`} onClick={() => setScope(s)}>{t(`baro.g6.planeScope.${s}`)}</button>)}
        </span>
        {d.make.n > 0 && <button type="button" className="core-btn t-body" data-testid="g6-plane-make" disabled={!!job} onClick={make}>
          {job ? t('baro.g6.planeMaking') : t('baro.g6.planeMake', { n: d.make.n, m: Math.max(1, Math.round(d.make.eta.s / 60)) })}</button>}
      </div>
      <div className="small muted">{t('baro.g6.planeHead')}</div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 560 }} role="img" aria-label={t('baro.g6.priority')}>
        {xm != null && ym != null && <rect x={X(xm)} y={T} width={Math.max(0, W - R - X(xm))} height={Math.max(0, Y(ym) - T)} fill={PLATE_OR} fillOpacity={0.08} />}
        {xm != null && <line x1={X(xm)} x2={X(xm)} y1={T} y2={yb - 6} stroke="currentColor" strokeOpacity={0.4} strokeDasharray="4 3" />}
        {ym != null && <line x1={L} x2={W - R} y1={Y(ym)} y2={Y(ym)} stroke="currentColor" strokeOpacity={0.4} strokeDasharray="4 3" />}
        {xm != null && ym != null && <>
          <text x={W - R - 2} y={T + 12} fontSize={10} textAnchor="end" fill={PLATE_OR}>{t('baro.g6.q.first')}</text>
          <text x={L + 4} y={T + 12} fontSize={10} fill="currentColor" fillOpacity={0.7}>{t('baro.g6.q.sensitive')}</text>
          <text x={W - R - 2} y={yb - 20} fontSize={10} textAnchor="end" fill="currentColor" fillOpacity={0.7}>{t('baro.g6.q.watch')}</text>
          <text x={L + 4} y={yb - 20} fontSize={10} fill="currentColor" fillOpacity={0.5}>{t('baro.g6.q.small')}</text></>}
        {pts.map((p) => { const cx = X(p.x!), cy = Y(p.y!), r = p.n_hit >= 10 ? 7 : p.n_hit >= 3 ? 5 : 3.5;
          return (
            <g key={`${p.eq}|${p.product}`} data-testid="g6-plane-point" data-eq={p.eq} data-state={p.state} data-me={me(p) ? 1 : 0} style={{ cursor: onPick ? 'pointer' : undefined }} onClick={() => onPick?.(p.eq, p.product)}>
              <title>{tip(p)}</title>
              {p.lo != null && p.hi != null && <line x1={cx} x2={cx} y1={Y(p.lo)} y2={Y(p.hi)} stroke={col(p.state)} strokeWidth={1} />}
              <circle cx={cx} cy={cy} r={r} fill={p.state === 'none' ? 'none' : col(p.state)} stroke={col(p.state)} strokeWidth={1.5} />
              {me(p) && <><circle cx={cx} cy={cy} r={r + 5} fill="none" stroke="currentColor" strokeWidth={2} /><text x={cx + r + 8} y={cy + 4} fontSize={11} fill="currentColor">{p.eq}</text></>}
            </g>); })}
        {[['cannot', d.cannot, yb + 4], ['waiting', d.waiting, yb + 4 + band]].map(([k2, list, by]) => (
          <g key={k2 as string} data-testid={`g6-plane-band-${k2}`}>
            <text x={4} y={(by as number) + 4} fontSize={10} fill="currentColor" fillOpacity={0.7}>{t(`baro.g6.plane.${k2}`, { n: (list as PPoint[]).length })}</text>
            {(list as PPoint[]).filter((p) => p.x != null).map((p) => <circle key={`${p.eq}|${p.product}`} cx={X(p.x!)} cy={by as number} r={3.5} fill="none" stroke="currentColor" strokeOpacity={me(p) ? 1 : 0.5} strokeDasharray="2 2"><title>{tip(p)}</title></circle>)}
          </g>))}
        <text x={W - R} y={H - 4} fontSize={10} textAnchor="end" fill="currentColor" fillOpacity={0.75}>{t('baro.g6.planeX', { ph: t(`baro.impact.ph.${ph}`) })}</text>
        {(() => { const cy = (T + yb - 6) / 2; return <text x={12} y={cy} fontSize={10} textAnchor="middle" fill="currentColor" fillOpacity={0.75} transform={`rotate(-90 12 ${cy})`}>{t(d.marks.y_kind === 'rho' ? 'baro.g6.planeYrho' : 'baro.g6.planeY', { y: t(`baro.impact.y.${y}`) })}</text>; })()}
        {[0, ym].filter((v): v is number => v != null).map((v) => <text key={`yt${v}`} x={L - 4} y={Y(v) + 3} fontSize={9} textAnchor="end" fill="currentColor" fillOpacity={0.7}>{v}</text>)}
        {(() => { // (G6-3: three across — the left end · the middle line · the right end, round numbers)
          const nice = (v: number) => { const m = 10 ** Math.floor(Math.log10(Math.max(1e-9, Math.abs(v)))); return Math.round(v / m) * m; };
          const ticks = [...new Set([nice(x0), ...(xm != null ? [Number(xm.toFixed(1))] : []), nice(x1 / 1.08)])].filter((v) => v >= x0 && v <= x1);
          return ticks.map((v) => <text key={`xt${v}`} data-testid="g6-plane-xtick" x={X(v)} y={yb - 2} fontSize={9} textAnchor="middle" fill="currentColor" fillOpacity={0.7}>{v}</text>); })()}
      </svg>
      {root && <a className="core-btn t-body" data-testid="g6-plane-xlsx" href={`/api/eqview/impact/plane.xlsx?${q}&${new URLSearchParams({ ph, y, scope, product })}`} download>{t('baro.wi.xlsx')}</a>}
    </div>);
}
