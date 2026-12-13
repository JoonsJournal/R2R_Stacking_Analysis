// U-196 걸음 3 (S7_rc6_걸음0_카메라_회전 §3-1): the direction card as an installation — the camera's frame turned (or
// mirrored) as a picture, the axes' mapping in a line, each roll's state in a band with the change marked, the value line.
// The camera tab's other lines (mirror · one axis · changing) are listed under it. Shown only — the data are never changed.
import type { CauseFamily } from '../../api';
import { useWinWords } from '../../lib/winStore';
import { mmdd, plateOn, PLATE_OR } from '../../lib/cardPlate';
import { saveCardPng } from '../../lib/cardPng';
import { saveCardPdf } from '../../lib/cardPdf';
import { PlatePanel } from './platePanel';

export type TurnSeg = { camera: string; c: number; turn?: number; state: string; rolls: string[]; since: string; until: string | null; one_roll: boolean;
  score?: number | null; second?: string | null; score2?: number | null; both?: boolean; of?: number; group?: string; changes?: number; say?: string;
  flow?: { best: string; score: number | null; ok: number | null } | null; flow_unread?: boolean };
export type TurnStates = { roll: string; cams: Record<string, string> }[];
export type TurnLines = { turn: TurnSeg[]; mirror: TurnSeg[]; onlyAxis: TurnSeg[]; wobble: TurnSeg[]; per_roll: TurnStates; ref: 'fit' | 'median' };

/** The axes' mapping a state makes (what the camera reads ← what is there). */
export const MAP: Record<string, string> = { r180: 'X ← −X · Y ← −Y', r90: 'X ← Y · Y ← −X', r270: 'X ← −Y · Y ← X', mirror_x: 'X ← −X · Y ← Y',
  mirror_y: 'X ← X · Y ← −Y', swap: 'X ← Y · Y ← X', swap_neg: 'X ← −Y · Y ← −X' };
const STATE_WORD: Record<string, string> = { ok: '바름', r90: '90°', r180: '180°', r270: '270°', mirror_x: 'X 만 반대', mirror_y: 'Y 만 반대', swap: 'X · Y 바뀜',
  swap_neg: 'X · Y 바뀌고 반대', unsure: '가를 수 없음', together: 'X · Y 가 함께 움직임', unread: '읽을 수 없음' };
export const stateWord = (s: string) => STATE_WORD[s] ?? (s.startsWith('axis:') ? '한 축만 읽힘' : s);
const COLOUR = (s: string) => (s === 'ok' ? '#4F7A5A' : s in { r90: 1, r180: 1, r270: 1 } ? '#C62828' : s in { mirror_x: 1, mirror_y: 1, swap: 1, swap_neg: 1 } ? '#7E57C2'
  : s === 'unread' ? 'rgba(154,160,166,0.25)' : 'rgba(154,160,166,0.55)');
// (the picture: a mark with one side different — the right installation faint, the state dark)
const TF: Record<string, string> = { ok: '', r90: 'rotate(90 28 28)', r180: 'rotate(180 28 28)', r270: 'rotate(270 28 28)', mirror_x: 'matrix(-1 0 0 1 56 0)',
  mirror_y: 'matrix(1 0 0 -1 0 56)', swap: 'matrix(0 1 1 0 0 0)', swap_neg: 'matrix(0 -1 -1 0 56 56)' };

export function TurnGlyph({ state, size = 56, plate }: { state: string; size?: number; plate?: boolean /* (판 12: right = the text colour · turned = the orange token) */ }) {
  const mark = 'M16 14 H40 V20 H22 V42 H16 Z';
  const fill = plate ? (state === 'ok' ? 'currentColor' : state in { r90: 1, r180: 1, r270: 1 } ? PLATE_OR : COLOUR(state)) : COLOUR(state);
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" data-testid="cam-turn-glyph" data-state={state} role="img" aria-label={stateWord(state)}>
      <rect x={4} y={4} width={48} height={48} rx={4} fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={plate ? 2 : 1} />
      {(!plate || state !== 'ok') && <path d={mark} fill="currentColor" opacity={plate ? 0.25 : 0.18} />}
      <path d={mark} transform={TF[state] ?? ''} fill={fill} />
    </svg>);
}

