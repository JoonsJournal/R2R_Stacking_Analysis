// 걸음 0 S7 사행 §B-2 (switch swayCard): '사행' — 원인 분석 › '사행' at the top. Head: the picture letter · '{EQ} · 사행' · '확인 필요' ·
// the rolls' band (found = orange). Three numbers: the wave ± µm (pp ÷ 2 · the found rolls' median) · the period about n layers (T12:
// steady / shortens as it unwinds — last ÷ first) · found k / n. ① one period in six scenes of the representative roll (its own wave —
// 0 · 60 · … · 300°): the plate moved across (CD) — dotted = in place · solid = at that phase · out orange · left blue · ② from above:
// the CD flow over the stacked layers (the representative bold · the others light · from their first place) + a light band of the
// wave's height · under it the period's dots (ridge_x × ridges — level = steady · falling = shortens) · U-185 · ③ folded on the period:
// each roll's wave light · the middle line and its 25 ~ 75 % band · the value rows (roll · wave ± · NG k / n). Numbers = the answer's
// (flow · ridge_x · ridges · wave · pp · ng_roll · x_kind). Old-frame file: words by useWinWords.
import { useEffect, useRef, useState } from 'react';
import { useWinWords } from '../../lib/winStore';
import { useTheme } from '../../lib/theme';
import { plateOn } from '../../lib/cardPlate';
import { PlatePanel } from './platePanel';
import { GlyphPlain } from '../../components/GlyphPlain';
import { saveCardPng } from '../../lib/cardPng';
import { saveCardPdf } from '../../lib/cardPdf';
import { TracePlate } from '../../lib/trace';
import { useChartNav } from '../../lib/useChartNav';
import type { Tool } from '../../lib/interaction';
import type { CauseFamily, CauseRoll } from '../../api';
import { BAND_HATCH, RollBand } from './rollBand';
import { CmpRow, modelOf } from './cmpRow';

export const SWAY_CARD = { on: true };

type Wave = { period: number; med: (number | null)[]; q25: (number | null)[]; q75: (number | null)[] };
export type Sway = CauseFamily & { flow?: { x: number; y: number }[][]; ridge_x?: number[][]; ridges?: (number | null)[][]; wave?: (Wave | null)[]; pp?: (number | null)[];
  ng_roll?: ({ ng: number; bars: number } | null)[]; x_kind?: 'cum' | 'place'; period_layers?: number | null };

const OR = (a: number) => `rgba(234,88,12,${a})`;
const num = (v: number | null | undefined) => (v == null ? NaN : v);
const median = (xs: number[]) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const quant = (xs: number[], q: number) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return NaN; const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const ticksOf = (lo: number, hi: number, n = 4) => { const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(Math.max(1e-9, raw))), st = [1, 2, 5, 10].map((m) => m * p).find((x) => x >= raw) ?? 10 * p; const out = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) out.push(+v.toFixed(6)); return out; }; // (1 · 2 · 5 × 10ⁿ)
const sgn = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;

/** The card's rolls: found (a wave) · the representative (pp nearest the median) · the wave ± · T12's last ÷ first (as the server's). */
export function swayRolls(f: Sway) {
  const n = f.pp?.length ?? 0, found: { i: number; pp: number; w: Wave }[] = [];
  for (let i = 0; i < n; i++) { const p = f.pp?.[i], w = f.wave?.[i]; if (p != null && w) found.push({ i, pp: p, w }); }
  if (!found.length) return null;
  const mid = median(found.map((r) => r.pp));
  const rep = found.reduce((b, r) => (Math.abs(r.pp - mid) < Math.abs(b.pp - mid) ? r : b), found[0]);
  const ratios = (f.ridges ?? []).map((rd) => { const p = rd.filter((x): x is number => !!x); if (p.length < 3) return NaN; const t = Math.max(1, Math.floor(p.length / 3)); const a = median(p.slice(0, t)), b = median(p.slice(-t)); return a ? b / a : 1; }).filter(Number.isFinite);
  return { found, rep, amp: mid / 2, ratio: ratios.length ? median(ratios) : null };
}

/** ② the flow from above, with the charts' one set of controls (U-185): the stacked layers across (zoom · pan · Home) · the values
 *  zoom (Shift + wheel over the value axis). A line pressed → that roll (동기화 나). */
