// U-196 걸음 3 (S7_rc6_걸음0_카메라_회전 §3-1): the direction card as an installation — the camera's frame turned (or
// mirrored) as a picture, the axes' mapping in a line, each roll's state in a band with the change marked, the value line.
// The camera tab's other lines (mirror · one axis · changing) are listed under it. Shown only — the data are never changed.
import type { CauseFamily } from '../../api';
import { useWinWords } from '../../lib/winStore';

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

export function TurnGlyph({ state, size = 56 }: { state: string; size?: number }) {
  const mark = 'M16 14 H40 V20 H22 V42 H16 Z';
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" data-testid="cam-turn-glyph" data-state={state} role="img" aria-label={stateWord(state)}>
      <rect x={4} y={4} width={48} height={48} rx={4} fill="none" stroke="currentColor" strokeOpacity={0.5} />
      <path d={mark} fill="currentColor" opacity={0.18} />
      <path d={mark} transform={TF[state] ?? ''} fill={COLOUR(state)} />
    </svg>);
}

export function CamTurnCard({ eq, f, onFp, onAnim, onWhatif }: { eq: string; f: CauseFamily; onFp?: (rolls: string[], cam: string, axis: 'x' | 'y', turn?: number) => void;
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