export function CamTurnCard({ eq, f, rolls, onFp, onAnim, onWhatif }: { eq: string; f: CauseFamily; /** the rolls' times (판 12 — the dates) */ rolls?: { roll: string; t0?: string | null }[]; onFp?: (rolls: string[], cam: string, axis: 'x' | 'y', turn?: number) => void;
  /** U-200: that roll · camera · turn → the animation, turned back (shown only). */ onAnim?: (rolls: string[], cam: string, turn: number) => void;
  /** rc7 M1 §2-3: '고치면' — 만약 보기 with M1 on that camera · turn · the span. */ onWhatif?: (rolls: string[], cam: string, turn: number) => void }) {
  const w = useWinWords();
  const turns = (f.tests.turn as TurnSeg[] | undefined) ?? [];
  const states = (f.tests.states as TurnStates | undefined) ?? [];
  if (!turns.length) return null;
  const t = turns[0], st = t.state, cam = t.camera;
  const band = states.map((r) => ({ roll: r.roll, s: r.cams[cam] ?? 'unread' }));
  const edge = (roll: string | null) => (roll ? band.findIndex((b) => b.roll === roll) : -1);
  const cuts = [t.since, t.until].map(edge).filter((i) => i > 0);
  if (plateOn('turn')) return <TurnPlate eq={eq} t={t} arrowsIn={(f as unknown as { arrows?: Arrow[] }).arrows ?? []} turns={turns} states={states} rolls={rolls} onFp={onFp} onAnim={onAnim} onWhatif={onWhatif} />;
  return (
    <div className="panel" data-testid="cause-card-turn" data-cam={cam} data-turn={t.turn} style={{ marginBottom: 10, padding: 10 }}>
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <b style={{ fontSize: 15 }} data-testid="cause-card-turn-title">{w('baro.card.turn.title', { eq, cam, turn: t.turn ?? 0 }, `${eq} · ${cam} · ${t.turn}° 돌아가 설치`)}</b>
        <span className="chip warn" data-testid="cause-card-check">{w('baro.card.check', {}, '확인 필요')}</span>
      </div>
      <div className="row" style={{ gap: 12, alignItems: 'center', marginTop: 6 }}>
        <TurnGlyph state={st} />
        <div className="small">
          <div data-testid="cause-card-turn-map">{MAP[st]}</div>
          <div className="muted">{w('baro.card.turn.glyph', {}, '옅은 것 = 바른 설치 · 짙은 것 = 지금')}</div>
          <div data-testid="cause-card-turn-when">{w('baro.card.turn.when', { since: t.since, n: t.rolls.length }, `${t.since} 의 롤부터 · 롤 ${t.rolls.length} 개`)}{t.until ? w('baro.card.turn.until', { until: t.until }, ` · ${t.until} 의 롤부터 바름`) : ''}</div>
        </div>
      </div>
      {band.length > 1 && (
        <div className="row small" data-testid="cause-card-turn-band" style={{ gap: 6, alignItems: 'center', marginTop: 6 }}>
          <span>{cam}</span>
          <svg width={band.length * 16 + 2} height={18}>
            {band.map((b, i) => <rect key={b.roll} data-testid="cause-card-turn-cell" data-state={b.s} x={i * 16 + 1} y={3} width={14} height={12} rx={2} fill={COLOUR(b.s)}><title>{`${b.roll}: ${stateWord(b.s)}`}</title></rect>)}
            {cuts.map((i) => <line key={i} data-testid="cause-card-turn-cut" x1={i * 16} x2={i * 16} y1={0} y2={18} stroke="currentColor" strokeWidth={1.5} />)}
          </svg>
          {onFp && <button type="button" className="btn sm" data-testid="cause-card-turn-fp" data-rolls={t.rolls.join(',')} onClick={() => onFp(t.rolls, cam, 'x', t.turn)}>
            {w('baro.card.flip.fp', { n: t.rolls.length }, `롤 ${t.rolls.length}개 ▸ FP 연속 차트`)}</button>}
          {onAnim && t.turn ? <button type="button" className="btn sm" data-testid="cause-card-turn-anim" data-rolls={t.rolls.join(',')} onClick={() => onAnim(t.rolls, cam, t.turn!)}>
            {w('baro.card.turn.anim', {}, '▶ 애니메이션 ▸')}</button> : null}
        </div>)}
      {onWhatif && t.turn ? <div className="row small" data-testid="cause-card-turn-whatif-line" data-turn={t.turn} style={{ gap: 6, alignItems: 'center', marginTop: 4 }}>
        <span>{t.turn === 180 ? w('baro.card.turn.fix180', {}, '고치면 — 등급 그대로(마진율은 이동의 크기만 봄) · 형상 · 요인이 달라짐') : w('baro.card.turn.fix90', {}, '고치면 — 등급이 바뀔 수 있음(L 과 W 의 금이 다름)')}</span>
        <button type="button" className="btn sm" data-testid="cause-card-turn-whatif" onClick={() => onWhatif(t.rolls, cam, t.turn!)}>{w('baro.card.turn.whatif', {}, '만약 보기 ▸')}</button>
      </div> : null}
      <div className="small muted" data-testid="cause-card-turn-score">{w('baro.card.turn.score', { s: t.score ?? '—', turn: t.turn ?? 0, s2: t.score2 ?? '—', h2: stateWord(t.second ?? ''), axes: t.both ? '두 축 읽힘' : '한 축만 읽힌 롤 있음', n: t.rolls.length, of: t.of ?? t.rolls.length },
        `점수 ${t.score ?? '—'}(${t.turn}°) · 둘째 ${t.score2 ?? '—'}(${stateWord(t.second ?? '')}) · ${t.both ? '두 축 읽힘' : '한 축만 읽힌 롤 있음'} · 롤 ${t.rolls.length} / ${t.of ?? t.rolls.length}`)}</div>
      <div className="small muted" data-testid="cause-card-turn-flow">{t.flow ? w('baro.card.turn.flow', { m: t.score ?? '—', f: t.flow.score ?? '—', ok: t.flow.ok ?? '—' }, `움직임 ${t.score ?? '—'} · 흐름 ${t.flow.score ?? '—'}(바름 ${t.flow.ok ?? '—'})`) : w('baro.card.turn.flowNone', {}, '흐름으로는 읽을 수 없음')}</div>{/* (검토 S7-140 §2: the slow flow says the same) */}
      {t.rolls.length < 3 && <div className="small warn" data-testid="cause-card-turn-thin">{w('baro.card.turn.thin', { n: t.rolls.length, of: t.of ?? t.rolls.length }, `읽힌 롤 ${t.rolls.length} / ${t.of ?? t.rolls.length} — 현장 확인`)}</div>}{/* (검토 S7-139: few rolls — the field confirms) */}
      {turns.length > 1 && <div className="small" data-testid="cause-card-turn-more">{turns.slice(1).map((x) => `${x.camera} ${x.turn}°`).join(' · ')}</div>}
    </div>);
}