function Flow({ lines, rep, dots, words, onRoll, plate }: { lines: { roll: string; pts: { x: number; y: number }[] }[]; rep: number; dots: { x: number; p: number; rep: boolean }[];
  words: { aria: string; axis: string; dots: string }; onRoll?: (roll: string) => void;
  plate?: { period: number; label: string; note?: string } }) { // (S7-191 ② -2 · 판 2: no dots row · one bracket of a period over the wave · opens on ten periods)
  const W2 = 460, H2 = plate ? 170 : 150, HD = plate ? 0 : 58, L2 = 40, T2 = plate ? 30 : 8;
  const xMax = Math.max(1, ...lines.flatMap((l) => l.pts.map((p) => p.x)));
  const [range, setRange] = useState<[number, number] | null>(() => (plate && plate.period > 0 && plate.period * 10 < xMax ? [0, plate.period * 10] : null)), [vz, setVz] = useState(1), [tool, setTool] = useState<Tool>('select');
  const box = useRef<HTMLDivElement | null>(null);
  const [a, b] = range ?? [0, xMax];
  const X = (x: number) => L2 + ((x - a) / Math.max(1e-9, b - a)) * (W2 - L2 - 8);
  const unitAt = (cx: number) => { const r = box.current?.getBoundingClientRect(); return r ? a + ((cx - r.left - L2) / (W2 - L2 - 8)) * (b - a) : a; };
  const { ref } = useChartNav({ axis: 'x', full: [0, xMax], range: [a, b], minSpan: 10, name: 'sway', tool, setTool, unitAt: (cx) => unitAt(cx),
    setRange: (r) => setRange(r ? [Math.max(0, r[0]), Math.min(xMax, r[1])] : null), onHomeAll: () => { setRange(null); setVz(1); },
    valueZone: (_t, cx) => { const r = box.current?.getBoundingClientRect(); return !!r && cx - r.left < L2; }, onValueZoom: (f) => setVz((v) => Math.max(0.05, Math.min(20, v * f))) });
  // (검토 S7-118: bins of ~3 px over the shown layers — each roll's median line; the representative's 5 ~ 95 % band in its bins. The
  //  vertical range = the whole of the median lines and the band + 5 % (the wave's tops are the content — this chart only; others keep
  //  the 95 %) · the values zoom about its middle · ▲ ▼ only where the band runs over (after a values zoom))
  const nb = Math.max(20, Math.round((W2 - L2 - 8) / 3)), bw = Math.max(1e-9, (b - a) / nb);
  const binned = (pts: { x: number; y: number }[]) => { const g: number[][] = Array.from({ length: nb }, () => []); for (const p of pts) { if (p.x < a || p.x > b) continue; g[Math.min(nb - 1, Math.floor((p.x - a) / bw))].push(p.y); }
    return g.map((v, k) => ({ x: a + (k + 0.5) * bw, m: v.length ? median(v) : NaN, lo: v.length ? quant(v, 0.05) : NaN, hi: v.length ? quant(v, 0.95) : NaN })).filter((q) => Number.isFinite(q.m)); };
  const bins = lines.map((l) => binned(l.pts)), R = bins[rep] ?? [];
  const ms = [...bins.flat().map((q) => q.m), ...R.flatMap((q) => [q.lo, q.hi])].filter(Number.isFinite), m0 = ms.length ? Math.min(...ms) : -1, m1 = ms.length ? Math.max(...ms) : 1, pad = Math.max(1e-6, (m1 - m0) * 0.05), mid = (m0 + m1) / 2, half = ((m1 - m0) / 2 + pad) * vz; // (12/6: the band too — a bin is about one period, so its 5 ~ 95 % holds the wave itself: on the lines' range alone 24 ▲ ▼ on X5 (21 with 25 ~ 75 %))
  const lo = mid - half, hi = mid + half;
  const Y = (v: number) => T2 + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / Math.max(1e-9, hi - lo)) * (H2 - T2 - 18);
  const path = (q: { x: number; m: number }[]) => q.map((p, j) => `${j ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.m).toFixed(1)}`).join('');
  const bandPath = R.length > 1 ? `${R.map((p, j) => `${j ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.hi).toFixed(1)}`).join('')}${[...R].reverse().map((p) => `L${X(p.x).toFixed(1)},${Y(p.lo).toFixed(1)}`).join('')}Z` : '';
  const seen = new Set<string>(), out = R.flatMap((p) => [...(p.hi > hi ? [{ x: p.x, up: true }] : []), ...(p.lo < lo ? [{ x: p.x, up: false }] : [])]).filter((o) => { const key = `${Math.round(X(o.x) / 24)}${o.up}`; if (seen.has(key)) return false; seen.add(key); return true; }); // (one ▲ ▼ per 24 px)
  const pMax = Math.max(1, ...dots.map((d) => d.p)), pMin = Math.min(pMax - 1, ...dots.map((d) => d.p)), DY = (p: number) => HD - 8 - ((p - pMin) / Math.max(1e-9, pMax - pMin)) * (HD - 26);
  return (
    <div ref={(el) => { box.current = el; ref(el); }} data-testid="sway-flow-box" data-range={`${Math.round(a)}-${Math.round(b)}`} style={{ width: W2 }}>
      <svg width={W2} height={H2 + HD} role="img" aria-label={words.aria}>
        <defs><clipPath id="sway-clip"><rect x={L2} y={0} width={W2 - L2 - 8} height={H2 + HD} /></clipPath></defs>
        {lo < 0 && hi > 0 && <line x1={L2} x2={W2 - 8} y1={Y(0)} y2={Y(0)} stroke="currentColor" strokeOpacity={0.4} />}
        <g clipPath="url(#sway-clip)">
          {bandPath && <path d={bandPath} fill={OR(0.12)} data-testid="sway-flow-band" />}
          {lines.map((l, k) => (k === rep ? null : <path key={l.roll} d={path(bins[k])} fill="none" stroke="rgba(154,160,166,0.7)" strokeWidth={1.1} data-testid="sway-flow-line" data-nav-skip data-roll={l.roll} style={{ cursor: onRoll ? 'pointer' : undefined }} onClick={onRoll ? () => onRoll(l.roll) : undefined} />))}
          {R.length > 0 && <path d={path(R)} fill="none" stroke={OR(0.95)} strokeWidth={2} data-testid="sway-flow-line" data-nav-skip data-roll={lines[rep].roll} data-rep="1" style={{ cursor: onRoll ? 'pointer' : undefined }} onClick={onRoll ? () => onRoll(lines[rep].roll) : undefined} />}
          {out.map((o, j) => <text key={j} x={X(o.x)} y={o.up ? T2 + 6 : H2 - 20} fontSize={8} textAnchor="middle" fill="currentColor" fillOpacity={0.7}>{o.up ? '▲' : '▼'}</text>)}
          {!plate && <g transform={`translate(0 ${H2 + 4})`} data-testid="sway-dots">
            <line x1={L2} x2={W2 - 8} y1={HD - 8} y2={HD - 8} stroke="currentColor" strokeOpacity={0.2} />
            {dots.filter((d) => d.x >= a && d.x <= b).map((d, j) => <circle key={j} cx={X(d.x)} cy={DY(d.p)} r={d.rep ? 2.6 : 1.8} fill={d.rep ? OR(0.95) : 'rgba(154,160,166,0.8)'} data-testid="sway-dot" />)}
          </g>}
        </g>
        {ticksOf(lo, hi, 6).map((v) => <text key={`y${v}`} x={L2 - 4} y={Y(v) + 4} fontSize={10} textAnchor="end" fill="currentColor">{v}</text>)}
        {ticksOf(a, b, 5).map((v) => <text key={`x${v}`} x={X(v)} y={H2 - 4} fontSize={10} textAnchor="middle" fill="currentColor">{v}</text>)}
        <text x={W2 - 8} y={H2 - 16} fontSize={10} textAnchor="end" fill="currentColor" fillOpacity={0.75}>{words.axis}</text>
        {!plate && <><text x={L2 - 4} y={H2 + 4 + DY(pMax) + 3} fontSize={9} textAnchor="end" fill="currentColor">{Math.round(pMax)}</text>
        {pMin < pMax - 0.5 && <text x={L2 - 4} y={H2 + 4 + DY(pMin) + 3} fontSize={9} textAnchor="end" fill="currentColor">{Math.round(pMin)}</text>}
        <text x={W2 - 8} y={H2 + 14} fontSize={9} textAnchor="end" fill="currentColor" fillOpacity={0.75}>{words.dots}</text></>}
        {plate && (() => { // (the bracket: one period from the first top of the representative's line in view)
          const top = R.length > 2 ? R.slice(0, Math.max(3, Math.floor(R.length / 3))).reduce((q, p) => (p.m > q.m ? p : q), R[0]) : null;
          const x0 = top ? top.x : a + (b - a) * 0.1, x1 = x0 + plate.period, px0 = X(x0), px1 = X(x1), yb = 14;
          if (px1 > W2 - 8) return null;
          return (<g data-testid="sway-flow-bracket">
            <path d={`M${px0},${yb + 6} L${px0},${yb} L${px1},${yb} L${px1},${yb + 6}`} fill="none" stroke={OR(0.95)} strokeWidth={1.5} />
            <text x={(px0 + px1) / 2} y={yb - 4} fontSize={11} textAnchor="middle" fill={OR(0.95)} fontWeight={600}>{plate.label}</text>
            {plate.note && <text x={px1 + 8} y={yb + 4} fontSize={10} fill="currentColor" fillOpacity={0.75}>{plate.note}</text>}
          </g>); })()}
      </svg>
    </div>
  );
}

