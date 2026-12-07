// U-183 D (검토 S7-94a · NOTE_1204 §10): the field cards — a picture first, the tables below as they were. The direction card:
// the bar seen from above, its four corner cameras, each corner's actual move (solid) and the move the other three say it should
// have (dashed) — together green, opposite red and thick — the camera · axis's row of the roll band and when it was so.
// Numbers from the answer only (cam_flip's arrows · camera.bands). Words: the window's terms (the cards' words are the first
// to be in three languages — U-184) · the old frame keeps the Korean given here.
import { useWinWords } from '../../lib/winStore';
import { GlyphPlain } from '../../components/GlyphPlain';
import { useState } from 'react';
import { api, type CauseFamily } from '../../api';
import { camState, relColour, type Band, FLIP } from './camBand';

type Arrow = { corner: string; camera: string; actual: (number | null)[]; expected: (number | null)[] };
const POS: Record<string, [number, number]> = { TL: [0, 0], TR: [1, 0], BL: [0, 1], BR: [1, 1] }; // (the bar from above: MD → right · CD ↑)

/** When a camera · axis was opposite: one stretch → all · a single change → before / after (the band's readable rolls). */
export function periodOf(bands: Band[], c: number, ax: number): { kind: 'all' | 'split' | 'back' | 'mixed' | 'none'; a?: string; b?: string; c?: string; n: number } {
  const day = (b: Band) => (b.t0 ?? '').slice(5, 10).replace('-', '/');
  // (검토 S7-96 §2-1: the band's own state — opposite = this camera alone on that roll · several apart is not this camera's flip)
  const seq = bands.map((b) => ({ b, s: camState(b, c, ax).s })).filter((x) => x.s !== 'none' && x.s !== 'unread').map((x) => ({ b: x.b, opp: x.s === 'flip1' }));
  if (!seq.length) return { kind: 'none', n: 0 };
  if (seq.every((x) => x.opp)) return { kind: 'all', n: seq.length };
  const ch = seq.filter((x, k) => k > 0 && x.opp !== seq[k - 1].opp);
  if (ch.length !== 1) return { kind: 'mixed', n: seq.length };
  const i = seq.indexOf(ch[0]);
  return { kind: seq[0].opp ? 'split' : 'back', a: day(seq[0].b), b: day(seq[i - 1].b), c: day(seq[i].b), n: seq.length };
}

