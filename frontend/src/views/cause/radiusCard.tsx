// 걸음 0 S7 사행 · 변하는 모양 §A-2 (switch radiusCard): '롤이 풀리며 변하는 모양' — 원인 분석 › '롤 위치' at the top (with the settling
// card: the larger one above). Head: the picture letter · '{EQ} · 롤이 풀리며 변하는 모양' · '확인 필요' · the rolls' band (found = orange).
// Three numbers: X outside → core µm · Y µm · the way (usual: X down · Y up as it unwinds) k / n rolls. ① six scenes along the roll (0 · 20
// · … · 100 % of the stacked layers): the plate there against the core's (dotted) — grown orange · shrunk blue · ② the scissors: Sx · Sy
// against the core (µm · one axis) over the stacked layers · ③ the shape's path (Sx · Sy, square) from the outside (○) to the core (▶) ·
// the value bars (outside · middle · core third NG). Vertical 0 = the core (검토 S7-108 · D's 0 is the cameras' centres). Numbers =
// the answer's (sx · sy · dxy · k · way · cum · ng_third). Old-frame file: words by useWinWords.
import { useRef, useState } from 'react';
import { useWinWords } from '../../lib/winStore';
import { useChartNav } from '../../lib/useChartNav';
import type { Tool } from '../../lib/interaction';
import { GlyphPlain } from '../../components/GlyphPlain';
import { saveCardPng } from '../../lib/cardPng';
import { saveCardPdf } from '../../lib/cardPdf';
import { TracePlate } from '../../lib/trace';
import type { CauseFamily, CauseRoll } from '../../api';
import { BAND_HATCH, RollBand } from './rollBand';

export const RADIUS_CARD = { on: true };

type Third = { ng: number; bars: number; rate: number | null };
export type Radius = CauseFamily & { sx?: number[][]; sy?: number[][]; dxy?: ({ dx: number; dy: number } | null)[]; k?: (number | null)[];
  way?: (string | null)[]; way_all?: { way: string | null; n: number; of: number }; cum?: number[][]; ng_third?: { outside: Third; middle: Third; core: Third } | null };

const OR = (a: number) => `rgba(234,88,12,${a})`, BL = (a: number) => `rgba(59,130,246,${a})`;
const median = (xs: number[]) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return NaN; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const quant = (xs: number[], q: number) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return NaN; const i = (s.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
const pct = (r: number | null | undefined) => (r == null ? '–' : `${Math.round(r * 1000) / 10}`);
const ticksOf = (lo: number, hi: number, n = 4) => { const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(Math.max(1e-9, raw))), st = [1, 2, 5, 10].map((m) => m * p).find((x) => x >= raw) ?? 10 * p; const out = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) out.push(+v.toFixed(6)); return out; }; // (검토 S7-116 §2-3: 1 · 2 · 5 × 10ⁿ)
const sgn = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;

/** The card's rolls: found (a way other than none) · core-relative series · the representative (the middle |dx| + |dy|). */
export function radiusRolls(f: Radius) {
  const n = f.sx?.length ?? 0, found: { i: number; x: number[]; y: number[]; at: number[]; d: { dx: number; dy: number } }[] = [];
  for (let i = 0; i < n; i++) {
    const w = f.way?.[i], d = f.dxy?.[i], X = f.sx?.[i] ?? [], Y = f.sy?.[i] ?? [];
    if (!w || w === 'none' || !d || X.length < 8) continue;
    const cx = median(X.slice(-3)), cy = median(Y.slice(-3)), cum = f.cum?.[i];
    const at = cum && cum.length === X.length + 1 ? cum.slice(0, -1) : X.map((_, j) => j); // (no cum: the bar order)
    found.push({ i, x: X.map((v) => v - cx), y: Y.map((v) => v - cy), at, d });
  }
  if (!found.length) return null;
  const mid = median(found.map((r) => Math.abs(r.d.dx) + Math.abs(r.d.dy)));
  const rep = found.reduce((b, r) => (Math.abs(Math.abs(r.d.dx) + Math.abs(r.d.dy) - mid) < Math.abs(Math.abs(b.d.dx) + Math.abs(b.d.dy) - mid) ? r : b), found[0]);
  return { found, rep, dx: median(found.map((r) => r.d.dx)), dy: median(found.map((r) => r.d.dy)), byCum: !!f.cum?.[found[0].i] && f.cum[found[0].i].length === f.sx![found[0].i].length + 1 };
}

