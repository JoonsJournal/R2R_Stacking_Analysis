// 걸음 0 S7 자리 잡기 §2 (switch settleCard): the card at the top of 원인 분석 › '롤 위치' · '다시 시작' — only when settling was found.
// Head: the picture letter · '{EQ} · 초반 자리 잡기' · '확인 필요' · the rolls' band (found · not · cannot) · three numbers: the first
// bar's size |A| µm · 'n 번째 bar 에서 자리 잡음' · NG of the first n bars against the rest. ① a film strip (bars 1 ~ 8 of the
// representative roll, from above, in its mode's shape, exaggerated) · ② the starts laid over each other (bar 1 ~ 20, each roll's
// start minus its level — faint lines, the middle line and its 25 ~ 75 % band) · ③ rolls × the first 12 bars (|deviation|, five
// steps of one hue; a bar after a long stop outlined) · the value bars. The numbers are the answer's (fit · settled_at · stop_at ·
// ng_split — nothing reckoned here but the drawing). Old-frame file: words by useWinWords (the old word in the old frame).
import { useWinWords } from '../../lib/winStore';
import { GlyphPlain } from '../../components/GlyphPlain';
import type { CauseFamily, CauseRoll } from '../../api';
import { useRef, useState } from 'react';
import { useChartNav } from '../../lib/useChartNav';
import { saveCardPng } from '../../lib/cardPng';
import { saveCardPdf } from '../../lib/cardPdf';
import type { Tool } from '../../lib/interaction';
import { BAND_HATCH, RollBand } from './rollBand';

export const SETTLE_CARD = { on: true }; // (the switch — off: no card)

type Fit = { A: number; tau: number; level: number; k0: number } | null;
type StopAt = { bar: number; gap_min: number; jump: number };
type Split = { n: number; first: { ng: number; bars: number; rate: number | null }; rest: { ng: number; bars: number; rate: number | null } } | null;
type Settle = CauseFamily & { fit?: Fit[]; settled_at?: (number | null)[]; stop_at?: StopAt[][]; ng_split?: Split };