export function CamFlipCard({ eq, f, bands, channels, onFp }: { eq: string; f: CauseFamily; bands: Band[]; channels: string[]; onFp?: (rolls: string[], cam: string, axis: 'x' | 'y') => void }) {
  const w = useWinWords();
  const arrows = ((f as unknown as { arrows?: Arrow[] }).arrows ?? []).filter((a) => POS[a.corner]);
  const flips = ((f.tests.relation as string[] | undefined) ?? []).map((s) => { const [cam, axis] = s.split(' '); return { cam, axis, c: channels.indexOf(cam), ax: axis === 'Y' ? 1 : 0 }; });
  if (!arrows.length || !flips.length) return null;
  const top = flips[0];
  const axisWord = (a: string) => w(`baro.card.axis.${a}`, {}, a === 'Y' ? 'Y(CD)' : 'X(MD)');
  const big = Math.max(1e-9, ...arrows.flatMap((a) => [...a.actual, ...a.expected].map((v) => Math.abs(v ?? 0))));
  const BW = 200, BH = 110, PX = 70, PY = 34, S = BW / 3 / big; // (검토 S7-96 §3: the longest arrow about a third of the side)
  const at = (corner: string): [number, number] => { const [i, j] = POS[corner]; return [PX + i * BW, PY + j * BH]; };
  const flipped = (cam: string, ax: number) => flips.some((x) => x.cam === cam && x.ax === ax);
  const per = periodOf(bands, top.c, top.ax);
  const perWord = per.kind === 'all' ? w('baro.card.period.all', { n: per.n }, `모든 롤에서 반대 (롤 ${per.n}개)`)
    : per.kind === 'split' ? w('baro.card.period.split', { a: per.a!, b: per.b!, c: per.c! }, `${per.a} ~ ${per.b} 반대 · ${per.c} 부터 정상`)
    : per.kind === 'back' ? w('baro.card.period.back', { a: per.a!, b: per.b!, c: per.c! }, `${per.a} ~ ${per.b} 정상 · ${per.c} 부터 반대`)
    : per.kind === 'mixed' ? w('baro.card.period.mixed', {}, '롤마다 섞임 — 위의 롤의 띠를 보세요') : '';
  const arrow = (x: number, y: number, dx: number, dy: number, colour: string, width: number, dash?: string, key?: string) => {
    const x2 = x + dx, y2 = y - dy, L = Math.hypot(dx, dy);
    if (L < 2) return <circle key={key} cx={x} cy={y} r={2} fill={colour} />;
    const ux = dx / L, uy = -dy / L, hx = x2 - ux * 8, hy = y2 - uy * 8;
    return <g key={key}><line x1={x} y1={y} x2={hx} y2={hy} stroke={colour} strokeWidth={width} strokeDasharray={dash} /><polygon points={`${x2},${y2} ${hx - uy * 4},${hy + ux * 4} ${hx + uy * 4},${hy - ux * 4}`} fill={colour} /></g>;
  };
  return (
    <div className="panel" data-testid="cause-card-flip" data-cam={top.cam} data-axis={top.axis} style={{ marginBottom: 10, padding: 10 }}>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <span data-testid="cause-card-icon" style={{ display: 'inline-flex', width: 24, height: 24, flex: '0 0 24px' }}><GlyphPlain set="ph" k="cam_flip" size={24} /></span>{/* (U-186 ① #3: the picture letter in S7-96a's place) */}
        <b style={{ fontSize: 15 }} data-testid="cause-card-flip-title">{w('baro.card.flip.title', { eq, cam: top.cam, axis: axisWord(top.axis) }, `${eq} · ${top.cam} · ${axisWord(top.axis)} 방향 반대`)}</b>
        <span className="chip warn" data-testid="cause-card-check">{w('baro.card.check', {}, '확인 필요')}</span>
      </div>
      <svg width={PX * 2 + BW} height={PY * 2 + BH + 4} role="img" aria-label={w('baro.card.top', {}, '위에서 본 bar')} style={{ display: 'block', margin: '6px 0' }}>
        <rect x={PX} y={PY} width={BW} height={BH} rx={4} fill="none" stroke="currentColor" strokeOpacity={0.5} />
        <text x={PX + BW / 2} y={PY + BH / 2 + 4} fontSize={11} textAnchor="middle" fill="currentColor" opacity={0.6}>{w('baro.card.top', {}, '위에서 본 bar')}</text>
        {arrows.map((a) => {
          const [x, y] = at(a.corner), cam = a.camera, ax0 = flipped(cam, 0), ax1 = flipped(cam, 1), bad = ax0 || ax1;
          const act = [(a.actual[0] ?? 0) * S, (a.actual[1] ?? 0) * S], exp = [(a.expected[0] ?? 0) * S, (a.expected[1] ?? 0) * S];
          const col = bad ? '#C62828' : '#2E7D32';
          const left = POS[a.corner][0] === 0;
          return (
            <g key={a.corner} data-testid="cause-card-corner" data-cam={cam} data-bad={bad ? 1 : 0}>
              <rect x={x - 7} y={y - 7} width={14} height={14} fill={bad ? '#C62828' : 'currentColor'} opacity={bad ? 0.9 : 0.55} />
              <text x={left ? x - 12 : x + 12} y={POS[a.corner][1] === 0 ? y - 10 : y + 20} fontSize={12} textAnchor={left ? 'end' : 'start'} fill={bad ? '#C62828' : 'currentColor'} fontWeight={bad ? 700 : 400}>{cam} {a.corner}</text>
              {arrow(x, y, exp[0], exp[1], '#8A93A0', 1.6, '4 3', 'e')}
              {arrow(x, y, act[0], act[1], col, bad ? 3.2 : 2, undefined, 'a')}
            </g>);
        })}
      </svg>
      <div className="small muted">{w('baro.card.flip.legend', {}, '실선 = 실제 움직임 · 점선 = 다른 셋이 말하는 방향 · 풀빛 = 함께 · 붉은빛 = 반대')}</div>
      {bands.length > 1 && top.c >= 0 && (
        <div className="row small" data-testid="cause-card-flip-band" style={{ gap: 6, alignItems: 'center', marginTop: 6 }}>
          <span>{top.cam} {top.axis}</span>
          <svg width={bands.length * 16} height={14}>{bands.map((b, i) => { const v = b.rel?.[top.c]?.[top.ax], ok = !!b.ok?.[top.c]?.[top.ax];
            return <rect key={b.roll} x={i * 16 + 1} y={1} width={14} height={12} rx={2} fill={v == null || !ok ? 'rgba(154,160,166,0.35)' : relColour(v)}><title>{`${b.roll}: ${v ?? '—'}`}</title></rect>; })}</svg>
          {perWord && <span data-testid="cause-card-flip-period">{perWord}</span>}
          {onFp && (() => { // (U-183 B · W-5: that camera · axis · the rolls it was opposite on (none read: every roll) → the FP continuous chart)
            const opp = bands.filter((b) => { const v = b.rel?.[top.c]?.[top.ax]; return v != null && v <= FLIP; }).map((b) => b.roll), rolls = opp.length ? opp : bands.map((b) => b.roll);
            return <button type="button" className="btn sm" data-testid="cause-card-flip-fp" data-rolls={rolls.join(',')} onClick={() => onFp(rolls, top.cam, top.axis === 'Y' ? 'y' : 'x')}>{w('baro.card.flip.fp', { n: rolls.length }, `롤 ${rolls.length}개 ▸ FP 연속 차트`)}</button>; })()}
        </div>)}
    </div>
  );
}