/** ② with the charts' one set of controls (U-185): the stacked layers across (zoom · pan · Home) · the values zoom (Shift + wheel over
 *  the value axis). A roll's pair pressed → that roll (동기화 나). */
function Scissors({ found, rolls, onRoll, aria, axis }: { found: NonNullable<ReturnType<typeof radiusRolls>>['found']; rolls: CauseRoll[]; onRoll?: (roll: string) => void; aria: string; axis: string }) {
  const W2 = 440, H2 = 160, L2 = 40, T2 = 8, xMax = Math.max(1, ...found.map((r) => r.at[r.at.length - 1] ?? 1));
  const [range, setRange] = useState<[number, number] | null>(null), [vz, setVz] = useState(1), [tool, setTool] = useState<Tool>('select');
  const box = useRef<HTMLDivElement | null>(null);
  const [a, b] = range ?? [0, xMax];
  const unitAt = (cx: number) => { const r = box.current?.getBoundingClientRect(); return r ? a + ((cx - r.left - L2) / (W2 - L2 - 8)) * (b - a) : a; };
  const { ref } = useChartNav({ axis: 'x', full: [0, xMax], range: [a, b], minSpan: Math.max(2, xMax / 50), name: 'radius', tool, setTool, unitAt: (cx) => unitAt(cx),
    setRange: (r) => setRange(r ? [Math.max(0, r[0]), Math.min(xMax, r[1])] : null), onHomeAll: () => { setRange(null); setVz(1); },
    valueZone: (_t, cx) => { const r = box.current?.getBoundingClientRect(); return !!r && cx - r.left < L2; }, onValueZoom: (f) => setVz((v) => Math.max(0.05, Math.min(20, v * f))) });
  const vis = found.flatMap((r) => r.at.flatMap((x, j) => (x >= a && x <= b ? [Math.abs(r.x[j]), Math.abs(r.y[j])] : []))).filter(Number.isFinite);
  const lim = Math.max(1e-9, vis.length ? quant(vis, 0.95) : 1) * vz; // (the 95 % of the shown values)
  const X2 = (x: number) => L2 + ((x - a) / Math.max(1e-9, b - a)) * (W2 - L2 - 8), Y2 = (v: number) => T2 + (1 - (Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim)) * (H2 - T2 - 18);
  const path = (at: number[], v: number[]) => v.map((y, j) => (Number.isFinite(y) ? `${j ? 'L' : 'M'}${X2(at[j]).toFixed(1)},${Y2(y).toFixed(1)}` : '')).join('');
  const BINS = 50, midOf = (key: 'x' | 'y') => Array.from({ length: BINS }, (_, k) => { const a0 = (k / BINS) * xMax, a1 = ((k + 1) / BINS) * xMax; const v = found.flatMap((r) => r.at.map((x, j) => (x >= a0 && x < a1 ? r[key][j] : NaN))); return { a: (a0 + a1) / 2, v: median(v) }; }).filter((q) => Number.isFinite(q.v));
  const mline = (m: { a: number; v: number }[]) => m.map((q, j) => `${j ? 'L' : 'M'}${X2(q.a).toFixed(1)},${Y2(q.v).toFixed(1)}`).join('');
  return (
    <div ref={(el) => { box.current = el; ref(el); }} data-testid="radius-sc-box" data-range={`${Math.round(a)}-${Math.round(b)}`} style={{ width: W2 }}>
      <svg width={W2} height={H2} role="img" aria-label={aria}>
        <defs><clipPath id="radius-sc-clip"><rect x={L2} y={0} width={W2 - L2 - 8} height={H2} /></clipPath></defs>
        <line x1={L2} x2={W2 - 8} y1={Y2(0)} y2={Y2(0)} stroke="currentColor" strokeOpacity={0.4} />
        <g clipPath="url(#radius-sc-clip)">
          {found.map((r) => <g key={r.i} data-testid="radius-sc-roll" data-nav-skip data-roll={rolls[r.i]?.roll} style={{ cursor: onRoll ? 'pointer' : undefined }} onClick={onRoll ? () => onRoll(rolls[r.i]?.roll ?? '') : undefined}>
            <path d={path(r.at, r.x)} fill="none" stroke={OR(0.3)} /><path d={path(r.at, r.y)} fill="none" stroke={BL(0.3)} /></g>)}
          <path d={mline(midOf('x'))} fill="none" stroke={OR(0.95)} strokeWidth={2.2} /><path d={mline(midOf('y'))} fill="none" stroke={BL(0.95)} strokeWidth={2.2} />
        </g>
        {ticksOf(-lim, lim).map((v) => <text key={`y${v}`} x={L2 - 4} y={Y2(v) + 4} fontSize={10} textAnchor="end" fill="currentColor">{v}</text>)}
        {ticksOf(a, b, 5).map((v) => <text key={`x${v}`} x={X2(v)} y={H2 - 4} fontSize={10} textAnchor="middle" fill="currentColor">{v}</text>)}
        <text x={W2 - 8} y={H2 - 16} fontSize={10} textAnchor="end" fill="currentColor" fillOpacity={0.75}>{axis}</text>
      </svg>
    </div>
  );
}