/** 판 2 '움직임 보기 — 자취를 보이게': the representative roll's plate through one period (its own wave · 24 steps) — the place now
 *  solid · the two before faint · the middle's trail (orange dots) · the bar = the CD move now; play / the slider (a light part:
 *  the animation window's drawing is not taken — its scene is the 3D bar). */
function SwayMotion({ med, k, fills, words }: { med: number[]; k: number; fills?: { out: string; left: string }; words: { now: (v: string) => string; zero: string; phase: (p: number) => string; play: string; stop: string } }) {
  const [i, setI] = useState(() => { let m = 0; med.forEach((v, j) => { if (Number.isFinite(v) && v > (med[m] ?? -Infinity)) m = j; }); return m; }), [run, setRun] = useState(false); // (opens at the top — the still picture shows the fill)
  useEffect(() => { if (!run) return; const h = window.setInterval(() => setI((x) => (x + 1) % 24), 220); return () => window.clearInterval(h); }, [run]);
  const v = (j: number) => (Number.isFinite(med[(j + 24) % 24]) ? med[(j + 24) % 24] : 0);
  const B = 120, x0 = 70, y0 = 40, cx = x0 + B / 2, cy = y0 + B / 2, vmax = Math.max(1e-9, ...med.filter(Number.isFinite).map(Math.abs));
  const plate = (j: number, a: number) => <rect key={`p${j}`} x={x0} y={y0 - v(j) * k} width={B} height={B} fill="none" stroke="currentColor" strokeOpacity={a} strokeWidth={a > 0.5 ? 1.6 : 1} strokeDasharray={a > 0.5 ? undefined : '4 3'} />;
  const trail = Array.from({ length: 8 }, (_, q) => i - 7 + q);
  const barY = (u: number) => cy - (u / vmax) * (B / 2);
  return (
    <div data-testid="sway-plate-motion">
      <svg width={360} height={B + 90} role="img" aria-label={words.now(`${v(i) >= 0 ? '+' : ''}${v(i).toFixed(1)}`)}>
        {plate(i - 2, 0.25)}{plate(i - 1, 0.35)}
        <TracePlate x0={x0} y0={y0} B={B} ty={v(i) * k} arrow={false} fills={fills} testid="sway-plate-motion-now" /> {/* (S7-191 ② -3: the film's fill at the playing place) */}
        {trail.map((j, q) => <circle key={`t${q}`} cx={cx} cy={cy - v(j) * k} r={q === 7 ? 3.2 : 1.8} fill={OR(0.4 + q * 0.07)} />)}
        <line x1={x0 + B + 40} x2={x0 + B + 40} y1={y0} y2={y0 + B} stroke="currentColor" strokeOpacity={0.3} strokeWidth={3} />
        <line x1={x0 + B + 40} x2={x0 + B + 40} y1={cy} y2={barY(v(i))} stroke={OR(0.95)} strokeWidth={5} data-testid="sway-plate-motion-bar" />
        <text x={x0 + B + 50} y={barY(v(i)) + 4} fontSize={11} fill={OR(0.95)}>{words.now(`${v(i) >= 0 ? '+' : ''}${v(i).toFixed(1)}`)}</text>
        <text x={x0 + B + 50} y={y0 + B + 4} fontSize={10} fill="currentColor" fillOpacity={0.7}>{words.zero}</text>
        <line x1={x0 + B + 34} x2={x0 + B + 46} y1={cy} y2={cy} stroke="currentColor" strokeOpacity={0.6} />
        <text x={cx} y={y0 + B + 34} fontSize={10} textAnchor="middle" fill="currentColor" fillOpacity={0.75}>{words.phase(Math.round((i / 24) * 100))}</text>
      </svg>
      <div className="row" style={{ gap: 8, alignItems: 'center' }} data-png-skip>
        <button type="button" className="btn sm" data-testid="sway-plate-play" onClick={() => setRun((r) => !r)}>{run ? words.stop : words.play}</button>
        <input type="range" min={0} max={23} value={i} onChange={(e) => { setRun(false); setI(Number(e.target.value)); }} style={{ flex: 1 }} aria-label={words.phase(Math.round((i / 24) * 100))} />
      </div>
    </div>);
}

