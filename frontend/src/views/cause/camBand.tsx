// U-183 A (검토 S7-94a): the camera tab's roll band and the pooled value's warning — the answer's per-roll numbers (camera.bands:
// the same relation · readable · own jitter the judgement reads) drawn: a row per camera × axis, a cell per roll in time order
// (a tick where the day changes), its colour the relation (+1 green · 0 grey · −1 red · unreadable hatched). Where the readable
// rolls differ in sign, the pooled table's cell means nothing — said; where the sign changes once in time, [앞의 롤만] [뒤의 롤만].
// Words: the window's terms (useWinWords) — the old frame keeps these Korean words (no core imported here).
import { useWinWords } from '../../lib/winStore';

export type Band = { roll: string; t0: string | null; rel: (number | null)[][] | null; ok: boolean[][] | null; noise: (number | null)[] | null };
export const FLIP = -0.6; // (the judgement's 'opposite' — causeanalysis settings camera.flip)

const sign = (b: Band, c: number, ax: number): -1 | 1 | 0 | null => {
  const v = b.rel?.[c]?.[ax], ok = b.ok?.[c]?.[ax];
  if (v == null || !ok) return null; // (not readable on this roll)
  return v <= FLIP ? -1 : v > 0 ? 1 : 0;
};
/** The readable rolls of one camera · axis say both 'opposite' and 'together': the pooled value means nothing. */
export function mixedSign(bands: Band[], c: number, ax: number): boolean {
  const s = bands.map((b) => sign(b, c, ax)).filter((x): x is -1 | 1 => x === -1 || x === 1);
  return s.includes(-1) && s.includes(1);
}
/** In time order, the readable rolls' sign changes once (all opposite, then all together — or back): the first roll after. */
export function oneSplit(bands: Band[], c: number, ax: number): { at: number; before: string[]; after: string[] } | null {
  const seq = bands.map((b, i) => ({ i, s: sign(b, c, ax) })).filter((x) => x.s === -1 || x.s === 1);
  if (seq.length < 2) return null;
  const changes = seq.filter((x, k) => k > 0 && x.s !== seq[k - 1].s);
  if (changes.length !== 1) return null;
  const at = changes[0].i;
  return { at, before: bands.slice(0, at).map((b) => b.roll), after: bands.slice(at).map((b) => b.roll) };
}

const mix = (a: number[], b: number[], t: number) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
const GREEN = [46, 125, 50], GREY = [154, 160, 166], RED = [198, 40, 40];
export function relColour(v: number): string {
  const c = v >= 0 ? mix(GREY, GREEN, Math.min(1, v)) : mix(GREY, RED, Math.min(1, -v));
  return `rgb(${c.join(',')})`;
}

export function CamBand({ bands, channels, onRolls }: { bands: Band[]; channels: string[]; onRolls?: (r: string[]) => void }) {
  const w = useWinWords();
  if (bands.length < 2) return null;
  const rows = channels.flatMap((ch, c) => [0, 1].map((ax) => ({ ch, c, ax, name: `${ch} ${'XY'[ax]}` })));
  const W = Math.max(14, Math.min(32, Math.floor(640 / bands.length))), H = 16, L = 52, T = 16;
  const day = (b: Band) => (b.t0 ?? '').slice(5, 10).replace('-', '/');
  const ticks = bands.map((b, i) => (i === 0 || day(b) !== day(bands[i - 1]) ? { i, d: day(b) } : null)).filter((x): x is { i: number; d: string } => !!x);
  const splits = rows.map((r) => ({ r, s: oneSplit(bands, r.c, r.ax) })).filter((x) => x.s);
  return (
    <div data-testid="cause-cam-band" style={{ margin: '4px 0 10px' }}>
      <div className="small" style={{ fontWeight: 600 }}>{w('baro.cam.band.title', {}, '롤마다의 관계 — 칸 = 롤(때의 차례) · 풀빛 = 함께 · 붉은빛 = 반대 · 빗금 = 읽을 수 없음')}</div>
      <svg width={L + W * bands.length + 4} height={T + H * rows.length + 2} role="img" aria-label={w('baro.cam.band.aria', {}, '롤마다의 카메라 관계')}>
        <defs><pattern id="cam-hatch" patternUnits="userSpaceOnUse" width={5} height={5} patternTransform="rotate(45)"><rect width={5} height={5} fill="rgba(154,160,166,0.15)" /><line x1={0} y1={0} x2={0} y2={5} stroke="rgba(154,160,166,0.7)" strokeWidth={1.4} /></pattern></defs>
        {ticks.map((k) => <g key={k.i}><line x1={L + k.i * W} x2={L + k.i * W} y1={T - 4} y2={T + H * rows.length} stroke="currentColor" strokeOpacity={0.35} /><text x={L + k.i * W + 2} y={T - 5} fontSize={10} fill="currentColor" opacity={0.7}>{k.d}</text></g>)}
        {rows.map((r, j) => (
          <g key={r.name} data-row={r.name}>
            <text x={0} y={T + j * H + 12} fontSize={11} fill="currentColor">{r.name}</text>
            {bands.map((b, i) => {
              const v = b.rel?.[r.c]?.[r.ax], ok = !!b.ok?.[r.c]?.[r.ax];
              const fill = v == null || !ok ? 'url(#cam-hatch)' : relColour(v);
              const tip = v == null ? `${b.roll} · ${r.name}: ${w('baro.cam.band.none', {}, '값 없음')}`
                : `${b.roll} · ${r.name}: ${w('baro.cam.band.rel', { v: v.toFixed(2) }, `관계 ${v.toFixed(2)}`)}${ok ? '' : ` — ${w('baro.cam.band.unread', {}, '움직임이 이 카메라의 층별 흔들림보다 작아 읽을 수 없음')}`}`;
              return <rect key={b.roll} x={L + i * W + 1} y={T + j * H + 1} width={W - 2} height={H - 2} rx={2} fill={fill} data-testid="cause-cam-band-cell" data-v={v ?? ''} data-ok={ok ? 1 : 0}><title>{tip}</title></rect>;
            })}
          </g>))}
      </svg>
      {splits.map(({ r, s }) => (
        <div key={r.name} className="small" data-testid="cause-cam-split" data-row={r.name} data-at={bands[s!.at].roll}>
          {w('baro.cam.split', { name: r.name, d: day(bands[s!.at]) }, `${r.name}: ${day(bands[s!.at])} 부터 달라짐`)}
          {onRolls && <> {' '}<button type="button" className="core-link t-body" data-testid="cause-cam-split-before" onClick={() => onRolls(s!.before)}>{w('baro.cam.split.before', {}, '앞의 롤만')}</button>
            {' · '}<button type="button" className="core-link t-body" data-testid="cause-cam-split-after" onClick={() => onRolls(s!.after)}>{w('baro.cam.split.after', {}, '뒤의 롤만')}</button></>}
        </div>))}
    </div>
  );
}
