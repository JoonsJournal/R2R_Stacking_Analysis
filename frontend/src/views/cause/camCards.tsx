// U-183 D (검토 S7-94a · NOTE_1204 §10): the field cards — a picture first, the tables below as they were. The direction card:
// the bar seen from above, its four corner cameras, each corner's actual move (solid) and the move the other three say it should
// have (dashed) — together green, opposite red and thick — the camera · axis's row of the roll band and when it was so.
// Numbers from the answer only (cam_flip's arrows · camera.bands). Words: the window's terms (the cards' words are the first
// to be in three languages — U-184) · the old frame keeps the Korean given here.
import { useWinWords } from '../../lib/winStore';
import type { CauseFamily } from '../../api';
import { relColour, type Band, FLIP } from './camBand';

type Arrow = { corner: string; camera: string; actual: (number | null)[]; expected: (number | null)[] };
const POS: Record<string, [number, number]> = { TL: [0, 0], TR: [1, 0], BL: [0, 1], BR: [1, 1] }; // (the bar from above: MD → right · CD ↑)

/** When a camera · axis was opposite: one stretch → all · a single change → before / after (the band's readable rolls). */
export function periodOf(bands: Band[], c: number, ax: number): { kind: 'all' | 'split' | 'back' | 'mixed' | 'none'; a?: string; b?: string; c?: string; n: number } {
  const day = (b: Band) => (b.t0 ?? '').slice(5, 10).replace('-', '/');
  const seq = bands.map((b) => ({ b, v: b.rel?.[c]?.[ax], ok: !!b.ok?.[c]?.[ax] })).filter((x) => x.ok && x.v != null).map((x) => ({ b: x.b, opp: (x.v as number) <= -0.6 }));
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
  const S = 46 / big, BW = 200, BH = 110, PX = 70, PY = 34;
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

/** The shake card (U-183 D · C's numbers): the noisy camera's σ per axis beside its other three and the whole · the target line
 *  (its other three) · its place among every camera of the data set. The dots of the target (one bar's layers) come after. */
export function CamShakeCard({ eq, cam, sig }: { eq: string; cam: number; sig: import('../../api').CamSigma | null }) {
  const w = useWinWords();
  const e = sig?.eqs?.[eq];
  if (!e) return null;
  const rows = e.cams.filter((x) => x.c === cam);
  if (!rows.length) return null;
  const name = rows[0].camera;
  const worst = rows.reduce((m, x) => ((x.rank ?? 1e9) < (m.rank ?? 1e9) ? x : m), rows[0]);
  const top = Math.max(1e-9, ...rows.flatMap((x) => [x.sigma ?? 0, x.others ?? 0, x.all ?? 0]));
  const BW = 260, bar = (v: number | null, colour: string, label: string, key: string, tid: string) => (
    <div key={key} className="row small" style={{ gap: 6, alignItems: 'center', height: 18 }} data-testid={tid}>
      <span style={{ width: 120 }}>{label}</span>
      <svg width={BW} height={12}><rect x={0} y={1} width={Math.max(1, ((v ?? 0) / top) * BW)} height={10} rx={2} fill={colour} /></svg>
      <span>{v != null ? `${v.toFixed(2)} µm` : '—'}</span>
    </div>);
  return (
    <div className="panel" data-testid="cause-card-shake" data-cam={name} style={{ marginBottom: 10, padding: 10 }}>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <b style={{ fontSize: 15 }} data-testid="cause-card-shake-title">{w('baro.card.shake.title', { eq, cam: name }, `${eq} · ${name} 흔들림 큼`)}</b>
        <span className="chip warn">{w('baro.card.check', {}, '확인 필요')}</span>
      </div>
      {rows.map((x) => (
        <div key={x.axis} style={{ marginTop: 6 }} data-testid="cause-card-shake-axis" data-axis={x.axis}>
          <div className="small" style={{ fontWeight: 600 }}>{w(`baro.card.axis.${x.axis}`, {}, x.axis === 'Y' ? 'Y(CD)' : 'X(MD)')}</div>
          {bar(x.sigma, '#C62828', w('baro.card.shake.this', { cam: name }, `${name}(이 카메라)`), 'a', 'cause-card-shake-this')}
          {bar(x.others, '#8A93A0', w('baro.card.shake.others', {}, '같은 설비의 다른 셋'), 'b', 'cause-card-shake-others')}
          {bar(x.all, '#5B6470', w('baro.card.shake.all', {}, '전체 카메라의 가운데'), 'c', 'cause-card-shake-all')}
          {x.sigma != null && x.others != null && x.sigma > x.others && (
            <div className="small muted">{w('baro.card.shake.target', { v: (x.sigma - x.others).toFixed(2) }, `목표(같은 설비의 다른 셋)까지 ${(x.sigma - x.others).toFixed(2)} µm 낮춰야 함`)}</div>)}
        </div>))}
      {worst.rank != null && (
        <div className="small" data-testid="cause-card-shake-rank" style={{ marginTop: 6 }}>{w('baro.card.shake.rank', { n: worst.of, k: worst.rank }, `전체 ${worst.of} 개(설비 × 카메라 × 축) 가운데 위에서 ${worst.rank} 번째`)}</div>)}
    </div>
  );
}