/** (검토 S7-96 §2-2: the 'to the target' line only when this camera is clearly above its other three — a visible threshold, one place) */
export const SHOW_TARGET = 1.2;
const med = (xs: number[]) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** The shake card (U-183 D · C's numbers · 검토 S7-96 §2-2): drawn from the rolls the judgement saw loud (the cam_noise family's
 *  rolls) — its σ per axis there beside its other three on the same rolls and the whole · the rolls in time order as small bars
 *  (this camera dark · the other three's median a line · the loud rolls red) · the target line only when clearly above · its
 *  place inside the axis. Every roll loud (or none given): the equipment's values as they were. */
export function CamShakeCard({ eq, cam, sig, loud = [], of = 0 }: { eq: string; cam: number; sig: import('../../api').CamSigma | null; loud?: string[]; of?: number }) {
  const w = useWinWords();
  const [started, setStarted] = useState(false); // (U-194: the stale rolls' [계산] pressed — the job runs on the status line)
  const e = sig?.eqs?.[eq];
  if (!e) return null;
  const rows = e.cams.filter((x) => x.c === cam);
  // (U-194 · 검토 S7-135 ①: rolls whose kept file is of the older version — said, faint, never their old σ beside the new)
  const staleN = e.stale?.length ?? 0;
  const staleLine = staleN > 0 && (
    <div className="small muted row" data-testid="cause-card-shake-stale" data-n={staleN} style={{ opacity: 0.75, marginTop: 4, gap: 6, alignItems: 'center' }}>
      <span>{w('baro.card.shake.stale', { n: staleN }, `롤 ${staleN} 개는 다시 셈 필요(옛 판의 롤 파일)`)}</span>
      <button type="button" className="btn sm" data-testid="cause-card-shake-recalc" disabled={started} onClick={() => { setStarted(true); void api.eqviewStart().catch(() => setStarted(false)); }}>
        {started ? w('baro.card.shake.recalcOn', {}, '셈하는 중 — 상태줄') : w('baro.card.shake.recalc', {}, '계산')}</button>
    </div>);
  if (!rows.length) return staleLine ? <div className="panel" data-testid="cause-card-shake" data-cam="" style={{ marginBottom: 10, padding: 10 }}>{staleLine}</div> : null;
  const name = rows[0].camera;
  const some = loud.length > 0 && of > 0 && loud.length < of, inLoud = new Set(loud);
  const axes = rows.map((x) => {
    const others = e.cams.filter((y) => y.c !== cam && y.axis === x.axis);
    const rs = x.rolls ?? [];
    const otherAt = (roll: string) => med(others.map((y) => y.rolls?.find((q) => q.roll === roll)?.sigma ?? NaN));
    const pick = some ? rs.filter((q) => inLoud.has(q.roll)) : [];
    const thisV = some && pick.length ? med(pick.map((q) => q.sigma ?? NaN)) : x.sigma;
    const othV = some && pick.length ? med(pick.map((q) => otherAt(q.roll) ?? NaN)) : x.others;
    // (검토 S7-98 §1 ①: red only on the axis where this camera is clearly above its other three — the axis the verdict speaks of)
    const big = thisV != null && othV != null && thisV >= SHOW_TARGET * othV;
    return { x, thisV, othV, big, per: rs.map((q) => ({ roll: q.roll, t0: q.t0, v: q.sigma, o: otherAt(q.roll), loud: inLoud.has(q.roll) })) };
  });
  const worst = rows.reduce((m, x) => ((x.rank ?? 1e9) < (m.rank ?? 1e9) ? x : m), rows[0]);
  const top = Math.max(1e-9, ...axes.flatMap((a) => [a.thisV ?? 0, a.othV ?? 0, a.x.all ?? 0]));
  // (검토 S7-98 §1: the names in a column as wide as the longest (a long word in another language never folds over the next row))
  const BW = 260, bar = (v: number | null, colour: string, label: string, key: string, tid: string) => (
    <div key={key} className="small" style={{ display: 'contents' }} data-testid={tid}>
      <span style={{ whiteSpace: 'nowrap', paddingRight: 6 }}>{label}</span>
      <svg width={BW} height={12}><rect x={0} y={1} width={Math.max(1, ((v ?? 0) / top) * BW)} height={10} rx={2} fill={colour} /></svg>
      <span style={{ paddingLeft: 6, whiteSpace: 'nowrap' }}>{v != null ? `${v.toFixed(2)} µm` : '—'}</span>
    </div>);
  const strip = (per: { roll: string; t0: string | null; v: number | null; o: number | null; loud: boolean }[]) => {
    if (per.length < 2) return null;
    // (검토 S7-98 §1 ②: 40 px high · a cell 14 px or wider · the day under it where it changes)
    const hi = Math.max(1e-9, ...per.flatMap((q) => [q.v ?? 0, q.o ?? 0])), CW = Math.max(14, Math.min(24, Math.floor(360 / per.length))), SH = 40;
    const day = (q: { t0: string | null }) => (q.t0 ?? '').slice(5, 10).replace('-', '/');
    return (
      <svg width={per.length * CW + 40} height={SH + 16} data-testid="cause-card-shake-rolls" data-loud={per.filter((q) => q.loud).length} role="img" aria-label={w('baro.card.shake.rollsAria', {}, '롤마다의 흔들림')}>
        {per.map((q, i) => (<g key={q.roll}>
          <rect x={i * CW + 1} y={SH - ((q.v ?? 0) / hi) * SH + 1} width={CW - 2} height={((q.v ?? 0) / hi) * SH} fill={q.loud ? '#C62828' : '#5B6470'} data-loud={q.loud ? 1 : 0}>
            <title>{`${q.roll}: ${q.v != null ? q.v.toFixed(2) : '—'} µm · ${w('baro.card.shake.others', {}, '같은 설비의 다른 셋')} ${q.o != null ? q.o.toFixed(2) : '—'} µm`}</title></rect>
          {q.o != null && <line x1={i * CW + 1} x2={i * CW + CW - 1} y1={SH - (q.o / hi) * SH + 1} y2={SH - (q.o / hi) * SH + 1} stroke="#8A93A0" strokeWidth={2} />}
          {(i === 0 || day(q) !== day(per[i - 1])) && <text x={i * CW + 1} y={SH + 13} fontSize={10} fill="currentColor" opacity={0.7}>{day(q)}</text>}
        </g>))}
      </svg>);
  };
  return (
    <div className="panel" data-testid="cause-card-shake" data-cam={name} data-some={some ? `${loud.length}/${of}` : ''} style={{ marginBottom: 10, padding: 10 }}>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <span data-testid="cause-card-icon" style={{ display: 'inline-flex', width: 24, height: 24, flex: '0 0 24px' }}><GlyphPlain set="ph" k="cam_noise" size={24} /></span>
        <b style={{ fontSize: 15 }} data-testid="cause-card-shake-title">{some ? w('baro.card.shake.titleSome', { eq, cam: name, k: loud.length, n: of }, `${eq} · ${name} 롤 ${loud.length} / ${of} 에서 흔들림 큼`)
          : w('baro.card.shake.title', { eq, cam: name }, `${eq} · ${name} 흔들림 큼`)}</b>
        <span className="chip warn">{w('baro.card.check', {}, '확인 필요')}</span>
      </div>
      {axes.map(({ x, thisV, othV, big, per }) => (
        <div key={x.axis} style={{ marginTop: 6 }} data-testid="cause-card-shake-axis" data-axis={x.axis} data-big={big ? 1 : 0}>
          <div className="small" style={{ fontWeight: 600 }}>{w(`baro.card.axis.${x.axis}`, {}, x.axis === 'Y' ? 'Y(CD)' : 'X(MD)')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'max-content auto auto', alignItems: 'center', justifyContent: 'start', rowGap: 4 }}>
          {bar(thisV, big ? '#C62828' : '#5B6470', w('baro.card.shake.this', { cam: name }, `${name}(이 카메라)`), 'a', 'cause-card-shake-this')}
          {bar(othV, '#8A93A0', w('baro.card.shake.others', {}, '같은 설비의 다른 셋'), 'b', 'cause-card-shake-others')}
          {bar(x.all, '#5B6470', w('baro.card.shake.all', {}, '전체 카메라의 가운데'), 'c', 'cause-card-shake-all')}
          </div>
          {thisV != null && othV != null && thisV >= SHOW_TARGET * othV && (
            <div className="small muted" data-testid="cause-card-shake-target">{w('baro.card.shake.target', { v: (thisV - othV).toFixed(2) }, `목표(같은 설비의 다른 셋)까지 ${(thisV - othV).toFixed(2)} µm 낮춰야 함`)}</div>)}
          {strip(per)}
        </div>))}
      {staleLine}
      {axes.some((a) => a.per.length >= 2) && <div className="small muted">{w('baro.card.shake.rolls', {}, '롤마다(때의 차례) — 막대 = 이 카메라 · 붉은빛 = 판정이 본 롤 · 선 = 다른 셋의 가운데')}</div>}
      {worst.rank != null && (
        <div className="small" data-testid="cause-card-shake-rank" style={{ marginTop: 6 }}>{some
          ? w('baro.card.shake.rankUsual', { n: worst.of, k: worst.rank, ax: worst.axis }, `평소(롤들의 가운데)는 전체 카메라 ${worst.of} 대 가운데 위에서 ${worst.rank} 번째(${worst.axis} 방향)`)
          : w('baro.card.shake.rank', { n: worst.of, k: worst.rank, ax: worst.axis }, `전체 카메라 ${worst.of} 대 가운데 위에서 ${worst.rank} 번째(${worst.axis} 방향)`)}</div>)}
    </div>
  );
}