const TURNED = (s: string) => s in { r90: 1, r180: 1, r270: 1 };
const CORNER: Record<string, [number, number]> = { TL: [0, 0], TR: [1, 0], BL: [0, 1], BR: [1, 1] }; // (the bar from above: MD → right · CD ↑)
type Arrow = { corner: string; camera: string; actual: (number | null)[]; expected: (number | null)[] };

/** 판 12 (S7-191a §2): the turn card as the plate — the numbers the card already has (tests.turn · tests.states · arrows · the
 *  scores) and the rolls' dates. Nothing is made up: no arrows in the answer → the corners show the installation only. */
const stateWordKo = stateWord;
function TurnPlate({ eq, t, arrowsIn, turns, states, rolls, onFp, onAnim, onWhatif }: { eq: string; t: TurnSeg; arrowsIn: Arrow[]; turns: TurnSeg[]; states: TurnStates; rolls?: { roll: string; t0?: string | null }[];
  onFp?: (rolls: string[], cam: string, axis: 'x' | 'y', turn?: number) => void; onAnim?: (rolls: string[], cam: string, turn: number) => void; onWhatif?: (rolls: string[], cam: string, turn: number) => void }) {
  const w = useWinWords();
  const stateWord = (x: string) => w(`baro.card.turn.state.${x.startsWith('axis:') ? 'axis' : x}`, {}, stateWordKo(x)); // (S7-192 §2-3: the states in the window's language)
  const cam = t.camera, st = t.state, deg = t.turn ?? 0;
  const day = (roll: string) => mmdd(rolls?.find((r) => r.roll === roll)?.t0, roll);
  const band = states.map((r) => ({ roll: r.roll, s: r.cams[cam] ?? 'unread' }));
  const iSince = band.findIndex((b) => b.roll === t.since), iUntil = t.until ? band.findIndex((b) => b.roll === t.until) : -1;
  const cuts = [iSince, iUntil].filter((i) => i > 0);
  // ── the film: every roll when eight or fewer — else the first · around each change · the last (and '… n' between) ──
  const n = band.length, pick = new Set<number>();
  if (n <= 8) band.forEach((_, i) => pick.add(i));
  else { [0, n - 1, ...cuts.flatMap((c) => [c - 1, c, c + 1])].filter((i) => i >= 0 && i < n).forEach((i) => pick.add(i));
    for (let k = 1; pick.size < 8 && k < 8; k++) pick.add(Math.round((k * (n - 1)) / 8)); }
  const idx = [...pick].sort((a, b) => a - b);
  const film: ({ kind: 'roll'; i: number } | { kind: 'gap'; n: number } | { kind: 'cut' })[] = [];
  idx.forEach((i, k) => { if (k && i - idx[k - 1] > 1) film.push({ kind: 'gap', n: i - idx[k - 1] - 1 }); if (cuts.includes(i)) film.push({ kind: 'cut' }); film.push({ kind: 'roll', i }); });
  const head = (
    <div className="row" style={{ gap: 22, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }} data-testid="turn-plate-head">
      <TurnGlyph state={st} size={44} plate />
      <b style={{ fontSize: 24 }} data-testid="cause-card-turn-title">{w('baro.card.turn.p.title', { eq, cam }, `${eq} · ${cam} · 카메라 회전`)}</b>
      <span className="chip warn" data-testid="turn-plate-chip">{w('baro.card.turn.p.chip', { n: t.rolls.length, of: t.of ?? t.rolls.length }, `롤 ${t.rolls.length} / ${t.of ?? t.rolls.length} 에서`)}</span>
      <div><b style={{ fontSize: 24 }} data-testid="turn-plate-deg">{deg}°</b><div className="small muted">{w('baro.card.turn.p.seems', {}, '돌아가 설치된 것으로 보임')}</div></div>
      <div><b style={{ fontSize: 24 }} data-testid="turn-plate-since">{iSince > 0 ? w('baro.card.turn.p.from', { d: day(t.since) }, `${day(t.since)} 부터`) : w('baro.card.turn.p.fromFirst', { d: day(t.since) }, `${day(t.since)} 부터`)}</b>
        <div className="small muted">{iSince > 0 ? w('baro.card.turn.p.changed', {}, '바뀐 때 · 그 앞은 바름') : w('baro.card.turn.p.allSpan', {}, '이 범위의 처음 롤부터 — 바뀐 때는 이 앞')}</div></div>
      <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 8 }} data-png-skip>
        <button type="button" className="btn sm" data-testid="turn-plate-png" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=cause-card-turn]'); if (el) void saveCardPng(el, `카메라회전_${eq}_${cam}`, 1.5); }}>{w('baro.c.export.img', {}, '그림으로')}</button>
        <button type="button" className="btn sm" data-testid="turn-plate-pdf" onClick={(e) => { const el = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-testid=cause-card-turn]'); if (el) void saveCardPdf(el, `카메라회전_${eq}_${cam}`, 1.5); }}>{w('baro.card.pdf', {}, 'PDF 로')}</button>
      </span>
    </div>);
  const filmP = (
    <PlatePanel testid="turn-plate-film" title={w('baro.card.turn.p.film', {}, '필름 띠 — 롤마다 이 카메라의 설치 상태(때의 차례) · 옅은 표 = 바른 설치 · 짙은 표 = 그 롤에서 읽힌 것 · 주황 = 돌아감')}>
      <div className="row" style={{ gap: 18, alignItems: 'flex-start', justifyContent: 'space-around', flexWrap: 'wrap' }}>
        {film.map((x, k) => x.kind === 'cut' ? <div key={`c${k}`} data-testid="turn-plate-cut" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', color: PLATE_OR }}><div style={{ width: 2, height: 84, background: PLATE_OR }} /><span className="small">{w('baro.card.turn.p.here', {}, '여기서 바뀜')}</span></div>
          : x.kind === 'gap' ? <div key={`g${k}`} className="small muted" style={{ alignSelf: 'center' }}>{w('baro.card.turn.p.gap', { n: x.n }, `… ${x.n} 개`)}</div>
          : <div key={band[x.i].roll} data-testid="turn-plate-scene" data-state={band[x.i].s} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <TurnGlyph state={band[x.i].s} size={84} plate />
              <span className="small" style={{ color: TURNED(band[x.i].s) ? PLATE_OR : undefined }}>{`${day(band[x.i].roll)} · ${stateWord(band[x.i].s)}`}</span></div>)}
      </div>
    </PlatePanel>);
  // ── 1 · the bar from above: the answer's arrows (dashed = what the other three say · solid = what that camera saw) ──
  const arrows = arrowsIn.filter((a) => CORNER[a.corner]);
  const BW = 240, BH = 140, PX = 70, PY = 46;
  const big = Math.max(1e-9, ...arrows.flatMap((a) => [...a.actual, ...a.expected].map((v) => Math.abs(v ?? 0)))), S = BW / 4 / big;
  const at = (c: string): [number, number] => [PX + CORNER[c][0] * BW, PY + CORNER[c][1] * BH];
  const arrow = (x: number, y: number, dx: number, dy: number, colour: string, width: number, dash?: string) => {
    const x2 = x + dx, y2 = y - dy, L = Math.hypot(dx, dy); if (L < 2) return <circle cx={x} cy={y} r={2} fill={colour} />;
    const ux = dx / L, uy = -dy / L, hx = x2 - ux * 8, hy = y2 - uy * 8;
    return <g><line x1={x} y1={y} x2={hx} y2={hy} stroke={colour} strokeWidth={width} strokeDasharray={dash} /><polygon points={`${x2},${y2} ${hx - uy * 4},${hy + ux * 4} ${hx + uy * 4},${hy - ux * 4}`} fill={colour} /></g>; };
  const camAt = (c: string) => (arrows.find((a) => a.camera === c)?.corner ?? ({ FP1: 'TL', FP2: 'BL', FP3: 'TR', FP4: 'BR' } as Record<string, string>)[c]);
  const top = (
    <svg viewBox={`0 0 ${PX * 2 + BW} ${PY * 2 + BH}`} width="100%" height={PY * 2 + BH} role="img" aria-label={w('baro.card.top', {}, '위에서 본 bar')} data-testid="turn-plate-top">
      <rect x={PX} y={PY} width={BW} height={BH} fill="none" stroke="currentColor" strokeOpacity={0.45} strokeDasharray="4 4" />
      <text x={PX + BW / 2} y={PY + BH / 2 + 4} fontSize={11} textAnchor="middle" fill="currentColor" opacity={0.6}>{w('baro.card.top', {}, '위에서 본 bar')}</text>
      {['FP1', 'FP2', 'FP3', 'FP4'].map((c) => { const corner = camAt(c); if (!corner) return null; const [x, y] = at(corner), a = arrows.find((q) => q.camera === c), bad = c === cam, left = CORNER[corner][0] === 0, up = CORNER[corner][1] === 0;
        return (<g key={c} data-testid="turn-plate-corner" data-cam={c} data-bad={bad ? 1 : 0}>
          {a ? <>{arrow(x, y, (a.expected[0] ?? 0) * S, (a.expected[1] ?? 0) * S, 'rgba(154,160,166,0.9)', 1.5, '4 3')}{arrow(x, y, (a.actual[0] ?? 0) * S, (a.actual[1] ?? 0) * S, bad ? PLATE_OR : 'currentColor', bad ? 2.6 : 1.8)}</>
            : <g transform={`translate(${x - 14} ${y - 14})`}><TurnGlyph state={bad ? st : 'ok'} size={28} plate /></g>}
          <circle cx={x} cy={y} r={6} fill="var(--surface-1, #1e293b)" stroke={bad ? PLATE_OR : PLATE_BL_C} strokeWidth={2} />
          <text x={left ? x - 12 : x + 12} y={up ? y - 12 : y + 22} fontSize={12} textAnchor={left ? 'end' : 'start'} fill={bad ? PLATE_OR : 'currentColor'} fontWeight={bad ? 700 : 400}>{c}{bad ? ` · ${deg}°` : ''}</text>
        </g>); })}
    </svg>);
  // ── 2 · the axes as this camera reads them ──
  const R = (d: number) => (d * Math.PI) / 180, th = -R(deg); // (a turn of the camera: its X drawn turned by the angle, counter-clockwise up)
  const ax = (cx: number, cy: number, a: number, len: number, colour: string, label: string, dash?: string) => { const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len;
    const ux = Math.cos(a), uy = Math.sin(a), hx = ex - ux * 8, hy = ey - uy * 8; // (S7-192 §3 b: an arrowhead at the axis' end)
    return <g><line x1={cx} y1={cy} x2={hx} y2={hy} stroke={colour} strokeWidth={2} strokeDasharray={dash} /><polygon points={`${ex},${ey} ${hx - uy * 4},${hy + ux * 4} ${hx + uy * 4},${hy - ux * 4}`} fill={colour} /><text x={ex + Math.cos(a) * 8} y={ey + Math.sin(a) * 14 + 4} fontSize={11} textAnchor={Math.cos(a) < -0.3 ? 'end' : Math.cos(a) > 0.3 ? 'start' : 'middle'} fill={colour}>{label}</text></g>; };
  const axes = (
    <svg viewBox="0 0 400 220" width="100%" height={220} role="img" aria-label={MAP[st] ?? ''} data-testid="turn-plate-axes">
      {ax(50, 105, 0, 50, 'currentColor', 'X')}{ax(50, 105, -Math.PI / 2, 50, 'currentColor', 'Y')}
      <text x={75} y={205} fontSize={11} textAnchor="middle" fill="currentColor" fillOpacity={0.8}>{w('baro.card.turn.p.asIs', {}, '있는 그대로')}</text>
      <text x={160} y={110} fontSize={16} textAnchor="middle" fill="currentColor" fillOpacity={0.6}>→</text>
      {ax(290, 105, 0, 50, 'rgba(154,160,166,0.8)', '', '4 3')}{ax(290, 105, -Math.PI / 2, 50, 'rgba(154,160,166,0.8)', '', '4 3')}
      {ax(290, 105, th, 50, PLATE_OR, w('baro.card.turn.p.camX', {}, '카메라의 X'))}{ax(290, 105, th - Math.PI / 2, 50, PLATE_OR, w('baro.card.turn.p.camY', {}, '카메라의 Y'))}
      <text x={290} y={205} fontSize={11} textAnchor="middle" fill={PLATE_OR}>{`${w('baro.card.turn.p.axesOf', { cam }, `${cam} 의 축`)} — ${MAP[st] ?? ''}`}</text>
    </svg>);
  // ── 3 · how sure: the best and the second hypothesis' scores (no 'as it is' bar — no such number) ──
  const bar = (label: string, v: number | null | undefined, hot: boolean, tid: string) => (
    <div style={{ display: 'grid', gridTemplateColumns: '120px minmax(0, 1fr) 44px', gap: 10, alignItems: 'center', margin: '8px 0' }} data-testid={tid}>
      <span className="small">{label}</span>
      <span><span style={{ display: 'inline-block', height: 14, width: `${Math.round(Math.max(0, Math.min(1, v ?? 0)) * 100)}%`, minWidth: 3, borderRadius: 3, background: hot ? PLATE_OR : 'rgba(154,160,166,0.5)' }} /></span>
      <span className="small">{v ?? '—'}</span></div>);
  const sure = (<div>
    {bar(w('baro.card.turn.p.back', { d: deg }, `${deg}° 로 되돌리면`), t.score, true, 'turn-plate-score')}
    {t.second ? bar(w('baro.card.turn.p.second', { h: stateWord(t.second) }, `둘째 — ${stateWord(t.second)}`), t.score2, false, 'turn-plate-score2') : null}
    <div className="small muted" style={{ marginTop: 6 }}>{w('baro.card.turn.p.sureFoot', { n: t.rolls.length, of: t.of ?? t.rolls.length }, `막대 = 그 각도로 되돌렸을 때 다른 셋과 맞는 정도`)}</div>
    <div className="small muted">{w('baro.card.turn.p.same', { n: t.rolls.length, of: t.of ?? t.rolls.length }, `롤 ${t.rolls.length} / ${t.of ?? t.rolls.length} 에서 같은 답`)}{t.both ? '' : ` · ${w('baro.card.turn.p.oneAxis', {}, '한 축만 읽힌 롤 있음')}`}</div>
    <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 10 }} data-png-skip>
      {onFp && <button type="button" className="btn sm" data-testid="cause-card-turn-fp" data-rolls={t.rolls.join(',')} onClick={() => onFp(t.rolls, cam, 'x', t.turn)}>{w('baro.card.turn.p.fp', {}, '돌려 보기 ▸ FP 연속 차트')}</button>}
      {onAnim && deg ? <button type="button" className="btn sm" data-testid="cause-card-turn-anim" data-rolls={t.rolls.join(',')} onClick={() => onAnim(t.rolls, cam, deg)}>{w('baro.card.turn.p.anim', {}, '▶ 애니메이션')}</button> : null}
      {onWhatif && deg ? <button type="button" className="btn sm" data-testid="cause-card-turn-whatif" onClick={() => onWhatif(t.rolls, cam, deg)}>{w('baro.card.turn.whatif', {}, '만약 보기 ▸')}</button> : null}
    </div></div>);
  // ── the comparison: four cameras × the rolls ──
  const cams = ['FP1', 'FP2', 'FP3', 'FP4'], LW = 44, cw = Math.max(3, Math.min(150, (900 - LW) / Math.max(1, n))), GW = LW + cw * Math.max(1, n) + 4, RH = 22; // (the grid as wide as its cells — the legend right after)
  const others = cams.filter((c) => c !== cam && states.some((r) => TURNED(r.cams[c] ?? '')));
  const grid = (
    <div className="row" style={{ gap: 18, alignItems: 'center' }}>
      <svg viewBox={`0 0 ${GW} ${cams.length * RH + 24}`} width={`${Math.round((GW / 900) * 78)}%`} height={cams.length * RH + 24} preserveAspectRatio="xMinYMid meet" role="img" aria-label={w('baro.card.turn.p.grid', {}, '이 설비의 카메라 넷 — 롤마다')} data-testid="turn-plate-grid">
        {cams.map((c, r) => <g key={c}>
          <text x={0} y={r * RH + 15} fontSize={12} fill={c === cam ? PLATE_OR : 'currentColor'}>{c}</text>
          {states.map((row, i) => { const s2 = row.cams[c] ?? 'unread', hot = TURNED(s2);
            return <g key={row.roll}><rect data-testid="turn-plate-cell" data-cam={c} data-state={s2} x={LW + i * cw + 1} y={r * RH + 2} width={Math.max(1, cw - 2)} height={RH - 5} rx={2} fill={hot ? PLATE_OR : s2 === 'ok' ? 'rgba(154,160,166,0.28)' : s2 === 'unread' ? 'rgba(154,160,166,0.1)' : 'rgba(126,87,194,0.7)'}><title>{`${c} · ${row.roll}: ${stateWord(s2)}`}</title></rect>
              {hot && cw >= 34 && <text x={LW + i * cw + cw / 2} y={r * RH + 15} fontSize={11} textAnchor="middle" fill="#111827" fontWeight={600}>{`${s2.slice(1)}°`}</text>}</g>; })}</g>)}
        {cuts.map((i) => <line key={i} x1={LW + i * cw} x2={LW + i * cw} y1={0} y2={cams.length * RH} stroke="currentColor" strokeWidth={2} />)}
        {n <= 12 ? states.map((row, i) => <text key={row.roll} x={LW + i * cw + cw / 2} y={cams.length * RH + 16} fontSize={11} textAnchor="middle" fill="currentColor" fillOpacity={0.7}>{day(row.roll)}</text>)
          : [0, n - 1].map((i) => <text key={i} x={LW + i * cw + cw / 2} y={cams.length * RH + 16} fontSize={11} textAnchor={i ? 'end' : 'start'} fill="currentColor" fillOpacity={0.7}>{day(states[i].roll)}</text>)}
      </svg>
      <div className="small" data-testid="turn-plate-only">
        <div className="row" style={{ gap: 12, alignItems: 'center' }}><span style={{ display: 'inline-block', width: 14, height: 12, borderRadius: 2, background: 'rgba(154,160,166,0.28)' }} />{w('baro.card.turn.p.ok', {}, '바름')}
          <span style={{ display: 'inline-block', width: 14, height: 12, borderRadius: 2, background: PLATE_OR }} />{w('baro.card.turn.p.turned', {}, '돌아감')}</div>
        <div style={{ marginTop: 8 }}>{others.length ? w('baro.card.turn.p.alsoOthers', { c: others.join(' · ') }, `다른 카메라도 돌아감 — ${others.join(' · ')}`) : w('baro.card.turn.p.only', { cam, d: day(t.since) }, `${cam} 만 · ${day(t.since)} 롤부터`)}</div>
      </div>
    </div>);
  const fix = deg === 180 ? w('baro.card.turn.fix180', {}, '고치면 — 등급 그대로(마진율은 이동의 크기만 봄) · 형상 · 요인이 달라짐') : w('baro.card.turn.fix90', {}, '고치면 — 등급이 바뀔 수 있음(L 과 W 의 금이 다름)');
  return (
    <div className="panel" data-testid="cause-card-turn" data-plate="1" data-cam={cam} data-turn={t.turn} style={{ marginBottom: 10, padding: 16 }}>
      {head}{filmP}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr)', gap: 12, marginTop: 12 }}>
        <PlatePanel testid="turn-plate-p1" title={w('baro.card.turn.p.topT', {}, '위에서 본 bar — 네 카메라가 본 움직임')} foot={arrows.length ? w('baro.card.turn.p.topFoot', { cam, d: deg }, `점선 = 다른 셋이 말하는 움직임 · 실선 = 그 카메라가 본 움직임 · ${cam} 만 ${deg}° 돌아간 쪽을 가리킴`) : w('baro.card.turn.p.topNone', {}, '움직임의 화살표가 이 답에 없음 — 모서리마다 설치 상태만')}>{top}</PlatePanel>
        <PlatePanel testid="turn-plate-p2" title={w('baro.card.turn.p.axesT', {}, '축이 어떻게 바뀌어 읽히나')} foot={w('baro.card.turn.p.axesFoot', {}, '주황 = 이 카메라의 축 · 점선 = 바른 축 · 움직인 쪽이 다른 축으로 읽힘 — 형상과 원인의 이름이 달라짐')}>{axes}</PlatePanel>
        <PlatePanel testid="turn-plate-p3" title={w('baro.card.turn.p.sureT', {}, '얼마나 확실한가 · 다음에 볼 것')}>{sure}</PlatePanel>
      </div>
      <div style={{ marginTop: 12 }}><PlatePanel testid="turn-plate-cmp" title={w('baro.card.turn.p.gridT', {}, '이 설비의 카메라 넷 — 롤마다(때의 차례) · 한 카메라만 · 한 때부터면 그 카메라의 설치')}>{grid}</PlatePanel></div>
      <div className="small muted" style={{ marginTop: 10 }} data-testid="turn-plate-read">{w('baro.card.turn.p.read', { cam, d: day(t.since) }, `현장이 읽는 한 줄 — ${cam} 카메라의 방향을 확인 · ${day(t.since)} 에 카메라를 만진 기록이 있는지`)}{` · ${fix}`}</div>
      <div className="small muted">{w('baro.card.turn.p.src', {}, '재료: 이미 셈하는 회전 판정(구간 · 롤마다의 상태 · 점수) — 새 셈 없음')}</div>
      {t.rolls.length < 3 && <div className="small warn" data-testid="cause-card-turn-thin">{w('baro.card.turn.thin', { n: t.rolls.length, of: t.of ?? t.rolls.length }, `읽힌 롤 ${t.rolls.length} / ${t.of ?? t.rolls.length} — 현장 확인`)}</div>}
      {turns.length > 1 && <div className="small" data-testid="cause-card-turn-more">{turns.slice(1).map((x) => `${x.camera} ${x.turn}°`).join(' · ')}</div>}
    </div>);
}
const PLATE_BL_C = '#60a5fa';

/** The camera tab's lines that are no installation (U-196 §1-4): mirror · one axis read · changing every few rolls. */
export function TurnLinesList({ lines }: { lines: TurnLines | undefined }) {
  if (!lines) return null;
  const rows = [...lines.mirror.map((x) => ({ k: 'mirror', x })), ...lines.onlyAxis.map((x) => ({ k: 'axis', x })), ...lines.wobble.map((x) => ({ k: 'wobble', x }))];
  if (!rows.length) return null;
  return (
    <div className="small" data-testid="cause-cam-turn-lines" style={{ margin: '6px 0' }}>
      {rows.map(({ k, x }, i) => (
        <div key={i} className="row" data-testid="cause-cam-turn-line" data-kind={k} data-cam={x.camera} style={{ gap: 6, alignItems: 'center' }}>
          {k === 'mirror' && <TurnGlyph state={x.state} size={24} />}
          <span>{x.say}</span>
        </div>))}
      {lines.ref === 'median' && <div className="muted">{'설계 자리 없음 — 다른 셋의 가운데 값 기준'}</div>}
    </div>);
}