const median = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const quant = (xs: number[], q: number): number => { const s = [...xs].sort((a, b) => a - b); const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const OR = (a: number) => `rgba(234,88,12,${a})`; // (검토 S7-107 §2: the phenomenon's size orange — red is NG only (U-155))
const pct = (r: number | null | undefined) => (r == null ? '–' : `${Math.round(r * 1000) / 10}`);

/** The card's rolls: found (a size, a fit) in time order with the representative one — |A| at the middle. */
export function settleRolls(f: Settle) {
  const found = f.per_roll.map((A, i) => ({ i, A: A ?? 0, fit: f.fit?.[i] ?? null, k: f.settled_at?.[i] ?? null })).filter((x) => x.A !== 0 && x.fit);
  if (!found.length) return null;
  const mid = median(found.map((x) => Math.abs(x.A)));
  const rep = found.reduce((b, x) => (Math.abs(Math.abs(x.A) - mid) < Math.abs(Math.abs(b.A) - mid) ? x : b), found[0]);
  const ks = found.map((x) => x.k).filter((k): k is number => k != null);
  return { found, rep, n: f.ng_split?.n ?? (ks.length ? Math.round(median(ks)) : null) };
}

export function SettleCard({ eq, f, rolls, onRoll }: { eq: string; f: CauseFamily; rolls: CauseRoll[]; onRoll?: (roll: string) => void }) {
  const w = useWinWords();
  const g = f as Settle;
  const s = SETTLE_CARD.on && g.fit ? settleRolls(g) : null;
  if (!s) return null;
  const mode = g.mode ?? 'Sx', curves = g.curves ?? [], split = g.ng_split ?? null;
  const dev = (i: number) => { const fit = g.fit?.[i]; return fit ? (curves[i] ?? []).map((v) => v - fit.level) : []; };
  const isFound = (i: number) => s.found.some((x) => x.i === i);
  // ── head ──
  const head = (
    <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span data-testid="settle-card-icon" style={{ display: 'inline-flex', width: 24, height: 24, flex: '0 0 24px' }}><GlyphPlain set="ph" k="settle" size={24} /></span>
      <b style={{ fontSize: 15 }} data-testid="settle-card-title">{w('baro.card.settle.title', { eq }, `${eq} · 초반 자리 잡기`)}</b>
      <span className="chip warn">{w('baro.card.check', {}, '확인 필요')}</span>
      <button type="button" className="btn sm" data-testid="settle-card-png" style={{ marginLeft: 'auto' }} data-png-skip
        onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=settle-card]'); if (el) void saveCardPng(el, `자리잡기_${eq}`); }}>{w('baro.c.export.img', {}, '그림으로')}</button>
      <button type="button" className="btn sm" data-testid="settle-card-pdf" data-png-skip /* (U-191 카드 PDF: one A4 page) */
        onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=settle-card]'); if (el) void saveCardPdf(el, `자리잡기_${eq}`); }}>{w('baro.card.pdf', {}, 'PDF 로')}</button>
    </div>
  );
  const band = (
    <RollBand cols={rolls.map((r) => ({ key: r.roll, t0: r.t0 ?? null }))} rows={[{ key: 'settle', name: '' }]} testid="settle-card-band" cellTestid="settle-card-band-cell"
      title={w('baro.card.settle.band', { k: s.found.length, n: rolls.length }, `롤 ${s.found.length} / ${rolls.length}`)} aria={w('baro.card.settle.bandAria', {}, '롤마다 자리 잡기 — 붉은빛 찾음 · 잿빛 안 나옴 · 빗금 볼 수 없음')}
      cell={(_r, c, i) => (g.per_roll[i] == null ? { state: 'cannot', fill: BAND_HATCH, tip: w('baro.card.settle.cannot', { roll: c.key }, `${c.key} — 볼 수 없음`) }
        : isFound(i) ? { state: 'found', fill: OR(0.75), tip: w('baro.card.settle.found', { roll: c.key, a: Math.abs(g.per_roll[i] ?? 0).toFixed(1) }, `${c.key} — 자리 잡기 ${Math.abs(g.per_roll[i] ?? 0).toFixed(1)} µm`) }
        : { state: 'none', fill: 'rgba(154,160,166,0.35)', tip: w('baro.card.settle.none', { roll: c.key }, `${c.key} — 안 나옴`) })}
      onCell={onRoll ? (_r, c) => onRoll(c.key) : undefined} />
  );
  // ── the three numbers ──
  const nums = (
    <div className="row" style={{ gap: 18, margin: '6px 0', flexWrap: 'wrap' }} data-testid="settle-card-nums">
      <div><div className="small muted">{w('baro.card.settle.first', {}, '첫 bar 의 어긋남')}</div><b data-testid="settle-card-a" style={{ fontSize: 18 }}>{Math.abs(s.rep.A).toFixed(1)} µm</b></div>
      <div><div className="small muted">{w('baro.card.settle.at', {}, '자리 잡음')}</div><b data-testid="settle-card-n" style={{ fontSize: 18 }}>{s.n != null ? w('baro.card.settle.nth', { n: s.n }, `${s.n} 번째 bar`) : '–'}</b>
        <div className="small muted" data-testid="settle-card-n-of">{w('baro.card.settle.midOf', { k: s.found.length }, `롤 ${s.found.length}개의 가운데 값`)}</div></div>
      <div><div className="small muted">{w('baro.card.settle.ng', { n: s.n ?? '–' }, `처음 ${s.n ?? '–'} bar 의 NG 대 나머지`)}</div><b data-testid="settle-card-ng" style={{ fontSize: 18 }}>{pct(split?.first.rate)} % · {pct(split?.rest.rate)} %</b></div>
    </div>
  );
  // ── ① the film strip: bars 1 ~ 8 of the representative roll, from above, exaggerated (the largest a quarter of the side) ──
  const d0 = dev(s.rep.i).slice(0, 8), big = Math.max(1e-9, ...d0.map((v) => Math.abs(v))), B = 56, gap = 14, k = (B / 4) / big; // (검토 S7-107 §2-3)
  const plate = (v: number, j: number) => {
    const x0 = 6 + j * (B + gap), y0 = 8, d = (Number.isFinite(v) ? v : 0) * k, grey = s.rep.k != null && j + 1 >= s.rep.k; // (검토 S7-108 §2: the roll's own settled bar)
    const r = mode === 'Tx' ? [x0 + d, y0, B, B] : mode === 'Ty' ? [x0, y0 - d, B, B] : mode === 'Sy' ? [x0, y0 - d / 2, B, B + d] : [x0 - d / 2, y0, B + d, B];
    const cx0 = x0 + B / 2, cy0 = y0 + B / 2, cx1 = r[0] + r[2] / 2, cy1 = r[1] + r[3] / 2, ex = mode === 'Sx' ? x0 + B + d / 2 : mode === 'Sy' ? cx0 : cx1, ey = mode === 'Sy' ? y0 - d / 2 : cy1;
    const ax = mode === 'Sx' ? x0 + B : cx0, ay = mode === 'Sy' ? y0 : cy0, col = grey ? 'rgba(154,160,166,0.9)' : OR(0.95); // (the arrow: the design's edge or centre → the actual's)
    return (<g key={j} data-testid="settle-film-plate">
      <rect x={x0} y={y0} width={B} height={B} fill="none" stroke="currentColor" strokeOpacity={0.4} strokeDasharray="3 3" />
      <rect x={r[0]} y={r[1]} width={Math.max(2, r[2])} height={Math.max(2, r[3])} fill={grey ? 'rgba(154,160,166,0.25)' : OR(0.18)} stroke={col} />
      {Math.hypot(ex - ax, ey - ay) >= 3 && <line x1={ax} y1={ay} x2={ex} y2={ey} stroke={col} strokeWidth={1.5} markerEnd={grey ? 'url(#settle-arr-g)' : 'url(#settle-arr)'} />}
      <text x={x0 + B / 2} y={y0 + B + 15} fontSize={11} textAnchor="middle" fill="currentColor">{j + 1}</text>
      <text x={x0 + B / 2} y={y0 + B + 28} fontSize={9.5} textAnchor="middle" fill="currentColor" fillOpacity={0.75} data-testid="settle-film-um">{Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(1)}` : '–'}</text></g>);
  };
  const film = (
    <div data-testid="settle-film"><div className="small" style={{ fontWeight: 600 }}>{w('baro.card.settle.film', { roll: rolls[s.rep.i]?.roll ?? '' }, `① 처음 bar 여덟 — 위에서 봄 (${rolls[s.rep.i]?.roll ?? ''} · 과장)`)}</div>
      {s.rep.k != null && s.rep.k > 8 && <div className="small" data-testid="settle-film-late">{w('baro.card.settle.repLate', { n: s.rep.k }, `이 롤은 ${s.rep.k} 번째에 자리 잡음`)}</div>}
      <div className="small muted" data-testid="settle-film-scale">{w('baro.card.settle.filmScale', { big: big.toFixed(1) }, `가장 큰 어긋남 ${big.toFixed(1)} µm = 변의 ¼ · 아래 수 = bar 마다 µm`)}</div>
      <svg width={12 + 8 * (B + gap)} height={B + 44} role="img" aria-label={w('baro.card.settle.filmAria', {}, '처음 bar 여덟의 위에서 본 판')}>
        <defs><marker id="settle-arr" viewBox="0 0 6 6" refX={5} refY={3} markerWidth={5} markerHeight={5} orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill={OR(0.95)} /></marker>
          <marker id="settle-arr-g" viewBox="0 0 6 6" refX={5} refY={3} markerWidth={5} markerHeight={5} orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="rgba(154,160,166,0.9)" /></marker></defs>
        {d0.map(plate)}</svg></div>
  );
  // ── ② the starts laid over each other: bar order · each found roll's start minus its level (U-185 controls — Overlay) ──
  const over = (
    <div data-testid="settle-overlay"><div className="small" style={{ fontWeight: 600 }}>{w('baro.card.settle.over', {}, '② 롤의 처음을 맞춰 겹침 — 가로 bar 차례 · 세로 제 수준에서 어긋남(µm)')}</div>
      <Overlay lines={s.found.map((x) => ({ d: dev(x.i), roll: rolls[x.i]?.roll ?? '' }))} fit={s.rep.fit} n={s.n} nth={(k) => w('baro.card.settle.nth', { n: k }, `${k} 번째 bar`)} aria={w('baro.card.settle.overAria', {}, '롤마다의 처음 — 가운데 선과 띠')} onRoll={onRoll} /></div>
  );
  // ── ③ rolls × the first 12 bars: |deviation| in five steps of one hue · a bar after a long stop outlined ──
  const top = Math.max(1e-9, ...s.found.flatMap((x) => dev(x.i).slice(0, 12).map((v) => Math.abs(v))).filter(Number.isFinite));
  const step = (v: number) => (Number.isFinite(v) ? Math.min(4, Math.floor((Math.abs(v) / top) * 5)) : -1);
  const heat = (
    <div data-testid="settle-heat"><div className="small" style={{ fontWeight: 600 }}>{w('baro.card.settle.heat', {}, '③ 롤 × 처음 12 bar — 어긋남의 크기 · 흰 테 = 긴 쉼 뒤')}</div>
      <svg width={70 + 12 * 18} height={14 + s.found.length * 16} role="img" aria-label={w('baro.card.settle.heatAria', {}, '롤마다 처음 12 bar 의 어긋남')}>
        {Array.from({ length: 12 }, (_, j) => <text key={j} x={70 + j * 18 + 8} y={10} fontSize={9} textAnchor="middle" fill="currentColor">{j + 1}</text>)}
        {s.found.map((x, r) => { const d = dev(x.i).slice(0, 12), stops = new Set((g.stop_at?.[x.i] ?? []).map((t) => t.bar));
          return (<g key={x.i} data-testid="settle-heat-row" data-roll={rolls[x.i]?.roll} style={{ cursor: onRoll ? 'pointer' : undefined }} onClick={onRoll ? () => onRoll(rolls[x.i]?.roll ?? '') : undefined}>
            <text x={66} y={14 + r * 16 + 11} fontSize={10} textAnchor="end" fill="currentColor">{(rolls[x.i]?.roll ?? '').split('@')[0]}</text>
            {d.map((v, j) => { const st = step(v); return <rect key={j} x={70 + j * 18} y={14 + r * 16} width={16} height={14} fill={st < 0 ? 'none' : OR(Number((0.15 + st * 0.2).toFixed(2)))}
              stroke={stops.has(j + 1) ? '#ffffff' : 'none'} strokeWidth={stops.has(j + 1) ? 2 : 0} />; })}</g>); })}
      </svg>
      <div className="small muted" data-testid="settle-heat-legend">{w('baro.card.settle.heatLegend', { top: top.toFixed(1) }, `옅음 0 — 짙음 ${top.toFixed(1)} µm · 흰 테 = 긴 쉼 뒤`)}</div></div>
  );
  // ── the value: NG of the first n bars against the rest ──
  const bar = (label: string, x: { ng: number; bars: number; rate: number | null }) => (
    <div className="row" style={{ gap: 8, alignItems: 'center' }}><span className="small" style={{ width: 120 }}>{label}</span>
      <span style={{ display: 'inline-block', height: 10, width: Math.round(160 * (x.rate ?? 0)) + 1, background: 'rgba(220,38,38,0.7)' }} />
      <span className="small">{pct(x.rate)} % ({x.ng} / {x.bars})</span></div>
  );
  const value = split ? (
    <div data-testid="settle-value" style={{ marginTop: 6 }}>
      {bar(w('baro.card.settle.firstN', { n: split.n }, `처음 ${split.n} bar`), split.first)}
      {bar(w('baro.card.settle.rest', {}, '나머지'), split.rest)}
      <div className="small muted">{w('baro.card.settle.later', {}, '같은 롤 안 견줌은 영향 보기(rc6)에서')}</div>
    </div>
  ) : null;
  return (
    <div className="panel" data-testid="settle-card" data-mode={mode} style={{ marginBottom: 10, padding: 10 }}>
      {head}{band}{nums}{film}{over}{heat}{value}
    </div>
  );
}

/** ② with the charts' one set of controls (U-185): bar order across (bars 1 ~ 20 first · zoom · pan to every bar) · the values zoom
 *  (Shift + wheel over the value axis) · Home both back. A line pressed → that roll (동기화 나). */
function Overlay({ lines, fit, n, nth, aria, onRoll }: { lines: { d: number[]; roll: string }[]; fit?: Fit; n: number | null; nth: (k: number) => string; aria: string; onRoll?: (roll: string) => void }) {
  const W2 = 420, H2 = 150, L2 = 36, T2 = 8;
  const maxN = Math.max(20, ...lines.map((l) => l.d.length));
  const [range, setRange] = useState<[number, number] | null>(null), [vz, setVz] = useState(1), [tool, setTool] = useState<Tool>('select');
  const box = useRef<HTMLDivElement | null>(null);
  const [a, b] = range ?? [1, Math.min(20, maxN)];
  const X = (j: number) => L2 + ((j + 1 - a) / Math.max(1e-9, b - a)) * (W2 - L2 - 8);
  const unitAt = (cx: number) => { const r = box.current?.getBoundingClientRect(); return r ? a + ((cx - r.left - L2) / (W2 - L2 - 8)) * (b - a) : a; };
  const { ref } = useChartNav({ axis: 'x', full: [1, maxN], range: [a, b], minSpan: 4, /* (the shown span — bars 1 ~ 20 first, not the whole) */ name: 'settle', tool, setTool, unitAt: (cx) => unitAt(cx),
    setRange: (r) => setRange(r ? [Math.max(1, r[0]), Math.min(maxN, r[1])] : null), onHomeAll: () => { setRange(null); setVz(1); },
    valueZone: (_t, cx) => { const r = box.current?.getBoundingClientRect(); return !!r && cx - r.left < L2; }, onValueZoom: (f) => setVz((v) => Math.max(0.05, Math.min(20, v * f))) });
  const shown = lines.map((l) => l.d.slice(Math.max(0, Math.floor(a) - 1), Math.ceil(b)));
  const vis = shown.flat().filter(Number.isFinite).map((v) => Math.abs(v)); // (검토 S7-107 §2-1: the 95 % of the shown values — one roll's jump does not flatten the rest; beyond: ▲ ▼)
  const lim = Math.max(1e-9, vis.length ? quant(vis, 0.95) : 1) * vz;
  const Y = (v: number) => T2 + (1 - (Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim)) * (H2 - T2 - 18);
  const J = Array.from({ length: maxN }, (_, j) => j).filter((j) => j + 1 >= Math.floor(a) && j + 1 <= Math.ceil(b));
  const at = (j: number) => lines.map((l) => l.d[j]).filter(Number.isFinite);
  const mid = J.map((j) => (at(j).length ? median(at(j)) : NaN)), lo = J.map((j) => (at(j).length ? quant(at(j), 0.25) : NaN)), hi = J.map((j) => (at(j).length ? quant(at(j), 0.75) : NaN));
  const path = (ys: number[]) => ys.map((v, k) => (Number.isFinite(v) ? `${k && Number.isFinite(ys[k - 1]) ? 'L' : 'M'}${X(J[k]).toFixed(1)},${Y(v).toFixed(1)}` : '')).join('');
  const bandPath = lo.length && lo.every(Number.isFinite) ? `${path(hi)}${[...lo].reverse().map((v, k) => `L${X(J[J.length - 1 - k]).toFixed(1)},${Y(v).toFixed(1)}`).join('')}Z` : '';
  const stepT = [1, 2, 5, 10, 20, 50, 100].find((x) => (b - a) / x <= 5) ?? 200; // (검토 S7-107 §2-2: 1 · 5 · 10 · 15 · 20 — even steps)
  const ticks = [Math.round(a), ...Array.from({ length: Math.floor(b / stepT) }, (_, i) => (i + 1) * stepT).filter((x) => x > a + stepT * 0.4 && x <= b)];
  return (
    <div ref={(el) => { box.current = el; ref(el); }} data-testid="settle-overlay-box" data-range={`${Math.round(a)}-${Math.round(b)}`} style={{ width: W2 }}>
      <svg width={W2} height={H2} role="img" aria-label={aria}>
        <defs><clipPath id="settle-clip"><rect x={L2} y={0} width={W2 - L2 - 8} height={H2} /></clipPath></defs>
        <line x1={L2} x2={W2 - 8} y1={Y(0)} y2={Y(0)} stroke="currentColor" strokeOpacity={0.4} />
        <g clipPath="url(#settle-clip)">
          {bandPath && <path d={bandPath} fill={OR(0.12)} />}
          {lines.map((l, i) => <path key={i} d={path(J.map((j) => l.d[j]))} fill="none" stroke={OR(0.35)} strokeWidth={1} data-testid="settle-overlay-line" data-roll={l.roll}
            style={{ cursor: onRoll ? 'pointer' : undefined }} onClick={onRoll ? () => onRoll(l.roll) : undefined} />)}
          <path d={path(mid)} fill="none" stroke={OR(0.95)} strokeWidth={2} />
          {fit && fit.tau > 0 && <path d={path(J.map((j) => fit.A * Math.exp(-j / fit.tau)))} fill="none" stroke="currentColor" strokeOpacity={0.55} strokeDasharray="4 3" data-testid="settle-overlay-fit" />}{/* (검토 S7-108 §2: the representative roll's fitted approach — towards 0) */}
          {lines.flatMap((l, i) => J.filter((j) => Number.isFinite(l.d[j]) && Math.abs(l.d[j]) > lim).map((j) => <text key={`${i}-${j}`} x={X(j)} y={l.d[j] > 0 ? T2 + 8 : H2 - 20} fontSize={9} textAnchor="middle" fill={OR(0.95)} data-testid="settle-overlay-beyond">{l.d[j] > 0 ? '▲' : '▼'}</text>))}
          {n != null && n >= a && n <= b && <g><line x1={X(n - 1)} x2={X(n - 1)} y1={T2} y2={H2 - 18} stroke="currentColor" strokeDasharray="4 3" strokeOpacity={0.7} />
            <text x={X(n - 1) + 4} y={T2 + 10} fontSize={11} fill="currentColor">{nth(n)}</text></g>}
        </g>
        <text x={L2 - 4} y={Y(lim) + 4} fontSize={10} textAnchor="end" fill="currentColor">{lim.toFixed(1)}</text>
        <text x={L2 - 4} y={Y(-lim) + 4} fontSize={10} textAnchor="end" fill="currentColor">{(-lim).toFixed(1)}</text>
        {ticks.map((k) => <text key={k} x={X(k - 1)} y={H2 - 4} fontSize={10} textAnchor="middle" fill="currentColor">{k}</text>)}
      </svg>
    </div>
  );
}