export function SwayCard({ eq, f, rolls, onRoll, onGroup }: { eq: string; f: CauseFamily; rolls: CauseRoll[]; onRoll?: (roll: string) => void; onGroup?: (eq: string, product: string) => void }) {
  const w = useWinWords();
  const dark = useTheme() === 'dark';
  const g = f as Sway;
  const s = SWAY_CARD.on && g.flow ? swayRolls(g) : null;
  if (!s) return null;
  const isFound = (i: number) => s.found.some((r) => r.i === i);
  const rollName = (i: number) => (rolls[i]?.roll ?? '').split('@')[0];
  const t12 = (g.tests as Record<string, unknown> | undefined)?.T12 as string | undefined;
  const P = g.period_layers ?? s.rep.w.period;
  const head = (
    <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ display: 'inline-flex', width: 24, height: 24, flex: '0 0 24px' }}><GlyphPlain set="ph" k="sway" size={24} /></span>
      <b style={{ fontSize: 15 }} data-testid="sway-card-title">{w('baro.card.sway.title', { eq }, `${eq} · 사행`)}</b>
      <span className="chip warn">{w('baro.card.check', {}, '확인 필요')}</span>
      <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} data-png-skip data-testid="sway-card-png" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=sway-card]'); if (el) void saveCardPng(el, `사행_${eq}`); }}>{w('baro.c.export.img', {}, '그림으로')}</button>
      <button type="button" className="btn sm" data-png-skip data-testid="sway-card-pdf" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=sway-card]'); if (el) void saveCardPdf(el, `사행_${eq}`); }}>{w('baro.card.pdf', {}, 'PDF 로')}</button>
    </div>
  );
  const band = (
    <RollBand cols={rolls.map((r) => ({ key: r.roll, t0: r.t0 ?? null }))} rows={[{ key: 'sway', name: '' }]} testid="sway-card-band" cellTestid="sway-card-band-cell"
      title={w('baro.card.settle.band', { k: s.found.length, n: rolls.length }, `롤 ${s.found.length} / ${rolls.length}`)} aria={w('baro.card.sway.bandAria', {}, '롤마다 사행 — 주황 찾음 · 잿빛 안 나옴 · 빗금 볼 수 없음')}
      cell={(_r, c, i) => (!(g.flow?.[i]?.length) ? { state: 'cannot', fill: BAND_HATCH, tip: `${c.key}` } : isFound(i) ? { state: 'found', fill: OR(0.75), tip: `${c.key} · ±${(num(g.pp?.[i]) / 2).toFixed(1)} µm · ${g.wave?.[i]?.period ?? '–'}` } : { state: 'none', fill: 'rgba(154,160,166,0.35)', tip: `${c.key}` })}
      onCell={onRoll ? (_r, c) => onRoll(c.key) : undefined} />
  );
  const nums = (
    <div className="row" style={{ gap: 18, margin: '6px 0', flexWrap: 'wrap' }} data-testid="sway-card-nums">
      <div><div className="small muted">{w('baro.card.sway.amp', {}, '물결')}</div><b data-testid="sway-card-amp" style={{ fontSize: 18 }}>±{s.amp.toFixed(1)} µm</b></div>
      <div><div className="small muted">{w('baro.card.sway.period', {}, '주기')}</div><b data-testid="sway-card-period" style={{ fontSize: 18 }}>{w('baro.card.sway.periodN', { n: P }, `약 ${P} 층`)}</b>
        <div className="small muted" data-testid="sway-card-t12">{t12 === 'fixed' ? w('baro.card.sway.fixed', {}, '늘 같음') : t12 === 'unwind' ? w('baro.card.sway.unwind', { r: (s.ratio ?? 0).toFixed(2) }, `풀릴수록 짧아짐 — 끝 ÷ 처음 ${(s.ratio ?? 0).toFixed(2)}`) : ''}</div></div>
      <div><div className="small muted">{w('baro.card.sway.found', {}, '찾은 롤')}</div><b data-testid="sway-card-n" style={{ fontSize: 18 }}>{s.found.length} / {rolls.length}</b></div>
    </div>
  );
  // ── ① one period of the representative roll in six scenes (its own wave): the plate moved across ──
  const R = s.rep, med = R.w.med.map(num);
  const scenes = [0, 60, 120, 180, 240, 300].map((deg) => ({ deg, v: med[Math.round(deg / 15) % 24] }));
  const big = Math.max(1e-9, R.pp), B = 56, gap = 40, k = (B / 4) / big; // (pp = ¼ of the plate — the plate's own size in µm is not known: no '× n')
  const plate = (q: { deg: number; v: number }, j: number) => { // (§C: the one plate moved across — out orange · left blue · the arrow; up = + CD)
    const x0 = 22 + j * (B + gap), y0 = 10 + B / 4;
    return (<g key={j}><TracePlate x0={x0} y0={y0} B={B} ty={(Number.isFinite(q.v) ? q.v : 0) * k} label={`${q.deg}°`} sub={Number.isFinite(q.v) ? `${sgn(q.v)} µm` : '–'} testid="sway-film-plate" />
      {j < 5 && <text x={x0 + B + gap / 2} y={y0 + B / 2 + 4} fontSize={11} textAnchor="middle" fill="currentColor" fillOpacity={0.6}>→</text>}</g>);
  };
  const film = (
    <div data-testid="sway-film"><div className="small" style={{ fontWeight: 600 }}>{w('baro.card.sway.film', { roll: rollName(R.i) }, `① 한 주기 여섯 장면 — 위에서 봄 (${rollName(R.i)} · 점선 = 제자리 · 주황 나간 몫 · 파랑 비운 몫)`)}</div>
      <div className="small muted">{w('baro.card.sway.filmScale', { pp: R.pp.toFixed(1) }, `물결 높이 ${R.pp.toFixed(1)} µm = 변의 ¼ · 아래 수 = 그 위상의 CD µm`)}</div>
      <svg width={28 + 6 * (B + gap)} height={B * 1.5 + 44} role="img" aria-label={w('baro.card.sway.filmAria', {}, '한 주기 여섯 위상의 판')}>{scenes.map(plate)}</svg></div>
  );
  // ── ② from above: the flow (each from its first place) · the band · the period's dots ──
  const cum = g.x_kind === 'cum';
  const shownRolls = (g.flow ?? []).map((pts, i) => ({ i, pts })).filter((r) => r.pts.length && (isFound(r.i) || r.i === R.i));
  const lines = shownRolls.map((r) => { const x0 = r.pts[0].x, y0 = median(r.pts.slice(0, 20).map((p) => p.y)); return { roll: rolls[r.i]?.roll ?? '', pts: r.pts.map((p) => ({ x: p.x - x0, y: p.y - (Number.isFinite(y0) ? y0 : 0) })) }; });
  const repAt = Math.max(0, shownRolls.findIndex((r) => r.i === R.i));
  const dots = shownRolls.flatMap((r) => { const x0 = r.pts[0].x; return (g.ridge_x?.[r.i] ?? []).map((x, j) => ({ x: x - x0, p: num(g.ridges?.[r.i]?.[j]), rep: r.i === R.i })).filter((d) => Number.isFinite(d.p)); });
  const flow = (
    <div data-testid="sway-flowcard"><div className="small" style={{ fontWeight: 600 }}>{cum ? w('baro.card.sway.flow', {}, '② 위에서 본 길 — 가로 누적 적층수 · 세로 CD µm(처음 맞춤)') : w('baro.card.sway.flowPlace', {}, '② 위에서 본 길 — 가로 롤 안 층 · 세로 CD µm(처음 맞춤)')}</div>
      <Flow lines={lines} rep={repAt} dots={dots} onRoll={onRoll}
        words={{ aria: w('baro.card.sway.flowAria', {}, '롤을 따라 CD 로 오가는 길'), axis: w('baro.card.radius.layers', {}, '층 · 심 →'), dots: w('baro.card.sway.dots', {}, '주기(층) — 수평 = 늘 같음 · 내려감 = 풀릴수록 짧아짐') }} /></div>
  );
  // ── ③ folded on the period: each roll's wave light · the middle line · the 25 ~ 75 % band ──
  const S3 = 200, H3 = 150, L3 = 34, T3 = 8;
  const bins = Array.from({ length: 24 }, (_, b) => b), mid3 = bins.map((b) => median(s.found.map((r) => num(r.w.med[b])))), lo3 = bins.map((b) => median(s.found.map((r) => num(r.w.q25[b])))), hi3 = bins.map((b) => median(s.found.map((r) => num(r.w.q75[b]))));
  const lim3 = Math.max(1e-9, quant(s.found.flatMap((r) => r.w.med.map(num)).map(Math.abs), 0.95), quant(hi3.map(Math.abs), 0.95), quant(lo3.map(Math.abs), 0.95));
  const X3 = (b: number) => L3 + ((b + 0.5) / 24) * (S3 - L3 - 6), Y3 = (v: number) => T3 + (1 - (Math.max(-lim3, Math.min(lim3, v)) + lim3) / (2 * lim3)) * (H3 - T3 - 30);
  const line3 = (ys: number[]) => ys.map((v, b) => (Number.isFinite(v) ? `${b && Number.isFinite(ys[b - 1]) ? 'L' : 'M'}${X3(b).toFixed(1)},${Y3(v).toFixed(1)}` : '')).join('');
  const band3 = lo3.every(Number.isFinite) && hi3.every(Number.isFinite) ? `${line3(hi3)}${[...lo3].reverse().map((v, k2) => `L${X3(23 - k2).toFixed(1)},${Y3(v).toFixed(1)}`).join('')}Z` : '';
  const foldSvg = (
      <svg width={S3} height={H3} role="img" aria-label={w('baro.card.sway.foldAria', {}, '롤마다 한 주기로 접은 물결')}>
        <line x1={L3} x2={S3 - 6} y1={Y3(0)} y2={Y3(0)} stroke="currentColor" strokeOpacity={0.4} />
        {band3 && <path d={band3} fill={OR(0.15)} data-testid="sway-fold-band" />}
        {s.found.map((r) => <path key={r.i} d={line3(r.w.med.map(num))} fill="none" stroke="rgba(154,160,166,0.6)" strokeWidth={1} data-testid="sway-fold-roll" data-roll={rolls[r.i]?.roll} style={{ cursor: onRoll ? 'pointer' : undefined }} onClick={onRoll ? () => onRoll(rolls[r.i]?.roll ?? '') : undefined} />)}
        <path d={line3(mid3)} fill="none" stroke={OR(0.95)} strokeWidth={2.2} />
        {ticksOf(-lim3, lim3).map((v) => <text key={`y${v}`} x={L3 - 4} y={Y3(v) + 4} fontSize={10} textAnchor="end" fill="currentColor">{v}</text>)}
        {[0, 0.5, 1].map((v) => <text key={`x${v}`} x={L3 + v * (S3 - L3 - 6)} y={H3 - 16} fontSize={10} textAnchor="middle" fill="currentColor">{v}</text>)}
        <text x={(S3 + L3) / 2} y={H3 - 3} fontSize={10} textAnchor="middle" fill="currentColor" fillOpacity={0.75}>{w('baro.card.sway.periodN', { n: P }, `약 ${P} 층`)}</text>
      </svg>);
  const fold = (
    <div data-testid="sway-fold"><div className="small" style={{ fontWeight: 600 }}>{w('baro.card.sway.fold', {}, '③ 주기로 접어 겹침 — 가로 한 주기 안 · 세로 µm')}</div>{foldSvg}</div>
  );
  // ── the value rows: roll · wave ± · NG k / n ──
  const ppMax = Math.max(1e-9, ...s.found.map((r) => r.pp)), ng = g.ng_roll;
  const rows = s.found.slice().sort((a, b) => b.pp - a.pp);
  const value = (
    <div data-testid="sway-value" style={{ marginTop: 6 }}>
      {rows.map((r) => { const q = ng?.[r.i]; return (
        <div key={r.i} className="row" data-testid="sway-value-row" data-roll={rolls[r.i]?.roll} style={{ gap: 8, alignItems: 'center', cursor: onRoll ? 'pointer' : undefined }} onClick={onRoll ? () => onRoll(rolls[r.i]?.roll ?? '') : undefined}>
          <span className="small" style={{ width: 110 }}>{rollName(r.i)}</span>
          <span style={{ display: 'inline-block', height: 10, width: Math.round(120 * (r.pp / ppMax)) + 1, background: OR(0.75) }} />
          <span className="small" style={{ width: 70 }}>±{(r.pp / 2).toFixed(1)} µm</span>
          <span className="small">{q ? `NG ${q.ng} / ${q.bars}` : w('baro.card.sway.noGrade', {}, 'NG — 등급 자료 없음')}</span></div>); })}
      <div className="small muted">{w('baro.card.sway.note', {}, '물결이 있어도 NG 가 늘지 않으면 문제가 아닐 수 있음 — 같은 롤 안 견줌은 영향 보기(rc6)')}</div>
    </div>
  );
  if (plateOn('sway')) { // (S7-190b ② · 판 2: the same numbers laid out as the plate — the panels fill the card's width)
    const amp = Math.max(1e-9, ...med.filter(Number.isFinite).map(Math.abs));
    // (S7-192 §3 a: only the scene furthest up / down says '가장 위 / 가장 아래' — the others '위로 / 아래로' · near 0 '제자리')
    const sv = [0, 60, 120, 180, 240, 300].map((deg) => med[Math.round(deg / 15) % 24]), iTop = sv.reduce((m, v, j) => (Number.isFinite(v) && v > (sv[m] ?? -Infinity) ? j : m), 0), iBot = sv.reduce((m, v, j) => (Number.isFinite(v) && v < (sv[m] ?? Infinity) ? j : m), 0);
    const word = (v: number, j: number) => (!Number.isFinite(v) || Math.abs(v) < amp * 0.25 ? w('baro.card.sway.p.still', {}, '제자리') : j === iTop && v > 0 ? w('baro.card.sway.p.top', {}, '가장 위') : j === iBot && v < 0 ? w('baro.card.sway.p.bottom', {}, '가장 아래') : v > 0 ? w('baro.card.sway.p.up', {}, '위로') : w('baro.card.sway.p.down', {}, '아래로'));
    const BP = 120, kP = (BP / 4) / big;
    const fillsP = dark ? { out: 'rgba(251,146,60,0.85)', left: 'rgba(96,165,250,0.75)' } : undefined; // (S7-191 ② -1: the tokens #fb923c · #60a5fa in dark — light keeps its pale ones)
    const scenesP = [0, 60, 120, 180, 240, 300].map((deg, j) => ({ deg, v: med[Math.round(deg / 15) % 24], layer: Math.round((deg / 360) * (P || 0)), last: j === 5 }));
    const panel = (title: string, body: ReactNodeT, testid: string, foot?: string) => <PlatePanel title={title} foot={foot} testid={testid}>{body}</PlatePanel>;
    const filmP = panel(w('baro.card.sway.p.film', { n: P }, `필름 띠 — 한 주기(${P} 층)의 장면 여섯 · 위에서 본 판 · 점선 = 설계 자리 · 주황 = 밖으로 나간 몫 · 파랑 = 비운 몫 (과장)`),
      <svg viewBox={`0 0 ${6 * 200} ${BP + 130}`} width="100%" height={BP + 130} role="img" aria-label={w('baro.card.sway.filmAria', {}, '한 주기 여섯 위상의 판')} data-testid="sway-plate-film-svg">
        {scenesP.map((q, j) => <TracePlate key={j} x0={40 + j * 200} y0={18 + BP / 4} B={BP} ty={(Number.isFinite(q.v) ? q.v : 0) * kP} arrow={false} under={BP / 4 + 22} fills={fillsP}
          label={q.last ? w('baro.card.sway.p.back', { a: q.layer, n: P }, `${q.layer} 층 → ${P} 층에 처음으로`) : `${w('baro.card.sway.p.layer', { n: q.layer }, `${q.layer} 층`)} · ${word(q.v, j)}`} sub={Number.isFinite(q.v) ? `${sgn(q.v)} µm` : '–'} testid="sway-film-plate" />)}
      </svg>, 'sway-plate-film');
    const headP = (
      <div className="row" style={{ gap: 18, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }} data-testid="sway-plate-head">
        <span style={{ display: 'inline-flex', width: 40, height: 40, flex: '0 0 40px' }}><GlyphPlain set="ph" k="sway" size={40} /></span>
        <b style={{ fontSize: 24 }} data-testid="sway-card-title">{w('baro.card.sway.title', { eq }, `${eq} · 사행`)}</b>
        <span className="chip warn" data-testid="sway-plate-found">{w('baro.card.sway.p.found', { k: s.found.length, n: rolls.length }, `롤 ${s.found.length} / ${rolls.length} 에서 나옴`)}</span>
        <div><b style={{ fontSize: 24 }} data-testid="sway-card-period">{w('baro.card.sway.p.every', { n: P }, `${P} 층마다`)}</b>
          <div className="small muted" data-testid="sway-card-t12">{t12 === 'unwind' ? w('baro.card.sway.unwind', { r: (s.ratio ?? 0).toFixed(2) }, `풀릴수록 짧아짐 — 끝 ÷ 처음 ${(s.ratio ?? 0).toFixed(2)}`) : w('baro.card.sway.p.repeat', {}, '같은 흔들림이 되풀이됨')}</div></div>
        <div><b style={{ fontSize: 24 }} data-testid="sway-card-amp">± {s.amp.toFixed(1)} µm</b><div className="small muted">{w('baro.card.sway.p.width', {}, '세로(CD)로 오가는 폭')}</div></div>
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8 }} data-png-skip>
          <button type="button" className="btn sm" data-testid="sway-card-png" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=sway-card]'); if (el) void saveCardPng(el, `사행_${eq}`, 1.5); }}>{w('baro.c.export.img', {}, '그림으로')}</button>
          <button type="button" className="btn sm" data-testid="sway-card-pdf" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=sway-card]'); if (el) void saveCardPdf(el, `사행_${eq}`, 1.5); }}>{w('baro.card.pdf', {}, 'PDF 로')}</button>
        </span>
      </div>);
    const motionP = panel(w('baro.card.sway.p.motion', {}, '움직임 보기 — 자취를 보이게'),
      <SwayMotion med={med} k={kP} fills={fillsP} words={{ now: (v) => w('baro.card.sway.p.now', { v }, `세로 ${v} µm`), zero: w('baro.card.sway.p.zero', {}, '0 = 설계'), phase: (p) => w('baro.card.sway.p.phase', { p }, `한 주기의 ${p} %`), play: w('baro.card.sway.p.play', {}, '▶ 재생'), stop: w('baro.card.sway.p.stop', {}, '■ 멈춤') }} />,
      'sway-plate-motion-panel', w('baro.card.sway.p.motionFoot', {}, '옅은 테 = 앞의 자리(두세 장만) · 주황 점 = 가운데가 지나온 길 · 막대 = 지금의 세로 이동'));
    return (
      <div className="panel" data-testid="sway-card" data-plate="1" style={{ marginBottom: 10, padding: 16 }}>
        {headP}{filmP}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1.2fr)', gap: 12, marginTop: 12 }}>
          {panel(w('baro.card.sway.p.path', {}, '위에서 본 길 — 누적 적층수를 따라'), <Flow lines={lines} rep={repAt} dots={dots} onRoll={onRoll}
            plate={{ period: P, label: w('baro.card.sway.periodN', { n: P }, `약 ${P} 층`), note: t12 === 'unwind' ? w('baro.card.sway.p.unwind', {}, '풀릴수록 짧아짐') : undefined }}
            words={{ aria: w('baro.card.sway.flowAria', {}, '롤을 따라 CD 로 오가는 길'), axis: w('baro.card.radius.layers', {}, '층 · 심 →'), dots: w('baro.card.sway.dots', {}, '주기(층) — 수평 = 늘 같음 · 내려감 = 풀릴수록 짧아짐') }} />,
            'sway-plate-path', w('baro.card.sway.p.pathFoot', {}, '굵은 선 = 대표 롤 · 띠 = 흔들리는 폭 · 처음 열 주기를 보임 · Home = 전체'))}
          {panel(w('baro.card.sway.p.fold', {}, '주기로 접어 겹침'), <div data-testid="sway-fold">{foldSvg}</div>, 'sway-plate-fold', w('baro.card.sway.p.foldFoot', {}, '굵은 선 = 가운데 · 겹칠수록 진짜 되풀이'))}
          {motionP}
        </div>
        <div style={{ marginTop: 12 }}>{panel(w('baro.card.sway.p.cmp', {}, '설비 · 모델끼리 견줌 — 물결의 길이 = 주기 · 높이 = 폭 (같은 눈금)'),
          plateOn('cardcmp') ? <CmpRow ph="sway" eq={eq} product={modelOf(rolls)} bare onPick={onGroup} /> // (걸음 0 견줌줄 §1 · rc9 걸음 2)
            : <div className="small muted" data-testid="sway-plate-cmp-none">{w('baro.card.sway.p.cmpNone', {}, '없음 — 설비 · 모델 사이의 견줌은 다음 판에서')}</div>, 'sway-plate-cmp')}</div>
        <div className="small muted" style={{ marginTop: 10 }}>{w('baro.card.sway.p.foot', {}, '주기가 늘 같음 = 가이드 · 롤러 쪽 / 풀릴수록 짧아짐 = 감김 쪽 · 재료: 이미 셈하는 이동 CD 와 구간마다의 주기 — 새 셈 없음')}</div>
      </div>);
  }
  return (
    <div className="panel" data-testid="sway-card" style={{ marginBottom: 10, padding: 10 }}>
      {head}{band}{nums}{film}<div className="row" style={{ gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>{flow}{fold}</div>{value}
    </div>
  );
}
type ReactNodeT = import('react').ReactNode;