/** W-1 · switch camGrid (NOTE_1204b §2 — Correlogram): the camera × camera correlation per axis, X(MD) · Y(CD), 4 × 4 each — a
 *  flipped camera's row and column red · the others in one quiet hue by strength · '함께 움직임 ≠ 그것 때문' (U-131) in the head. */
export const CAM_GRID = { on: true };
export function CamGrid({ pairs, channels, flipped }: { pairs: (number | null)[][][] | null | undefined; channels: string[]; flipped: string[] }) {
  const w = useWinWords();
  if (!CAM_GRID.on || !pairs || pairs.length < 2) return null;
  const S = 34, L = 40, T = 18;
  const grid = (m: (number | null)[][], ax: 0 | 1) => {
    const flipC = new Set(flipped.filter((x) => x.endsWith(` ${'XY'[ax]}`)).map((x) => x.split(' ')[0]));
    const bad = (i: number) => flipC.has(channels[i]);
    return (
      <div data-testid={`cam-grid-${'xy'[ax]}`}>
        <div className="small" style={{ fontWeight: 600 }}>{ax ? w('baro.card.axis.Y', {}, 'Y(CD)') : w('baro.card.axis.X', {}, 'X(MD)')}</div>
        <svg width={L + 4 * S + 4} height={T + 4 * S + 4} role="img" aria-label={w('baro.cam.grid.aria', {}, '카메라끼리 함께 움직이는 정도 — 1 같이 · −1 반대')}>
          {channels.slice(0, 4).map((ch, j) => <text key={`h${j}`} x={L + j * S + S / 2} y={12} fontSize={10} textAnchor="middle" fill="currentColor">{ch}</text>)}
          {channels.slice(0, 4).map((ch, i) => <text key={`r${i}`} x={L - 4} y={T + i * S + S / 2 + 4} fontSize={10} textAnchor="end" fill="currentColor">{ch}</text>)}
          {m.slice(0, 4).map((row, i) => row.slice(0, 4).map((v, j) => {
            const red = i !== j && (bad(i) || bad(j)) && v != null && v < 0;
            const fill = v == null ? 'none' : i === j ? 'rgba(154,160,166,0.25)' : red ? `rgba(220,38,38,${(0.25 + 0.6 * Math.abs(v)).toFixed(2)})` : v >= 0 ? `rgba(59,130,246,${(0.12 + 0.5 * v).toFixed(2)})` : `rgba(154,160,166,${(0.2 + 0.4 * Math.abs(v)).toFixed(2)})`;
            return (<g key={`${i}-${j}`} data-testid="cam-grid-cell" data-red={red ? 1 : undefined}>
              <rect x={L + j * S} y={T + i * S} width={S - 2} height={S - 2} rx={3} fill={fill} stroke={red ? 'rgba(220,38,38,0.95)' : 'none'} />
              <text x={L + j * S + S / 2 - 1} y={T + i * S + S / 2 + 3} fontSize={10} textAnchor="middle" fill="currentColor">{v == null ? '–' : i === j ? '' : v.toFixed(2)}</text></g>);
          }))}
        </svg>
      </div>
    );
  };
  return (
    <div className="panel" data-testid="cam-grid" style={{ marginBottom: 10, padding: 10 }}>
      <div className="row" style={{ gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 14 }}>{w('baro.cam.grid.title', {}, '카메라끼리 함께 움직이는가')}</b>
        <span className="small muted">{w('baro.cam.grid.note', {}, '1 = 같이 · −1 = 반대 · 붉음 = 뒤집힌 카메라의 줄 · 열 — 함께 움직임은 원인이 아님')}</span>
      </div>
      <div className="row" style={{ gap: 24, flexWrap: 'wrap', marginTop: 6 }}>{grid(pairs[0], 0)}{grid(pairs[1], 1)}</div>
    </div>
  );
}