export function RadiusCard({ eq, f, rolls, onRoll }: { eq: string; f: CauseFamily; rolls: CauseRoll[]; onRoll?: (roll: string) => void }) {
  const w = useWinWords();
  const g = f as Radius;
  const s = RADIUS_CARD.on && g.sx ? radiusRolls(g) : null;
  if (!s) return null;
  const wa = g.way_all, usual = wa?.way === 'usual', rev = wa?.way === 'reverse';
  const isFound = (i: number) => s.found.some((r) => r.i === i);
  const head = (
    <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ display: 'inline-flex', width: 24, height: 24, flex: '0 0 24px' }}><GlyphPlain set="ph" k="radius" size={24} /></span>
      <b style={{ fontSize: 15 }} data-testid="radius-card-title">{w('baro.card.radius.title', { eq }, `${eq} · 롤이 풀리며 변하는 모양`)}</b>
      <span className="chip warn">{w('baro.card.check', {}, '확인 필요')}</span>
      <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} data-png-skip data-testid="radius-card-png" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=radius-card]'); if (el) void saveCardPng(el, `변하는모양_${eq}`); }}>{w('baro.c.export.img', {}, '그림으로')}</button>
      <button type="button" className="btn sm" data-png-skip data-testid="radius-card-pdf" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=radius-card]'); if (el) void saveCardPdf(el, `변하는모양_${eq}`); }}>{w('baro.card.pdf', {}, 'PDF 로')}</button>
    </div>
  );
  const band = (
    <RollBand cols={rolls.map((r) => ({ key: r.roll, t0: r.t0 ?? null }))} rows={[{ key: 'radius', name: '' }]} testid="radius-card-band" cellTestid="radius-card-band-cell"
      title={w('baro.card.settle.band', { k: s.found.length, n: rolls.length }, `롤 ${s.found.length} / ${rolls.length}`)} aria={w('baro.card.radius.bandAria', {}, '롤마다 변하는 모양 — 주황 찾음 · 잿빛 안 나옴 · 빗금 볼 수 없음')}
      cell={(_r, c, i) => ((g.sx?.[i]?.length ?? 0) < 8 ? { state: 'cannot', fill: BAND_HATCH, tip: `${c.key}` } : isFound(i) ? { state: 'found', fill: OR(0.75), tip: `${c.key} · X ${sgn(g.dxy?.[i]?.dx ?? 0)} · Y ${sgn(g.dxy?.[i]?.dy ?? 0)} µm` } : { state: 'none', fill: 'rgba(154,160,166,0.35)', tip: `${c.key}` })}
      onCell={onRoll ? (_r, c) => onRoll(c.key) : undefined} />
  );
  const nums = (
    <div className="row" style={{ gap: 18, margin: '6px 0', flexWrap: 'wrap' }} data-testid="radius-card-nums">
      <div><div className="small muted">{w('baro.card.radius.x', {}, 'X 바깥 → 심')}</div><b data-testid="radius-card-dx" style={{ fontSize: 18 }}>{sgn(s.dx)} µm</b></div>
      <div><div className="small muted">{w('baro.card.radius.y', {}, 'Y 바깥 → 심')}</div><b data-testid="radius-card-dy" style={{ fontSize: 18 }}>{sgn(s.dy)} µm</b></div>
      <div><div className="small muted">{w('baro.card.radius.way', {}, '방향')}</div><b data-testid="radius-card-way" style={{ fontSize: 18 }}>{usual ? '↖ ' : rev ? '↘ ' : ''}{usual ? w('baro.card.radius.usual', {}, '보통') : rev ? w('baro.card.radius.reverse', {}, '반대') : w('baro.card.radius.mixed', {}, '섞임')} {wa?.n ?? 0} / {wa?.of ?? 0}</b>
        <div className="small muted">{usual ? w('baro.card.radius.usualTip', {}, '풀릴수록 X 줄고 Y 늚') : rev ? w('baro.card.radius.reverseTip', {}, '풀릴수록 X 늘고 Y 줆') : ''}</div></div>
    </div>
  );
  // ── ① six scenes along the representative roll (0 · 20 · … · 100 % of its stacked layers): the plate there against the core ──
  const R = s.rep, tot = R.at.length ? R.at[R.at.length - 1] + 1 : 1;
  const sceneAt = (p: number) => { const tgt = (p / 100) * tot; let j = R.at.findIndex((a) => a >= tgt); if (j < 0) j = R.at.length - 1; const lo = Math.max(0, j - 1), hi = Math.min(R.at.length, j + 2); return { x: median(R.x.slice(lo, hi)), y: median(R.y.slice(lo, hi)) }; };
  const scenes = [0, 20, 40, 60, 80, 100].map((p) => ({ p, ...(p === 100 ? { x: 0, y: 0 } : sceneAt(p)) })); // (검토 S7-116 §2-2: 100 % = the core's own three bars → 0 · 0)
  const big = Math.max(1e-9, ...scenes.flatMap((q) => [Math.abs(q.x), Math.abs(q.y)]).filter(Number.isFinite)), B = 56, gap = 40, k = (B / 4) / big; // (the gap fits the µm line under each plate)
  const plate = (q: { p: number; x: number; y: number }, j: number) => // (§C: the one plate — grown orange · shrunk blue)
    <TracePlate key={j} x0={22 + j * (B + gap)} y0={10 + B / 4} B={B} gw={(Number.isFinite(q.x) ? q.x : 0) * k} gh={(Number.isFinite(q.y) ? q.y : 0) * k} arrow={false}
      label={`${q.p} %`} sub={`X ${sgn(q.x)} · Y ${sgn(q.y)}`} testid="radius-film-plate" />;
  const film = (
    <div data-testid="radius-film"><div className="small" style={{ fontWeight: 600 }}>{w('baro.card.radius.film', { roll: (rolls[R.i]?.roll ?? '').split('@')[0] }, `① 롤을 따라 여섯 자리 — 위에서 봄 (${(rolls[R.i]?.roll ?? '').split('@')[0]} · 점선 = 심의 모양 · 주황 늘어남 · 파랑 줄어듦)`)}</div>
      <div className="small muted">{w('baro.card.settle.filmScale', { big: big.toFixed(1) }, `가장 큰 어긋남 ${big.toFixed(1)} µm = 변의 ¼ · 아래 수 = bar 마다 µm`)}</div>
      <svg width={28 + 6 * (B + gap)} height={B * 1.5 + 44} role="img" aria-label={w('baro.card.radius.filmAria', {}, '롤을 따라 여섯 자리의 판')}>{scenes.map(plate)}</svg></div>
  );
  // ── ② the scissors: Sx · Sy against the core over the stacked layers (one axis) · U-185 (Scissors) ──
  const scissors = (
    <div data-testid="radius-scissors"><div className="small" style={{ fontWeight: 600 }}>{s.byCum ? w('baro.card.radius.sc', {}, '② 가로 누적 적층수 · 세로 심에 대한 µm — X 주황 ● · Y 파랑 ■') : w('baro.card.radius.scBar', {}, '② 가로 bar 차례 · 세로 심에 대한 µm — X 주황 ● · Y 파랑 ■')}</div>
      <Scissors found={s.found} rolls={rolls} onRoll={onRoll} aria={w('baro.card.radius.scAria', {}, 'X · Y 가 롤을 따라 심으로 모임')} axis={s.byCum ? w('baro.card.radius.layers', {}, '층 · 심 →') : w('baro.card.radius.bars', {}, 'bar · 심 →')} /></div>
  );
  const H2 = 160; // (③ is as tall as ②)
  // ── ③ the shape's path: Sx · Sy against the core (square) — ○ outside → ▶ core · reversed rolls bold orange ──
  const S3 = H2, M3 = 16, lim3 = Math.max(1e-9, quant(s.found.flatMap((r) => [...r.x, ...r.y]).map(Math.abs).filter(Number.isFinite), 0.95));
  const P3 = (x: number, y: number) => [M3 + ((Math.max(-lim3, Math.min(lim3, x)) + lim3) / (2 * lim3)) * (S3 - 2 * M3), M3 + (1 - (Math.max(-lim3, Math.min(lim3, y)) + lim3) / (2 * lim3)) * (S3 - 2 * M3)];
  const down = (v: number[]) => Array.from({ length: Math.ceil(v.length / 5) }, (_, b) => median(v.slice(b * 5, b * 5 + 5)));
  const pathway = (
    <div data-testid="radius-path"><div className="small" style={{ fontWeight: 600 }}>{w('baro.card.radius.path', {}, '③ 모양의 길 — 가로 X · 세로 Y(심에 대한 µm) · ○ 바깥 → ▶ 심')}</div>
      <svg width={S3} height={S3} role="img" aria-label={w('baro.card.radius.pathAria', {}, '롤마다 모양이 심으로 가는 길')}>
        <line x1={M3} x2={S3 - M3} y1={P3(0, 0)[1]} y2={P3(0, 0)[1]} stroke="currentColor" strokeOpacity={0.3} /><line x1={P3(0, 0)[0]} x2={P3(0, 0)[0]} y1={M3} y2={S3 - M3} stroke="currentColor" strokeOpacity={0.3} />
        {s.found.map((r) => { const xs = down(r.x), ys = down(r.y), pts = xs.map((x, j) => P3(x, ys[j])), bad = g.way?.[r.i] === 'reverse'; // (검토 S7-116 §2-1: reverse = bold orange · usual grey — whatever the most)
          const d = pts.map(([a, b], j) => `${j ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join(''), [a0, b0] = pts[0] ?? [0, 0], [a1, b1] = pts[pts.length - 1] ?? [0, 0];
          return <g key={r.i} data-testid="radius-path-roll"><path d={d} fill="none" stroke={bad ? OR(0.95) : 'rgba(154,160,166,0.7)'} strokeWidth={bad ? 2 : 1.2} /><circle cx={a0} cy={b0} r={3} fill="none" stroke="currentColor" /><path d={`M${a1 - 4},${b1 - 4} L${a1 + 4},${b1} L${a1 - 4},${b1 + 4} Z`} fill="currentColor" /></g>; })}
        {ticksOf(-lim3, lim3).filter((v) => v !== 0).map((v) => <g key={`t${v}`}><text x={P3(v, 0)[0]} y={S3 - 6} fontSize={9} textAnchor="middle" fill="currentColor">{v}</text><text x={M3 - 4} y={P3(0, v)[1] + 3} fontSize={9} textAnchor="end" fill="currentColor">{v}</text></g>)}
        <text x={S3 - M3} y={P3(0, 0)[1] - 4} fontSize={9} textAnchor="end" fill="currentColor">X µm</text><text x={P3(0, 0)[0] + 4} y={M3 - 6} fontSize={9} fill="currentColor">Y µm</text>
      </svg></div>
  );
  const nt = g.ng_third, bar = (label: string, x: Third) => (
    <div className="row" style={{ gap: 8, alignItems: 'center' }}><span className="small" style={{ width: 90 }}>{label}</span>
      <span style={{ display: 'inline-block', height: 10, width: Math.round(160 * (x.rate ?? 0)) + 1, background: 'rgba(220,38,38,0.7)' }} />
      <span className="small">{pct(x.rate)} % ({x.ng} / {x.bars})</span></div>
  );
  const value = nt ? (
    <div data-testid="radius-value" style={{ marginTop: 6 }}>
      {bar(w('baro.card.radius.tOut', {}, '바깥 ⅓'), nt.outside)}{bar(w('baro.card.radius.tMid', {}, '가운데 ⅓'), nt.middle)}{bar(w('baro.card.radius.tCore', {}, '심 ⅓'), nt.core)}
      <div className="small muted">{w('baro.card.radius.note', { x: Math.abs(s.dx).toFixed(1), y: Math.abs(s.dy).toFixed(1) }, `bar 크기 차이 X ${Math.abs(s.dx).toFixed(1)} · Y ${Math.abs(s.dy).toFixed(1)} µm — 절단 공정의 편차가 될 수 있음 · 같은 롤 안 견줌 · 크기 산포는 영향 보기(rc6)`)}</div>
    </div>
  ) : <div data-testid="radius-value" className="small muted" style={{ marginTop: 6 }}>{w('baro.card.radius.noGrade', {}, '⅓ 셋의 NG — 등급 자료 없음')}</div>; // (검토 S7-116 §2-4: its place kept)
  return (
    <div className="panel" data-testid="radius-card" style={{ marginBottom: 10, padding: 10 }}>
      {head}{band}{nums}{film}<div className="row" style={{ gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>{scissors}{pathway}</div>{value}
    </div>
  );
}
